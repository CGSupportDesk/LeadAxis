import { NextResponse, type NextRequest } from 'next/server'
import { getCurrentUser } from '../../../../src/server/auth'
import { leadVisibilityWhere } from '../../../../src/server/authorization'
import { prisma } from '../../../../src/server/prisma'
import { endOfBusinessDayUtc, startOfBusinessDayUtc } from '../../../../src/lib/cron'

export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const where = { ...leadVisibilityWhere(user), archivedAt: null }
  const now = new Date(); const startOfDay = startOfBusinessDayUtc(now); const endOfDay = endOfBusinessDayUtc(now)
  const [active, hot, converted, pipeline, followUpsDue] = await Promise.all([
    prisma.lead.count({ where }),
    prisma.lead.count({ where: { ...where, classification: 'HOT' } }),
    prisma.lead.count({ where: { ...where, stage: 'CONVERTED' } }),
    prisma.lead.aggregate({ where, _sum: { estimatedValue: true } }),
    prisma.followUp.count({ where: { lead: { ...leadVisibilityWhere(user), archivedAt: null, stage: { notIn: ['CONVERTED', 'LOST'] } }, status: 'PENDING', scheduledAt: { gte: startOfDay, lte: endOfDay } } }),
  ])
  return NextResponse.json({ active, hot, cold: active - hot, converted, conversionRate: active ? Math.round(converted / active * 1000) / 10 : 0, pipelineValue: pipeline._sum.estimatedValue?.toString() ?? '0', followUpsDue }, { headers: { 'Cache-Control': 'private, no-store' } })
}
