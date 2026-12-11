import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '../../../../src/server/auth'
import { assertAdmin } from '../../../../src/server/authorization'
import { prisma } from '../../../../src/server/prisma'

const mergeSchema = z.object({ primaryId: z.string().min(1), duplicateId: z.string().min(1) }).refine(input => input.primaryId !== input.duplicateId, { message: 'Choose two different leads' })

function keys(lead: { businessName: string; email: string | null; phone: string | null }) {
  return [
    `business:${lead.businessName.trim().toLowerCase()}`,
    ...(lead.email ? [`email:${lead.email.trim().toLowerCase()}`] : []),
    ...(lead.phone ? [`phone:${lead.phone.replace(/\D/g, '')}`] : []),
  ]
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  try {
    assertAdmin(user)
    const leads = await prisma.lead.findMany({ where: { archivedAt: null }, select: { id: true, reference: true, businessName: true, email: true, phone: true, division: { select: { name: true } }, owner: { select: { name: true } }, stage: true, classification: true, estimatedValue: true, createdAt: true }, orderBy: { createdAt: 'asc' } })
    const groups = new Map<string, typeof leads>()
    for (const lead of leads) for (const key of keys(lead)) groups.set(key, [...(groups.get(key) ?? []), lead])
    const duplicateGroups = [...groups.entries()].filter(([, matching]) => matching.length > 1).map(([key, matching]) => ({ key, leads: [...new Map(matching.map(lead => [lead.id, lead])).values()] }))
    return NextResponse.json({ groups: duplicateGroups }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to load duplicates' }, { status: 403 })
  }
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  try {
    assertAdmin(user)
    const input = mergeSchema.parse(await request.json())
    const [primary, duplicate] = await Promise.all([
      prisma.lead.findUnique({ where: { id: input.primaryId } }),
      prisma.lead.findUnique({ where: { id: input.duplicateId } }),
    ])
    if (!primary || !duplicate) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
    if (primary.divisionId !== duplicate.divisionId) return NextResponse.json({ error: 'Leads from different divisions cannot be merged' }, { status: 422 })
    if (duplicate.archivedAt) return NextResponse.json({ error: 'The duplicate lead is already archived' }, { status: 409 })
    const result = await prisma.$transaction(async tx => {
      await tx.activity.updateMany({ where: { leadId: duplicate.id }, data: { leadId: primary.id } })
      await tx.followUp.updateMany({ where: { leadId: duplicate.id }, data: { leadId: primary.id } })
      await tx.attachment.updateMany({ where: { leadId: duplicate.id }, data: { leadId: primary.id } })
      const pending = await tx.followUp.findFirst({ where: { leadId: primary.id, status: 'PENDING' }, orderBy: { scheduledAt: 'asc' } })
      const mergedTags = [...new Set([...primary.tags, ...duplicate.tags])]
      const mergedChannels = [...new Set([...primary.contactChannels, ...duplicate.contactChannels])]
      const kept = await tx.lead.update({ where: { id: primary.id }, data: { phone: primary.phone ?? duplicate.phone, email: primary.email ?? duplicate.email, leadLink: primary.leadLink ?? duplicate.leadLink, source: primary.source ?? duplicate.source, serviceInterest: primary.serviceInterest ?? duplicate.serviceInterest, estimatedValue: primary.estimatedValue ?? duplicate.estimatedValue, tags: mergedTags, contactChannels: mergedChannels, nextFollowUpAt: pending?.scheduledAt ?? null, version: { increment: 1 }, updatedById: user.id } })
      const archived = await tx.lead.update({ where: { id: duplicate.id }, data: { archivedAt: new Date(), version: { increment: 1 }, updatedById: user.id } })
      await tx.activity.create({ data: { type: 'COMMENT', body: `Merged duplicate lead ${duplicate.reference} into ${primary.reference}`, leadId: primary.id, userId: user.id, metadata: { action: 'DUPLICATE_MERGED', duplicateLeadId: duplicate.id } } })
      await tx.auditLog.create({ data: { action: 'LEADS_MERGED', entityType: 'Lead', entityId: primary.id, before: { duplicateLeadId: duplicate.id, duplicateReference: duplicate.reference }, after: { primaryReference: primary.reference, archivedDuplicateId: archived.id }, userId: user.id } })
      return { kept, archived }
    })
    return NextResponse.json({ lead: result.kept, archivedDuplicateId: result.archived.id })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Choose a primary and duplicate lead' }, { status: 422 })
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to merge leads' }, { status: 403 })
  }
}
