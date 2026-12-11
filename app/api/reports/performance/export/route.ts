import { NextResponse, type NextRequest } from 'next/server'
import * as XLSX from 'xlsx'
import { getCurrentUser } from '../../../../../src/server/auth'
import { prisma } from '../../../../../src/server/prisma'

function csv(value: unknown): string { const text = String(value ?? '').replace(/\r?\n/g, ' '); return /[",]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text }

export async function GET(request: NextRequest) {
  const actor = await getCurrentUser(request)
  if (!actor) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const url = new URL(request.url)
  const from = url.searchParams.get('from') ? new Date(url.searchParams.get('from')!) : new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  const to = url.searchParams.get('to') ? new Date(url.searchParams.get('to')!) : new Date()
  const divisionId = url.searchParams.get('divisionId')
  const userId = url.searchParams.get('userId')
  const users = await prisma.user.findMany({ where: actor.role === 'ADMIN' ? { status: 'ACTIVE', ...(divisionId ? { divisionId } : {}), ...(userId ? { id: userId } : {}) } : { id: actor.id, status: 'ACTIVE' }, include: { division: true }, orderBy: { name: 'asc' } })
  const rows = await Promise.all(users.map(async user => {
    const scope = { ownerId: user.id, divisionId: user.divisionId, createdAt: { gte: from, lte: to }, archivedAt: null }
    const [leads, hot, converted, revenue, followUpsDue] = await Promise.all([prisma.lead.count({ where: scope }), prisma.lead.count({ where: { ...scope, classification: 'HOT' } }), prisma.lead.count({ where: { ...scope, stage: 'CONVERTED' } }), prisma.lead.aggregate({ where: { ...scope, stage: 'CONVERTED' }, _sum: { convertedValue: true } }), prisma.followUp.count({ where: { userId: user.id, status: 'PENDING', scheduledAt: { gte: from, lte: to } } })])
    return [user.employeeId, user.name, user.division.name, leads, hot, converted, leads ? Math.round(converted / leads * 1000) / 10 : 0, revenue._sum.convertedValue?.toString() ?? '0', followUpsDue]
  }))
  const headers = ['employeeId', 'employeeName', 'division', 'leads', 'hotLeads', 'converted', 'conversionRate', 'revenue', 'pendingFollowUps']
  if (url.searchParams.get('format') === 'xlsx') {
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([headers, ...rows]), 'Performance')
    const output = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })
    return new NextResponse(new Uint8Array(output), { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="leadaxis-performance-${from.toISOString().slice(0, 10)}-${to.toISOString().slice(0, 10)}.xlsx"`, 'Cache-Control': 'private, no-store' } })
  }
  const body = [headers.join(','), ...rows.map(row => row.map(csv).join(','))].join('\r\n') + '\r\n'
  return new NextResponse(body, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="leadaxis-performance-${from.toISOString().slice(0, 10)}-${to.toISOString().slice(0, 10)}.csv"`, 'Cache-Control': 'private, no-store' } })
}
