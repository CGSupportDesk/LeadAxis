import { describe, expect, it } from 'vitest'
import { canAccessLead, canAssignLeads, canCreateForDivision, canViewAllReports } from '../src/lib/authz'
import { summarizeLeads } from '../src/lib/analytics'
import { parseLeadValue, validateLeadInput } from '../src/lib/lead-validation'
import { changeLeadStage } from '../src/lib/lead-workflow'
import { createSessionToken, hashSessionToken, sessionExpiry } from '../src/lib/session'
import { parseLeadsFromCsv, parseLeadsFromSpreadsheet, serializeLeadsToCsv } from '../src/lib/csv'
import * as XLSX from 'xlsx'
import { validatePassword } from '../src/lib/password-policy'
import { readServerEnv } from '../src/lib/env'
import { businessDateKey, endOfBusinessDayUtc, followUpNotificationDedupeKey, isAuthorizedCronRequest, startOfBusinessDayUtc } from '../src/lib/cron'
import { buildDuplicateLeadWhere, duplicateLeadKey, duplicateLeadKeys } from '../src/lib/lead-duplicates'
import { middleware } from '../middleware'
import { NextRequest } from 'next/server'

const admin = { id: 'admin', role: 'ADMIN' as const, divisionId: 'studio', status: 'ACTIVE' as const }
const studioOwner = { id: 'owner-1', role: 'SALES_EXECUTIVE' as const, divisionId: 'studio', status: 'ACTIVE' as const }
const edtechOwner = { id: 'owner-2', role: 'SALES_EXECUTIVE' as const, divisionId: 'edtech', status: 'ACTIVE' as const }
const inactiveOwner = { ...studioOwner, status: 'INACTIVE' as const }
const lead = { id: 'lead-1', divisionId: 'studio', ownerId: 'owner-1', stage: 'NEW_LEAD' as const, version: 1 }

describe('LeadAxis authorization', () => {
  it('allows admins and the owning employee, but isolates other divisions and owners', () => {
    expect(canAccessLead(admin, lead)).toBe(true)
    expect(canAccessLead(studioOwner, lead)).toBe(true)
    expect(canAccessLead(edtechOwner, lead)).toBe(false)
    expect(canAccessLead(inactiveOwner, lead)).toBe(false)
    expect(canCreateForDivision(admin, 'edtech')).toBe(true)
    expect(canCreateForDivision(studioOwner, 'edtech')).toBe(false)
    expect(canAssignLeads(admin)).toBe(true)
    expect(canAssignLeads(studioOwner)).toBe(false)
    expect(canViewAllReports(admin)).toBe(true)
    expect(canViewAllReports(studioOwner)).toBe(false)
  })
})

describe('LeadAxis lead validation', () => {
  it('requires at least one contact path and normalizes valid input', () => {
    expect(validateLeadInput({ businessName: '  Acme  ', classification: 'COLD' }).valid).toBe(false)
    const result = validateLeadInput({ businessName: '  Acme  ', email: 'HELLO@ACME.COM', classification: 'COLD' })
    expect(result).toEqual({ valid: true, normalized: { businessName: 'Acme', email: 'hello@acme.com', leadLink: '', phone: '', classification: 'COLD' } })
    expect(validateLeadInput({ businessName: 'Acme', phone: '+919999999999', classification: 'COLD', followUpAt: new Date(Date.now() - 60_000).toISOString() })).toMatchObject({ valid: false })
  })
})

describe('LeadAxis contact normalization', () => {
  it('normalizes contact fields consistently for create, import, and edit flows', () => {
    expect(validateLeadInput({ businessName: 'Acme', phone: '+91 (98765) 43210', classification: 'COLD' })).toMatchObject({ valid: true, normalized: { phone: '+919876543210' } })
    expect(validateLeadInput({ businessName: 'Acme', email: 'HELLO@ACME.TEST', classification: 'COLD' })).toMatchObject({ valid: true, normalized: { email: 'hello@acme.test' } })
    expect(parseLeadValue('₹ 50,000')).toBe(50000)
    expect(parseLeadValue('-10')).toBeNull()
    expect(parseLeadValue('not-a-number')).toBeNull()
  })
})

describe('LeadAxis pipeline workflow', () => {
  it('requires lost reasons and protects against stale writes', () => {
    expect(() => changeLeadStage(studioOwner, lead, { stage: 'LOST', expectedVersion: 1 })).toThrow('reason')
    expect(() => changeLeadStage(studioOwner, lead, { stage: 'CONTACTED', expectedVersion: 0 })).toThrow('changed')
    const updated = changeLeadStage(studioOwner, lead, { stage: 'CONVERTED', convertedValue: 1000, expectedVersion: 1 })
    expect(updated.stage).toBe('CONVERTED')
    expect(updated.version).toBe(2)
    expect(updated.convertedValue).toBe(1000)
  })
})

describe('LeadAxis analytics and sessions', () => {
  it('derives summary metrics from leads and hashes session tokens', async () => {
    const summary = summarizeLeads([
      { classification: 'Hot', stage: 'CONVERTED', value: '₹1,20,000', followUp: 'Today, 10:00 AM' },
      { classification: 'Cold', stage: 'NEW_LEAD', value: '₹40,000', followUp: 'Tomorrow' },
    ])
    expect(summary).toMatchObject({ active: 2, hot: 1, converted: 1, conversionRate: 50, pipelineValue: 160000, followUpsDue: 1 })
    const token = createSessionToken()
    expect(token).toHaveLength(43)
    expect(await hashSessionToken(token)).toHaveLength(64)
    expect(sessionExpiry(new Date('2026-01-01T00:00:00Z')).toISOString()).toBe('2026-01-31T00:00:00.000Z')
    expect(sessionExpiry(new Date('2026-01-01T00:00:00Z'), false).toISOString()).toBe('2026-01-01T08:00:00.000Z')
  })
})

describe('LeadAxis export', () => {
  it('escapes commas, quotes, and line breaks in CSV output', () => {
    const csv = serializeLeadsToCsv([
      { id: 'LD-1', business: 'Acme, "North"', owner: 'Amal', division: 'Studio', classification: 'Hot', stage: 'New lead', value: '₹1,000', followUp: 'Today' },
      { id: 'LD-2', business: '=HYPERLINK("https://evil.test")', owner: 'Amal', division: 'Studio', classification: 'Cold', stage: 'New lead', value: '₹500', followUp: 'Tomorrow' },
    ])
    expect(csv).toContain("'=HYPERLINK")
    expect(csv).toContain('"Acme, ""North"""')
    expect(csv.split('\r\n')).toHaveLength(4)
    expect(parseLeadsFromCsv(csv)[0].business).toBe('Acme, "North"')
    expect(() => parseLeadsFromCsv('id,business')).toThrow('headers')
  })

  it('parses the strict Excel import template', () => {
    const workbook = XLSX.utils.book_new()
    const sheet = XLSX.utils.aoa_to_sheet([['id', 'business', 'owner', 'division', 'classification', 'stage', 'value', 'followUp'], ['LD-2', 'North Studio', 'Amal', 'Studio', 'Hot', 'New Lead', '50000', '2026-12-20']])
    XLSX.utils.book_append_sheet(workbook, sheet, 'Leads')
    const parsed = parseLeadsFromSpreadsheet(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }))
    expect(parsed).toEqual([{ id: 'LD-2', business: 'North Studio', owner: 'Amal', division: 'Studio', classification: 'Hot', stage: 'New Lead', value: '50000', followUp: '2026-12-20' }])
    const badWorkbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(badWorkbook, XLSX.utils.aoa_to_sheet([['wrong', 'headers']]), 'Leads')
    expect(() => parseLeadsFromSpreadsheet(XLSX.write(badWorkbook, { type: 'array', bookType: 'xlsx' }))).toThrow('headers')
  })

  it('parses the full administrator import template', () => {
    const csv = 'Business Name,Lead Link,Phone Number,Email,Owner Name,Lead Classification,Contact Channel,Comments,Next Follow-up Date,Sales Status,Lead Source,Assigned Employee,Business Division,Estimated Deal Value\nAcme Studio,https://example.com,+919876543210,hello@example.com,Amal,Hot,Call,Initial enquiry,2026-12-20,New Lead,Referral,Amal,Studio,50000\n'
    expect(parseLeadsFromCsv(csv)[0]).toMatchObject({ business: 'Acme Studio', leadLink: 'https://example.com', phone: '+919876543210', email: 'hello@example.com', source: 'Referral', assignedEmployee: 'Amal', division: 'Studio', value: '50000' })
  })
})

describe('LeadAxis password policy', () => {
  it('accepts simple non-empty passwords without complexity or username rules', () => {
    expect(validatePassword('7447', 'admin').valid).toBe(true)
    expect(validatePassword('123', 'kris').valid).toBe(true)
    expect(validatePassword('SecurePassword12', 'amal').valid).toBe(true)
    expect(validatePassword('', 'amal').valid).toBe(false)
    expect(validatePassword('a'.repeat(257), 'amal').valid).toBe(false)
  })
})

describe('LeadAxis server environment', () => {
  it('requires server-only values and rejects client-prefixed secrets', () => {
    expect(() => readServerEnv({})).toThrow('DATABASE_URL')
    expect(() => readServerEnv({ DATABASE_URL: 'postgres://db', SESSION_SECRET: 'session', CRON_SECRET: 'cron', VITE_SESSION_SECRET: 'leak' })).toThrow('VITE_')
    expect(readServerEnv({ DATABASE_URL: 'postgres://db', SESSION_SECRET: 'session', CRON_SECRET: 'cron' })).toEqual({ databaseUrl: 'postgres://db', sessionSecret: 'session', cronSecret: 'cron' })
  })
})

describe('LeadAxis scheduled reminders', () => {
  it('requires the exact bearer secret and generates stable daily dedupe keys', () => {
    expect(isAuthorizedCronRequest('Bearer cron-secret', 'cron-secret')).toBe(true)
    expect(isAuthorizedCronRequest('Bearer wrong', 'cron-secret')).toBe(false)
    expect(isAuthorizedCronRequest(null, 'cron-secret')).toBe(false)
    expect(businessDateKey(new Date('2026-12-11T18:30:00Z'))).toBe('2026-12-12')
    expect(endOfBusinessDayUtc(new Date('2026-12-11T18:30:00Z')).toISOString()).toBe('2026-12-12T18:29:59.999Z')
    expect(startOfBusinessDayUtc(new Date('2026-12-11T18:30:00Z')).toISOString()).toBe('2026-12-11T18:30:00.000Z')
    expect(followUpNotificationDedupeKey('follow-1', new Date('2026-12-11T18:30:00Z'))).toBe('follow-up:follow-1:2026-12-12')
  })
})

describe('LeadAxis duplicate lead detection', () => {
  it('matches active leads within the same division by business, email, or normalized phone', () => {
    expect(buildDuplicateLeadWhere('studio', { businessName: 'Acme Studio', email: 'hello@acme.test', phone: '+919876543210' })).toEqual({ divisionId: 'studio', archivedAt: null, OR: [{ businessName: { equals: 'Acme Studio', mode: 'insensitive' } }, { email: 'hello@acme.test' }, { phone: '+919876543210' }] })
    expect(buildDuplicateLeadWhere('edtech', { businessName: 'North Academy' }).OR).toHaveLength(1)
    expect(duplicateLeadKey('studio', { businessName: ' Acme ', email: 'HELLO@ACME.TEST', phone: '+91 9876543210' })).toBe('studio|acme|hello@acme.test|+919876543210')
    expect(duplicateLeadKeys('studio', { businessName: 'Acme Studio', email: 'hello@acme.test', phone: '+91 9876543210' })).toEqual(['studio|business|acme studio', 'studio|email|hello@acme.test', 'studio|phone|+919876543210'])
  })
})

describe('LeadAxis API origin protection', () => {
  it('rejects foreign browser origins for mutating requests', async () => {
    const request = new NextRequest('https://leadaxis.example/api/leads', { method: 'POST', headers: { origin: 'https://evil.example' } })
    const response = middleware(request)
    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toMatchObject({ error: 'Cross-origin request blocked' })
  })

  it('allows same-origin browser writes when the host is forwarded', () => {
    const request = new NextRequest('http://127.0.0.1:3000/api/leads', { method: 'POST', headers: { origin: 'http://127.0.0.1:3000', host: '127.0.0.1:3000' } })
    expect(middleware(request).status).toBe(200)
  })
})
