import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '../../../../src/server/auth'
import { prisma } from '../../../../src/server/prisma'
import { assertLeadAccess } from '../../../../src/lib/authz'

const updateSchema = z.object({ status: z.enum(['COMPLETED', 'CANCELLED']), note: z.string().trim().max(1000).optional(), rescheduleAt: z.string().datetime().optional() })

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const { id } = await params
  try {
    const input = updateSchema.parse(await request.json())
    const existing = await prisma.followUp.findUnique({ where: { id }, include: { lead: true } })
    if (!existing) return NextResponse.json({ error: 'Follow-up not found' }, { status: 404 })
    assertLeadAccess(user, existing.lead)
    if (existing.lead.archivedAt || existing.lead.stage === 'CONVERTED' || existing.lead.stage === 'LOST') return NextResponse.json({ error: 'Closed leads cannot update follow-ups' }, { status: 409 })
    if (existing.status !== 'PENDING') return NextResponse.json({ error: 'Follow-up is already closed' }, { status: 409 })
    if (input.rescheduleAt && input.status !== 'CANCELLED') return NextResponse.json({ error: 'Rescheduling must cancel the current follow-up' }, { status: 422 })
    if (input.rescheduleAt && new Date(input.rescheduleAt) <= new Date()) return NextResponse.json({ error: 'Rescheduled time must be in the future' }, { status: 422 })
    const updated = await prisma.$transaction(async tx => {
      const followUp = await tx.followUp.update({ where: { id }, data: { status: input.status, completedAt: input.status === 'COMPLETED' ? new Date() : null, note: input.note ?? existing.note } })
      let replacement = null
      if (input.rescheduleAt) replacement = await tx.followUp.create({ data: { scheduledAt: new Date(input.rescheduleAt), note: input.note ?? existing.note, leadId: existing.leadId, userId: existing.userId } })
      const nextFollowUp = replacement ?? await tx.followUp.findFirst({ where: { leadId: existing.leadId, status: 'PENDING', id: { not: id } }, orderBy: { scheduledAt: 'asc' } })
      await tx.lead.update({ where: { id: existing.leadId }, data: { nextFollowUpAt: nextFollowUp?.scheduledAt ?? null, version: { increment: 1 }, updatedById: user.id } })
      await tx.activity.create({ data: { type: input.rescheduleAt ? 'FOLLOW_UP_SCHEDULED' : 'FOLLOW_UP_COMPLETED', body: input.rescheduleAt ? (input.note?.trim() || 'Follow-up rescheduled') : (input.note?.trim() || `Follow-up ${input.status.toLowerCase()}`), leadId: existing.leadId, userId: user.id, metadata: { followUpId: id, replacementFollowUpId: replacement?.id ?? null, status: input.rescheduleAt ? 'RESCHEDULED' : input.status, rescheduledAt: input.rescheduleAt ?? null } } })
      return { followUp, replacement }
    })
    return NextResponse.json({ followUp: updated })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid follow-up data' }, { status: 422 })
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to update follow-up' }, { status: 403 })
  }
}
