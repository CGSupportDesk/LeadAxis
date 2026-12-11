export type ExportLead = {
  id: string
  business: string
  owner: string
  division: string
  classification: string
  stage: string
  value: string
  followUp: string
  leadLink?: string
  phone?: string
  email?: string
  contactChannel?: string
  comments?: string
  source?: string
  assignedEmployee?: string
}

const columns = ['id', 'business', 'owner', 'division', 'classification', 'stage', 'value', 'followUp'] as const
const importColumns = ['Business Name', 'Lead Link', 'Phone Number', 'Email', 'Owner Name', 'Lead Classification', 'Contact Channel', 'Comments', 'Next Follow-up Date', 'Sales Status', 'Lead Source', 'Assigned Employee', 'Business Division', 'Estimated Deal Value'] as const

export function serializeLeadsToCsv(leads: ExportLead[]): string {
  const header = columns.map(column => escapeCsv(column)).join(',')
  const rows = leads.map(lead => columns.map(column => escapeCsv(lead[column])).join(','))
  return [header, ...rows].join('\r\n') + '\r\n'
}

export function parseLeadsFromCsv(csv: string): ExportLead[] {
  const rows = parseRows(csv)
  if (rows.length === 0) return []
  const header = rows[0].join(',')
  if (header === importColumns.join(',')) return parseImportRows(rows.slice(1))
  if (header !== columns.join(',')) throw new Error(`CSV headers must be: ${columns.join(',')} or ${importColumns.join(',')}`)
  return rows.slice(1).filter(row => row.some(Boolean)).map(row => {
    if (row.length !== columns.length) throw new Error('CSV row has an unexpected number of columns')
    return Object.fromEntries(columns.map((column, index) => [column, row[index]])) as ExportLead
  })
}

export function parseLeadsFromSpreadsheet(buffer: ArrayBuffer): ExportLead[] {
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false })
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]]
  if (!firstSheet) return []
  const rows = XLSX.utils.sheet_to_json<string[]>(firstSheet, { header: 1, defval: '' })
  if (rows.length === 0) return []
  const header = rows[0].join(',')
  if (header === importColumns.join(',')) return parseImportRows(rows.slice(1).map(row => row.map(value => String(value ?? ''))))
  if (header !== columns.join(',')) throw new Error(`Excel headers must be: ${columns.join(',')} or ${importColumns.join(',')}`)
  return rows.slice(1).filter(row => row.some(Boolean)).map(row => {
    if (row.length !== columns.length) throw new Error('Excel row has an unexpected number of columns')
    return Object.fromEntries(columns.map((column, index) => [column, String(row[index] ?? '')])) as ExportLead
  })
}

function parseImportRows(rows: string[][]): ExportLead[] {
  return rows.filter(row => row.some(Boolean)).map(row => {
    if (row.length !== importColumns.length) throw new Error('Import row has an unexpected number of columns')
    const values = Object.fromEntries(importColumns.map((column, index) => [column, row[index] ?? '']))
    return { id: '', business: values['Business Name'], owner: values['Owner Name'], division: values['Business Division'], classification: values['Lead Classification'], stage: values['Sales Status'], value: values['Estimated Deal Value'], followUp: values['Next Follow-up Date'], leadLink: values['Lead Link'], phone: values['Phone Number'], email: values.Email, contactChannel: values['Contact Channel'], comments: values.Comments, source: values['Lead Source'], assignedEmployee: values['Assigned Employee'] }
  })
}

function escapeCsv(value: string): string {
  const normalized = protectSpreadsheetCell(value)
  return /[",]/.test(normalized) ? `"${normalized.replace(/"/g, '""')}"` : normalized
}

export function protectSpreadsheetCell(value: unknown): string {
  const normalized = String(value ?? '').replace(/\r?\n/g, ' ')
  return /^[=+\-@]/.test(normalized) ? `'${normalized}` : normalized
}

function parseRows(csv: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let value = ''
  let quoted = false
  for (let index = 0; index < csv.length; index += 1) {
    const character = csv[index]
    const next = csv[index + 1]
    if (character === '"' && quoted && next === '"') { value += '"'; index += 1; continue }
    if (character === '"') { quoted = !quoted; continue }
    if (character === ',' && !quoted) { row.push(value); value = ''; continue }
    if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && next === '\n') index += 1
      row.push(value); rows.push(row); row = []; value = ''; continue
    }
    value += character
  }
  if (value || row.length) { row.push(value); rows.push(row) }
  return rows
}
import * as XLSX from 'xlsx'

