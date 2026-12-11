import { NextResponse, type NextRequest } from 'next/server'
import { getCurrentUser } from '../../../src/server/auth'
import { leadVisibilityWhere } from '../../../src/server/authorization'
import { prisma } from '../../../src/server/prisma'

export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const url = new URL(request.url)
  const from = url.searchParams.get('from') ? new Date(url.searchParams.get('from')!) : null
  const to = url.searchParams.get('to') ? new Date(url.searchParams.get('to')!) : null
  const followUps = await prisma.followUp.findMany({ where: { status: 'PENDING', lead: { ...leadVisibilityWhere(user), archivedAt: null, stage: { notIn: ['CONVERTED', 'LOST'] } }, ...(from || to ? { scheduledAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}) }, include: { lead: { select: { id: true, reference: true, businessName: true, classification: true, stage: true, ownerName: true, division: { select: { name: true } } } } }, orderBy: { scheduledAt: 'asc' }, take: 200 })
  return NextResponse.json({ followUps }, { headers: { 'Cache-Control': 'private, no-store' } })
}
