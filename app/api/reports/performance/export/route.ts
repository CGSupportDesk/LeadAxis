import { NextResponse, type NextRequest } from 'next/server'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import * as XLSX from 'xlsx'
import { getCurrentUser } from '../../../../../src/server/auth'
import { prisma } from '../../../../../src/server/prisma'
import { protectSpreadsheetCell } from '../../../../../src/lib/csv'

function csv(value: unknown): string { const text = protectSpreadsheetCell(value); return /[",]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text }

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
    const [leads, hot, converted, revenue, followUpsDue] = await Promise.all([prisma.lead.count({ where: scope }), prisma.lead.count({ where: { ...scope, classification: 'HOT' } }), prisma.lead.count({ where: { ...scope, stage: 'CONVERTED' } }), prisma.lead.aggregate({ where: { ...scope, stage: 'CONVERTED' }, _sum: { convertedValue: true } }), prisma.followUp.count({ where: { userId: user.id, status: 'PENDING', lead: { archivedAt: null, stage: { notIn: ['CONVERTED', 'LOST'] } }, scheduledAt: { gte: from, lte: to } } })])
    return [user.employeeId, user.name, user.division.name, leads, hot, converted, leads ? Math.round(converted / leads * 1000) / 10 : 0, revenue._sum.convertedValue?.toString() ?? '0', followUpsDue]
  }))
  const headers = ['employeeId', 'employeeName', 'division', 'leads', 'hotLeads', 'converted', 'conversionRate', 'revenue', 'pendingFollowUps']
  if (url.searchParams.get('format') === 'pdf') {
    const pdf = await PDFDocument.create()
    const regular = await pdf.embedFont(StandardFonts.Helvetica)
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
    let page = pdf.addPage([612, 792])
    let y = 750
    const addPage = () => { page = pdf.addPage([612, 792]); y = 750 }
    page.drawText('LeadAxis performance report', { x: 42, y, size: 16, font: bold, color: rgb(0.1, 0.12, 0.2) }); y -= 24
    page.drawText(`${from.toISOString().slice(0, 10)} to ${to.toISOString().slice(0, 10)}`, { x: 42, y, size: 9, font: regular, color: rgb(0.35, 0.38, 0.45) }); y -= 24
    page.drawText('Employee                         Division       Leads  Converted  Revenue       Pending', { x: 42, y, size: 8, font: bold }); y -= 14
    for (const row of rows) {
      if (y < 42) { addPage(); page.drawText('Employee                         Division       Leads  Converted  Revenue       Pending', { x: 42, y, size: 8, font: bold }); y -= 14 }
      const line = `${String(row[1]).slice(0, 28).padEnd(31)}${String(row[2]).slice(0, 14).padEnd(16)}${String(row[3]).padStart(5)}${String(row[5]).padStart(11)}  ₹${String(row[7]).padStart(10)}${String(row[8]).padStart(10)}`
      page.drawText(line.slice(0, 110), { x: 42, y, size: 7.5, font: regular }); y -= 13
    }
    const output = await pdf.save()
    const body = output.buffer.slice(output.byteOffset, output.byteOffset + output.byteLength) as ArrayBuffer
    return new NextResponse(body, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="leadaxis-performance-${from.toISOString().slice(0, 10)}-${to.toISOString().slice(0, 10)}.pdf"`, 'Cache-Control': 'private, no-store' } })
  }
  if (url.searchParams.get('format') === 'xlsx') {
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([headers, ...rows.map(row => row.map(protectSpreadsheetCell))]), 'Performance')
    const output = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })
    return new NextResponse(new Uint8Array(output), { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="leadaxis-performance-${from.toISOString().slice(0, 10)}-${to.toISOString().slice(0, 10)}.xlsx"`, 'Cache-Control': 'private, no-store' } })
  }
  const body = [headers.join(','), ...rows.map(row => row.map(csv).join(','))].join('\r\n') + '\r\n'
  return new NextResponse(body, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="leadaxis-performance-${from.toISOString().slice(0, 10)}-${to.toISOString().slice(0, 10)}.csv"`, 'Cache-Control': 'private, no-store' } })
}
