import { NextResponse, type NextRequest } from 'next/server'
import argon2 from 'argon2'
import { z } from 'zod'
import { getCurrentUser } from '../../../../../src/server/auth'
import { assertAdmin } from '../../../../../src/server/authorization'
import { validatePassword } from '../../../../../src/lib/password-policy'
import { prisma } from '../../../../../src/server/prisma'

const schema = z.object({ password: z.string().min(1).max(256) })

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getCurrentUser(request)
  if (!actor) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  try {
    assertAdmin(actor)
    const { id } = await params
    const input = schema.parse(await request.json())
    const target = await prisma.user.findUnique({ where: { id } })
    if (!target) return NextResponse.json({ error: 'User not found' }, { status: 404 })
    const policy = validatePassword(input.password, target.username)
    if (!policy.valid) return NextResponse.json({ error: policy.message }, { status: 422 })
    await prisma.$transaction(async tx => {
      await tx.user.update({ where: { id }, data: { passwordHash: await argon2.hash(input.password, { type: argon2.argon2id }), forcePasswordChange: false } })
      await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } })
      await tx.auditLog.create({ data: { action: 'PASSWORD_RESET', entityType: 'User', entityId: id, userId: actor.id } })
    })
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Password is required and must be 256 characters or fewer' }, { status: 422 })
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to reset password' }, { status: 403 })
  }
}
