import { NextResponse, type NextRequest } from 'next/server'
import { PipelineStage, LeadClassification, FollowUpStatus, Prisma } from '@prisma/client'
import { z } from 'zod'
import { getCurrentUser } from '../../../../src/server/auth'
import { prisma } from '../../../../src/server/prisma'
import { assertLeadAccess } from '../../../../src/lib/authz'
import { changeLeadStage } from '../../../../src/lib/lead-workflow'
import { buildDuplicateLeadWhere } from '../../../../src/lib/lead-duplicates'
import { validateLeadInput } from '../../../../src/lib/lead-validation'

const updateSchema = z.object({
  businessName: z.string().trim().min(1).max(240).optional(),
  ownerName: z.string().trim().max(160).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.string().trim().email().nullable().optional(),
  leadLink: z.string().trim().url().nullable().optional(),
  source: z.string().trim().max(240).nullable().optional(),
  serviceInterest: z.string().trim().max(240).nullable().optional(),
  estimatedValue: z.number().nonnegative().nullable().optional(),
  classification: z.enum(['HOT', 'COLD']).optional(),
  stage: z.enum(['NEW_LEAD', 'CONTACTED', 'FOLLOW_UP', 'INTERESTED', 'PROPOSAL_SENT', 'NEGOTIATION', 'CONVERTED', 'LOST']).optional(),
  convertedValue: z.number().nonnegative().optional(),
  lostReason: z.string().trim().max(1000).optional(),
  nextFollowUpAt: z.string().datetime().nullable().optional(),
  archived: z.boolean().optional(),
  expectedVersion: z.number().int().positive(),
})

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const { id } = await params
  const lead = await prisma.lead.findUnique({ where: { id }, include: { division: true, owner: true, activities: { include: { user: { select: { name: true } } }, orderBy: { createdAt: 'desc' } }, followUps: { orderBy: { scheduledAt: 'asc' } } } })
  if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
  try { assertLeadAccess(user, lead); return NextResponse.json({ lead }, { headers: { 'Cache-Control': 'private, no-store' } }) } catch { return NextResponse.json({ error: 'Lead not found' }, { status: 404 }) }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const { id } = await params
  try {
    const input = updateSchema.parse(await request.json())
    const existing = await prisma.lead.findUnique({ where: { id } })
    if (!existing) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
    assertLeadAccess(user, existing)
    if (input.archived !== undefined && user.role !== 'ADMIN') return NextResponse.json({ error: 'Only administrators can archive or restore leads' }, { status: 403 })
    const contactUpdateRequested = input.businessName !== undefined || input.phone !== undefined || input.email !== undefined || input.leadLink !== undefined
    const contactValidation = contactUpdateRequested
      ? validateLeadInput({ businessName: input.businessName ?? existing.businessName, leadLink: input.leadLink === undefined ? existing.leadLink ?? '' : input.leadLink ?? '', phone: input.phone === undefined ? existing.phone ?? '' : input.phone ?? '', email: input.email === undefined ? existing.email ?? '' : input.email ?? '', classification: input.classification ?? existing.classification })
      : null
    const normalizedContact = contactValidation?.valid ? contactValidation.normalized : null
    if (contactValidation && !contactValidation.valid) return NextResponse.json({ error: 'Validation failed', fields: contactValidation.errors }, { status: 422 })
    if (contactValidation?.valid) {
      const duplicate = await prisma.lead.findFirst({ where: { ...buildDuplicateLeadWhere(existing.divisionId, contactValidation.normalized), NOT: { id } }, select: { id: true, reference: true, businessName: true } })
      if (duplicate) return NextResponse.json({ error: 'A matching active lead already exists', duplicate }, { status: 409 })
    }
    const workflow = input.stage ? changeLeadStage(user, { ...existing, convertedValue: existing.convertedValue ? Number(existing.convertedValue) : null }, { stage: input.stage, convertedValue: input.convertedValue, lostReason: input.lostReason, expectedVersion: input.expectedVersion }) : null
    const data: Prisma.LeadUpdateInput = { version: input.expectedVersion + 1, updatedBy: { connect: { id: user.id } } }
    if (input.businessName !== undefined) data.businessName = normalizedContact?.businessName ?? input.businessName
    if (input.ownerName !== undefined) data.ownerName = input.ownerName
    if (input.phone !== undefined) data.phone = normalizedContact?.phone || null
    if (input.email !== undefined) data.email = normalizedContact?.email || null
    if (input.leadLink !== undefined) data.leadLink = normalizedContact?.leadLink || null
    if (input.source !== undefined) data.source = input.source
    if (input.serviceInterest !== undefined) data.serviceInterest = input.serviceInterest
    if (input.estimatedValue !== undefined) data.estimatedValue = input.estimatedValue
    if (input.classification !== undefined) data.classification = input.classification as LeadClassification
    if (input.nextFollowUpAt !== undefined) data.nextFollowUpAt = input.nextFollowUpAt ? new Date(input.nextFollowUpAt) : null
    if (input.archived !== undefined) data.archivedAt = input.archived ? new Date() : null
    if (workflow) { data.stage = workflow.stage as PipelineStage; data.convertedAt = workflow.convertedAt; data.convertedValue = workflow.convertedValue; data.lostReason = workflow.lostReason }
    const closesActiveWork = input.archived === true || workflow?.stage === 'CONVERTED' || workflow?.stage === 'LOST'
    if (closesActiveWork) data.nextFollowUpAt = null
    const updated = await prisma.$transaction(async tx => {
      const result = await tx.lead.updateMany({ where: { id, version: input.expectedVersion }, data })
      if (result.count !== 1) throw new Error('This lead changed while you were editing it')
      const closedFollowUps = closesActiveWork
        ? await tx.followUp.updateMany({ where: { leadId: id, status: FollowUpStatus.PENDING }, data: { status: FollowUpStatus.CANCELLED } })
        : { count: 0 }
      const lead = await tx.lead.findUniqueOrThrow({ where: { id } })
      await tx.auditLog.create({ data: { action: input.archived !== undefined ? (input.archived ? 'LEAD_ARCHIVED' : 'LEAD_RESTORED') : input.stage ? 'LEAD_STAGE_CHANGED' : 'LEAD_UPDATED', entityType: 'Lead', entityId: id, after: { stage: lead.stage, archivedAt: lead.archivedAt?.toISOString() ?? null, version: lead.version, cancelledFollowUps: closedFollowUps.count }, userId: user.id } })
      return lead
    })
    return NextResponse.json({ lead: updated })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid lead data', fields: error.flatten().fieldErrors }, { status: 422 })
    const status = error instanceof Error && error.message.includes('access') ? 403 : 409
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to update lead' }, { status })
  }
}
