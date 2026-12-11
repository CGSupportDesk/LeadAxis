import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '../../../../../src/server/auth'
import { prisma } from '../../../../../src/server/prisma'
import { assertLeadAccess } from '../../../../../src/lib/authz'

const activitySchema = z.object({ type: z.enum(['COMMENT', 'CALL', 'WHATSAPP', 'INSTAGRAM', 'EMAIL']), body: z.string().trim().min(1).max(5000), outcome: z.string().trim().max(240).optional().or(z.literal('')) })

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const { id } = await params
  const lead = await prisma.lead.findUnique({ where: { id } })
  if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
  try { assertLeadAccess(user, lead) } catch { return NextResponse.json({ error: 'Lead not found' }, { status: 404 }) }
  const activities = await prisma.activity.findMany({ where: { leadId: id }, include: { user: { select: { name: true, username: true } } }, orderBy: { createdAt: 'desc' } })
  return NextResponse.json({ activities }, { headers: { 'Cache-Control': 'private, no-store' } })
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const { id } = await params
  try {
    const input = activitySchema.parse(await request.json())
    const lead = await prisma.lead.findUnique({ where: { id } })
    if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
    assertLeadAccess(user, lead)
    const contactActivity = input.type !== 'COMMENT'
    const activity = await prisma.$transaction(async tx => {
      const created = await tx.activity.create({ data: { type: input.type, body: input.body, leadId: id, userId: user.id, metadata: input.outcome ? { outcome: input.outcome } : undefined } })
      await tx.lead.update({ where: { id }, data: { lastContactedAt: contactActivity ? new Date() : lead.lastContactedAt, updatedById: user.id, version: { increment: 1 } } })
      await tx.auditLog.create({ data: { action: contactActivity ? 'CONTACT_RECORDED' : 'COMMENT_ADDED', entityType: 'Lead', entityId: id, after: { activityId: created.id, type: created.type, ...(input.outcome ? { outcome: input.outcome } : {}) }, userId: user.id } })
      return created
    })
    return NextResponse.json({ activity }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid activity data', fields: error.flatten().fieldErrors }, { status: 422 })
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to record activity' }, { status: 403 })
  }
}
