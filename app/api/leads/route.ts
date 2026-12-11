import { NextResponse, type NextRequest } from 'next/server'
import { PipelineStage, LeadClassification, Prisma } from '@prisma/client'
import { z } from 'zod'
import { getCurrentUser } from '../../../src/server/auth'
import { leadVisibilityWhere, assertDivisionAccess } from '../../../src/server/authorization'
import { prisma } from '../../../src/server/prisma'
import { validateLeadInput } from '../../../src/lib/lead-validation'
import { buildDuplicateLeadWhere } from '../../../src/lib/lead-duplicates'

const leadSchema = z.object({
  businessName: z.string().trim().min(1).max(240),
  leadLink: z.string().trim().url().optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  email: z.string().trim().email().optional().or(z.literal('')),
  ownerName: z.string().trim().min(1).max(160),
  classification: z.enum(['HOT', 'COLD']).default('COLD'),
  contactChannels: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  comments: z.string().trim().max(5000).optional().or(z.literal('')),
  nextFollowUpAt: z.string().datetime().optional().or(z.literal('')),
  divisionId: z.string().trim().min(1).optional(),
  ownerId: z.string().trim().min(1).optional(),
  source: z.string().trim().max(120).optional().or(z.literal('')),
  serviceInterest: z.string().trim().max(240).optional().or(z.literal('')),
  estimatedValue: z.number().nonnegative().optional(),
})

export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const url = new URL(request.url)
  const page = Math.max(Number(url.searchParams.get('page') ?? '1') || 1, 1)
  const pageSize = Math.min(Math.max(Number(url.searchParams.get('pageSize') ?? '25') || 25, 1), 100)
  const search = url.searchParams.get('search')?.trim()
  const stage = url.searchParams.get('stage') as PipelineStage | null
  const classification = url.searchParams.get('classification') as LeadClassification | null
  const division = url.searchParams.get('division')?.trim()
  const where: Prisma.LeadWhereInput = {
    ...leadVisibilityWhere(user),
    archivedAt: url.searchParams.get('archived') === 'true' ? { not: null } : null,
    ...(stage && Object.values(PipelineStage).includes(stage) ? { stage } : {}),
    ...(classification && Object.values(LeadClassification).includes(classification) ? { classification } : {}),
    ...(division ? { division: { name: division } } : {}),
    ...(search ? { OR: [{ businessName: { contains: search, mode: 'insensitive' } }, { ownerName: { contains: search, mode: 'insensitive' } }, { reference: { contains: search, mode: 'insensitive' } }, { email: { contains: search, mode: 'insensitive' } }, { phone: { contains: search } }, { leadLink: { contains: search, mode: 'insensitive' } }, { website: { contains: search, mode: 'insensitive' } }, { tags: { has: search } }] } : {}),
  }
  const [items, total] = await prisma.$transaction([
    prisma.lead.findMany({ where, include: { division: true, owner: { select: { id: true, name: true, employeeId: true } }, followUps: { where: { status: 'PENDING' }, orderBy: { scheduledAt: 'asc' }, take: 1, select: { id: true } } }, orderBy: { updatedAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.lead.count({ where }),
  ])
  return NextResponse.json({ items, page, pageSize, total }, { headers: { 'Cache-Control': 'private, no-store' } })
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  try {
    const input = leadSchema.parse(await request.json())
    const validation = validateLeadInput({ businessName: input.businessName, leadLink: input.leadLink, phone: input.phone, email: input.email, classification: input.classification, followUpAt: input.nextFollowUpAt })
    if (!validation.valid) return NextResponse.json({ error: 'Validation failed', fields: validation.errors }, { status: 422 })
    const divisionId = input.divisionId ?? user.divisionId
    const ownerId = input.ownerId ?? user.id
    assertDivisionAccess(user, divisionId)
    const [division, owner] = await Promise.all([prisma.division.findUnique({ where: { id: divisionId } }), prisma.user.findUnique({ where: { id: ownerId } })])
    if (!division || !owner || owner.divisionId !== divisionId || owner.status !== 'ACTIVE') return NextResponse.json({ error: 'Invalid lead assignment' }, { status: 422 })
    const duplicate = await prisma.lead.findFirst({ where: buildDuplicateLeadWhere(divisionId, validation.normalized), select: { id: true, reference: true, businessName: true } })
    if (duplicate) return NextResponse.json({ error: 'A matching active lead already exists', duplicate }, { status: 409 })
    const created = await prisma.$transaction(async tx => {
      const lead = await tx.lead.create({ data: { reference: `LD-${Date.now().toString(36).toUpperCase()}`, businessName: validation.normalized.businessName, leadLink: validation.normalized.leadLink || null, phone: validation.normalized.phone || null, email: validation.normalized.email || null, ownerName: input.ownerName || null, classification: input.classification, contactChannels: input.contactChannels, nextFollowUpAt: input.nextFollowUpAt ? new Date(input.nextFollowUpAt) : null, source: input.source || null, serviceInterest: input.serviceInterest || null, estimatedValue: input.estimatedValue, divisionId, ownerId, createdById: user.id, updatedById: user.id } })
      if (input.comments) await tx.activity.create({ data: { type: 'COMMENT', body: input.comments, leadId: lead.id, userId: user.id } })
      if (input.nextFollowUpAt) {
        const followUp = await tx.followUp.create({ data: { scheduledAt: new Date(input.nextFollowUpAt), note: input.comments || null, leadId: lead.id, userId: ownerId } })
        await tx.activity.create({ data: { type: 'FOLLOW_UP_SCHEDULED', body: `Follow-up scheduled for ${followUp.scheduledAt.toISOString()}`, leadId: lead.id, userId: user.id, metadata: { followUpId: followUp.id } } })
      }
      await tx.auditLog.create({ data: { action: 'LEAD_CREATED', entityType: 'Lead', entityId: lead.id, after: { reference: lead.reference, divisionId, ownerId }, userId: user.id } })
      return tx.lead.findUniqueOrThrow({ where: { id: lead.id }, include: { division: true, owner: { select: { name: true } } } })
    })
    return NextResponse.json({ lead: created }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid lead data', fields: error.flatten().fieldErrors }, { status: 422 })
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to create lead' }, { status: 400 })
  }
}
