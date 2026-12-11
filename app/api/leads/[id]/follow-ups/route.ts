import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '../../../../../src/server/auth'
import { prisma } from '../../../../../src/server/prisma'
import { assertLeadAccess } from '../../../../../src/lib/authz'

const followUpSchema = z.object({ scheduledAt: z.string().datetime(), note: z.string().trim().max(1000).optional() })

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const { id } = await params
  try {
    const input = followUpSchema.parse(await request.json())
    const scheduledAt = new Date(input.scheduledAt)
    if (scheduledAt <= new Date()) return NextResponse.json({ error: 'Follow-up must be scheduled in the future' }, { status: 422 })
    const lead = await prisma.lead.findUnique({ where: { id } })
    if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
    assertLeadAccess(user, lead)
    if (lead.archivedAt || lead.stage === 'CONVERTED' || lead.stage === 'LOST') return NextResponse.json({ error: 'Closed leads cannot receive new follow-ups' }, { status: 409 })
    const followUp = await prisma.$transaction(async tx => {
      const result = await tx.followUp.create({ data: { leadId: id, userId: lead.ownerId, scheduledAt, note: input.note || null } })
      await tx.lead.update({ where: { id }, data: { nextFollowUpAt: scheduledAt, version: { increment: 1 }, updatedById: user.id } })
      await tx.activity.create({ data: { type: 'FOLLOW_UP_SCHEDULED', body: input.note?.trim() || `Follow-up scheduled for ${scheduledAt.toISOString()}`, leadId: id, userId: user.id, metadata: { followUpId: result.id } } })
      return result
    })
    return NextResponse.json({ followUp }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid follow-up data', fields: error.flatten().fieldErrors }, { status: 422 })
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to schedule follow-up' }, { status: 403 })
  }
}
