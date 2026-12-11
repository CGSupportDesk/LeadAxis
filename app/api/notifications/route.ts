import { NextResponse, type NextRequest } from 'next/server'
import { getCurrentUser } from '../../../src/server/auth'
import { prisma } from '../../../src/server/prisma'

export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const notifications = await prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 50 })
  return NextResponse.json({ notifications }, { headers: { 'Cache-Control': 'private, no-store' } })
}

export async function PATCH(request: NextRequest) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const input = await request.json().catch(() => ({})) as { id?: string }
  await prisma.notification.updateMany({ where: { userId: user.id, readAt: null, ...(input.id ? { id: input.id } : {}) }, data: { readAt: new Date() } })
  return NextResponse.json({ ok: true })
}
