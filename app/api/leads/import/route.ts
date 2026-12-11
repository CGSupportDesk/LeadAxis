import { NextResponse, type NextRequest } from 'next/server'
import { getCurrentUser } from '../../../../src/server/auth'
import { prisma } from '../../../../src/server/prisma'
import { parseLeadsFromCsv, parseLeadsFromSpreadsheet } from '../../../../src/lib/csv'
import { parseLeadValue, validateLeadInput } from '../../../../src/lib/lead-validation'
import { buildDuplicateLeadWhere } from '../../../../src/lib/lead-duplicates'
import { PIPELINE_STAGES } from '../../../../src/lib/lead-workflow'

export async function POST(request: NextRequest) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  if (user.role !== 'ADMIN') return NextResponse.json({ error: 'Administrator permission required' }, { status: 403 })
  const form = await request.formData()
  const file = form.get('file')
  if (!(file instanceof File)) return NextResponse.json({ error: 'CSV or Excel file is required' }, { status: 422 })
  if (file.size > 10 * 1024 * 1024) return NextResponse.json({ error: 'Import files must be 10 MB or smaller' }, { status: 422 })
  try {
    const excel = /\.(xlsx|xls)$/i.test(file.name) || file.type.includes('spreadsheet') || file.type.includes('excel')
    const rows = excel ? parseLeadsFromSpreadsheet(await file.arrayBuffer()) : parseLeadsFromCsv(await file.text())
    if (rows.length > 1000) return NextResponse.json({ error: 'Import is limited to 1,000 rows per request' }, { status: 422 })
    const divisions = await prisma.division.findMany({ where: { active: true }, include: { users: true } })
    const result = await prisma.$transaction(async tx => {
      const batch = await tx.importBatch.create({ data: { fileName: file.name, totalRows: rows.length, createdRows: 0, createdById: user.id } })
      let count = 0
      for (const row of rows) {
        const division = divisions.find(item => item.name.toLowerCase() === row.division.trim().toLowerCase())
        const ownerName = (row.assignedEmployee || row.owner).trim()
        const owner = division?.users.find(item => item.name.toLowerCase() === ownerName.toLowerCase() && item.status === 'ACTIVE')
        const classification = row.classification.toLowerCase() === 'hot' ? 'HOT' : 'COLD'
        const stage = row.stage.toUpperCase().replaceAll(' ', '_')
        const validation = validateLeadInput({ businessName: row.business, leadLink: row.leadLink, phone: row.phone, email: row.email, classification, followUpAt: row.followUp || undefined })
        const estimatedValue = parseLeadValue(row.value)
        if (!division || !owner || !validation.valid || (row.value.trim() && estimatedValue === null) || !['hot', 'cold'].includes(row.classification.trim().toLowerCase()) || !PIPELINE_STAGES.includes(stage as typeof PIPELINE_STAGES[number]) || (!row.value && !row.followUp && !row.owner)) throw new Error(`Invalid import row for ${row.business || 'unnamed lead'}`)
        const duplicate = await tx.lead.findFirst({ where: buildDuplicateLeadWhere(division.id, validation.normalized), select: { reference: true } })
        if (duplicate) throw new Error(`Duplicate active lead found for ${row.business}`)
        const lead = await tx.lead.create({ data: { reference: row.id || `LD-${Date.now().toString(36).toUpperCase()}-${count}`, businessName: validation.normalized.businessName, leadLink: validation.normalized.leadLink || null, phone: validation.normalized.phone || null, email: validation.normalized.email || null, ownerName: ownerName || owner.name, classification, stage: stage as 'NEW_LEAD', contactChannels: row.contactChannel ? row.contactChannel.split(/[;,]/).map(channel => channel.trim().toUpperCase()).filter(Boolean) : [], source: row.source || null, estimatedValue, nextFollowUpAt: row.followUp ? new Date(row.followUp) : null, divisionId: division.id, ownerId: owner.id, createdById: user.id, updatedById: user.id, importBatchId: batch.id } })
        if (row.comments) await tx.activity.create({ data: { type: 'COMMENT', body: row.comments, leadId: lead.id, userId: user.id } })
        if (row.followUp) {
          const followUp = await tx.followUp.create({ data: { scheduledAt: new Date(row.followUp), note: row.comments || null, leadId: lead.id, userId: owner.id } })
          await tx.activity.create({ data: { type: 'FOLLOW_UP_SCHEDULED', body: `Follow-up scheduled for ${followUp.scheduledAt.toISOString()}`, leadId: lead.id, userId: user.id, metadata: { followUpId: followUp.id } } })
        }
        await tx.auditLog.create({ data: { action: 'LEAD_IMPORTED', entityType: 'Lead', entityId: lead.id, after: { reference: lead.reference }, userId: user.id } })
        count += 1
      }
      await tx.importBatch.update({ where: { id: batch.id }, data: { createdRows: count } })
      await tx.auditLog.create({ data: { action: 'IMPORT_BATCH_CREATED', entityType: 'ImportBatch', entityId: batch.id, after: { fileName: file.name, totalRows: rows.length, createdRows: count }, userId: user.id } })
      return { count, batchId: batch.id }
    })
    return NextResponse.json({ created: result.count, batchId: result.batchId })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to import leads' }, { status: 422 })
  }
}
