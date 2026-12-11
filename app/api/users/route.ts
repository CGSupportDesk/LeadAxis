import { NextResponse, type NextRequest } from 'next/server'
import argon2 from 'argon2'
import { z } from 'zod'
import { getCurrentUser } from '../../../src/server/auth'
import { assertAdmin } from '../../../src/server/authorization'
import { prisma } from '../../../src/server/prisma'
import { validatePassword } from '../../../src/lib/password-policy'

const userSchema = z.object({ name: z.string().trim().min(1).max(160), username: z.string().trim().min(3).max(80), email: z.string().trim().email().optional().or(z.literal('')), phone: z.string().trim().max(40).optional().or(z.literal('')), joiningDate: z.string().date().optional().or(z.literal('')), password: z.string().min(1).max(256), divisionId: z.string().min(1), role: z.enum(['ADMIN', 'SALES_EXECUTIVE']).default('SALES_EXECUTIVE'), status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'), leadTarget: z.number().int().nonnegative().optional(), conversionTarget: z.number().int().nonnegative().optional(), revenueTarget: z.number().nonnegative().optional() })

export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  try { assertAdmin(user) } catch { return NextResponse.json({ error: 'Administrator permission required' }, { status: 403 }) }
  const users = await prisma.user.findMany({ orderBy: { name: 'asc' }, select: { id: true, employeeId: true, name: true, username: true, email: true, phone: true, joiningDate: true, role: true, status: true, forcePasswordChange: true, lastLoginAt: true, division: true, _count: { select: { ownedLeads: true, followUps: true } } } })
  return NextResponse.json({ users }, { headers: { 'Cache-Control': 'private, no-store' } })
}

export async function POST(request: NextRequest) {
  const actor = await getCurrentUser(request)
  if (!actor) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  try {
    assertAdmin(actor)
    const input = userSchema.parse(await request.json())
    const usernameNormalized = input.username.toLowerCase()
    const passwordCheck = validatePassword(input.password, usernameNormalized)
    if (!passwordCheck.valid) return NextResponse.json({ error: passwordCheck.message }, { status: 422 })
    const division = await prisma.division.findUnique({ where: { id: input.divisionId } })
    if (!division) return NextResponse.json({ error: 'Division not found' }, { status: 422 })
    const created = await prisma.$transaction(async tx => {
      const user = await tx.user.create({ data: { employeeId: `EMP-${Date.now().toString(36).toUpperCase()}`, name: input.name, username: input.username, usernameNormalized, email: input.email || null, phone: input.phone || null, joiningDate: input.joiningDate ? new Date(`${input.joiningDate}T00:00:00.000Z`) : null, passwordHash: await argon2.hash(input.password, { type: argon2.argon2id }), role: input.role, status: input.status, forcePasswordChange: false, divisionId: division.id } })
      if (input.leadTarget != null || input.conversionTarget != null || input.revenueTarget != null) await tx.salesTarget.create({ data: { month: new Date(new Date().getFullYear(), new Date().getMonth(), 1), leadTarget: input.leadTarget, conversionTarget: input.conversionTarget, revenueTarget: input.revenueTarget, userId: user.id, divisionId: division.id } })
      await tx.auditLog.create({ data: { action: 'USER_CREATED', entityType: 'User', entityId: user.id, after: { employeeId: user.employeeId, username: user.username, role: user.role, divisionId: user.divisionId, targetConfigured: input.leadTarget != null || input.conversionTarget != null || input.revenueTarget != null }, userId: actor.id } })
      return user
    })
    return NextResponse.json({ user: { id: created.id, employeeId: created.employeeId, name: created.name, username: created.username, role: created.role, status: created.status, divisionId: created.divisionId } }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid user data', fields: error.flatten().fieldErrors }, { status: 422 })
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to create user' }, { status: 403 })
  }
}
