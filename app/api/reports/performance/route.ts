import { NextResponse, type NextRequest } from 'next/server'
import { getCurrentUser } from '../../../../src/server/auth'
import { prisma } from '../../../../src/server/prisma'

export async function GET(request: NextRequest) {
  const actor = await getCurrentUser(request)
  if (!actor) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const url = new URL(request.url)
  const from = url.searchParams.get('from') ? new Date(url.searchParams.get('from')!) : new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  const to = url.searchParams.get('to') ? new Date(url.searchParams.get('to')!) : new Date()
  const divisionId = url.searchParams.get('divisionId')
  const userId = url.searchParams.get('userId')
  const users = await prisma.user.findMany({ where: actor.role === 'ADMIN' ? { status: 'ACTIVE', ...(divisionId ? { divisionId } : {}), ...(userId ? { id: userId } : {}) } : { id: actor.id, status: 'ACTIVE' }, include: { division: true }, orderBy: { name: 'asc' } })
  const performance = await Promise.all(users.map(async user => {
    const scope = { ownerId: user.id, divisionId: user.divisionId, createdAt: { gte: from, lte: to }, archivedAt: null }
    const [leads, hot, converted, revenue, followUpsDue] = await Promise.all([
      prisma.lead.count({ where: scope }),
      prisma.lead.count({ where: { ...scope, classification: 'HOT' } }),
      prisma.lead.count({ where: { ...scope, stage: 'CONVERTED' } }),
      prisma.lead.aggregate({ where: { ...scope, stage: 'CONVERTED' }, _sum: { convertedValue: true } }),
      prisma.followUp.count({ where: { userId: user.id, status: 'PENDING', lead: { archivedAt: null, stage: { notIn: ['CONVERTED', 'LOST'] } }, scheduledAt: { gte: from, lte: to } } }),
    ])
    return { user: { id: user.id, employeeId: user.employeeId, name: user.name, division: user.division.name }, leads, hot, converted, conversionRate: leads ? Math.round(converted / leads * 1000) / 10 : 0, revenue: revenue._sum.convertedValue?.toString() ?? '0', followUpsDue }
  }))
  return NextResponse.json({ from, to, performance }, { headers: { 'Cache-Control': 'private, no-store' } })
}
