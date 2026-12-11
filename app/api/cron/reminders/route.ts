import { NextResponse, type NextRequest } from 'next/server'
import { readServerEnv } from '../../../../src/lib/env'
import { endOfBusinessDayUtc, followUpNotificationDedupeKey, isAuthorizedCronRequest } from '../../../../src/lib/cron'
import { prisma } from '../../../../src/server/prisma'

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  const { cronSecret } = readServerEnv(process.env)
  if (!isAuthorizedCronRequest(request.headers.get('authorization'), cronSecret)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const endOfDay = endOfBusinessDayUtc(new Date())
  const due = await prisma.followUp.findMany({ where: { status: 'PENDING', scheduledAt: { lte: endOfDay }, lead: { archivedAt: null, stage: { notIn: ['CONVERTED', 'LOST'] } } }, select: { id: true, leadId: true, userId: true, scheduledAt: true, lead: { select: { businessName: true, reference: true } } } })
  let created = 0
  for (const followUp of due) {
    const dedupeKey = followUpNotificationDedupeKey(followUp.id, followUp.scheduledAt)
    const result = await prisma.notification.createMany({ data: [{ userId: followUp.userId, dedupeKey, title: 'Follow-up due', body: `${followUp.lead.reference} · ${followUp.lead.businessName} needs attention.`, relatedLeadId: followUp.leadId }], skipDuplicates: true })
    created += result.count
  }
  return NextResponse.json({ scanned: due.length, created }, { headers: { 'Cache-Control': 'private, no-store' } })
}
