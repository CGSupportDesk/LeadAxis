import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { afterAll, describe, expect, it } from 'vitest'
import { leadVisibilityWhere } from '../../src/server/authorization'
import { NextRequest } from 'next/server'
import { GET as runReminders } from '../../app/api/cron/reminders/route'

const integrationEnabled = Boolean(process.env.INTEGRATION_DATABASE_URL)
const describeIntegration = integrationEnabled ? describe : describe.skip
const prisma = new PrismaClient()

describeIntegration('LeadAxis PostgreSQL integration', () => {
  afterAll(async () => { await prisma.$disconnect() })

  it('persists a lead and its activity in one database transaction', async () => {
    const suffix = randomUUID()
    const division = await prisma.division.create({ data: { name: `Integration ${suffix}`, description: 'Test-only division' } })
    const user = await prisma.user.create({ data: { employeeId: `TEST-${suffix.slice(0, 12)}`, name: 'Integration User', username: `integration-${suffix}`, usernameNormalized: `integration-${suffix}`, passwordHash: 'test-hash', divisionId: division.id } })
    try {
      const result = await prisma.$transaction(async tx => {
        const lead = await tx.lead.create({ data: { reference: `TEST-${suffix}`, businessName: 'Integration Lead', contactChannels: [], divisionId: division.id, ownerId: user.id, createdById: user.id, updatedById: user.id } })
        const activity = await tx.activity.create({ data: { type: 'COMMENT', body: 'Persisted integration activity', leadId: lead.id, userId: user.id } })
        return { lead, activity }
      })
      const persisted = await prisma.lead.findUnique({ where: { id: result.lead.id }, include: { activities: true } })
      expect(persisted?.reference).toBe(`TEST-${suffix}`)
      expect(persisted?.activities).toHaveLength(1)
      expect(result.activity.body).toBe('Persisted integration activity')
    } finally {
      await prisma.lead.deleteMany({ where: { divisionId: division.id } })
      await prisma.user.delete({ where: { id: user.id } })
      await prisma.division.delete({ where: { id: division.id } })
    }
  })

  it('enforces division and owner scopes in real PostgreSQL queries', async () => {
    const suffix = randomUUID()
    const [studio, edtech] = await Promise.all([
      prisma.division.create({ data: { name: `Studio ${suffix}`, description: 'Test-only division' } }),
      prisma.division.create({ data: { name: `EdTech ${suffix}`, description: 'Test-only division' } }),
    ])
    const admin = await prisma.user.create({ data: { employeeId: `ADM-${suffix.slice(0, 10)}`, name: 'Integration Admin', username: `admin-${suffix}`, usernameNormalized: `admin-${suffix}`, passwordHash: 'test-hash', role: 'ADMIN', divisionId: studio.id } })
    const studioOwner = await prisma.user.create({ data: { employeeId: `STU-${suffix.slice(0, 10)}`, name: 'Studio Owner', username: `studio-${suffix}`, usernameNormalized: `studio-${suffix}`, passwordHash: 'test-hash', divisionId: studio.id } })
    const studioPeer = await prisma.user.create({ data: { employeeId: `STP-${suffix.slice(0, 10)}`, name: 'Studio Peer', username: `peer-${suffix}`, usernameNormalized: `peer-${suffix}`, passwordHash: 'test-hash', divisionId: studio.id } })
    const edtechOwner = await prisma.user.create({ data: { employeeId: `EDU-${suffix.slice(0, 10)}`, name: 'EdTech Owner', username: `edtech-${suffix}`, usernameNormalized: `edtech-${suffix}`, passwordHash: 'test-hash', divisionId: edtech.id } })
    const leads = await Promise.all([
      prisma.lead.create({ data: { reference: `STU-${suffix}`, businessName: 'Studio Lead', contactChannels: [], divisionId: studio.id, ownerId: studioOwner.id, createdById: studioOwner.id, updatedById: studioOwner.id } }),
      prisma.lead.create({ data: { reference: `STP-${suffix}`, businessName: 'Studio Peer Lead', contactChannels: [], divisionId: studio.id, ownerId: studioPeer.id, createdById: studioPeer.id, updatedById: studioPeer.id } }),
      prisma.lead.create({ data: { reference: `EDU-${suffix}`, businessName: 'EdTech Lead', contactChannels: [], divisionId: edtech.id, ownerId: edtechOwner.id, createdById: edtechOwner.id, updatedById: edtechOwner.id } }),
    ])
    try {
      const userShape = (user: typeof admin) => ({ id: user.id, employeeId: user.employeeId, name: user.name, username: user.username, email: user.email, role: user.role, status: user.status, forcePasswordChange: user.forcePasswordChange, divisionId: user.divisionId, division: { id: user.divisionId, name: 'test' } })
      await expect(prisma.lead.findMany({ where: leadVisibilityWhere(userShape(studioOwner)), orderBy: { reference: 'asc' } })).resolves.toHaveLength(1)
      await expect(prisma.lead.findMany({ where: leadVisibilityWhere(userShape(edtechOwner)) })).resolves.toHaveLength(1)
      await expect(prisma.lead.findMany({ where: leadVisibilityWhere(userShape(admin)) })).resolves.toHaveLength(3)
      expect(leads.map(lead => lead.reference).sort()).toEqual([`EDU-${suffix}`, `STP-${suffix}`, `STU-${suffix}`].sort())
    } finally {
      await prisma.lead.deleteMany({ where: { id: { in: leads.map(lead => lead.id) } } })
      await prisma.user.deleteMany({ where: { id: { in: [admin.id, studioOwner.id, studioPeer.id, edtechOwner.id] } } })
      await prisma.division.deleteMany({ where: { id: { in: [studio.id, edtech.id] } } })
    }
  })

  it('persists import batches and archives their leads with an audit record on rollback', async () => {
    const suffix = randomUUID()
    const division = await prisma.division.create({ data: { name: `Import ${suffix}`, description: 'Test-only division' } })
    const user = await prisma.user.create({ data: { employeeId: `IMP-${suffix.slice(0, 12)}`, name: 'Import Administrator', username: `import-${suffix}`, usernameNormalized: `import-${suffix}`, passwordHash: 'test-hash', role: 'ADMIN', divisionId: division.id } })
    try {
      const batch = await prisma.importBatch.create({ data: { fileName: 'leads.csv', totalRows: 1, createdRows: 1, createdById: user.id } })
      const lead = await prisma.lead.create({ data: { reference: `IMP-${suffix}`, businessName: 'Imported Lead', contactChannels: [], divisionId: division.id, ownerId: user.id, createdById: user.id, updatedById: user.id, importBatchId: batch.id } })
      const archived = await prisma.$transaction(async tx => {
        const result = await tx.lead.updateMany({ where: { importBatchId: batch.id, archivedAt: null }, data: { archivedAt: new Date(), updatedById: user.id, version: { increment: 1 } } })
        await tx.importBatch.update({ where: { id: batch.id }, data: { status: 'ROLLED_BACK', rolledBackAt: new Date() } })
        await tx.auditLog.create({ data: { action: 'IMPORT_BATCH_ROLLED_BACK', entityType: 'ImportBatch', entityId: batch.id, after: { archivedCount: result.count }, userId: user.id } })
        return result.count
      })
      const persisted = await prisma.lead.findUnique({ where: { id: lead.id } })
      const persistedBatch = await prisma.importBatch.findUnique({ where: { id: batch.id } })
      const audit = await prisma.auditLog.findFirst({ where: { entityId: batch.id, action: 'IMPORT_BATCH_ROLLED_BACK' } })
      expect(archived).toBe(1)
      expect(persisted?.archivedAt).not.toBeNull()
      expect(persisted?.version).toBe(2)
      expect(persistedBatch?.status).toBe('ROLLED_BACK')
      expect(audit?.after).toMatchObject({ archivedCount: 1 })
    } finally {
      await prisma.auditLog.deleteMany({ where: { userId: user.id } })
      await prisma.lead.deleteMany({ where: { divisionId: division.id } })
      await prisma.importBatch.deleteMany({ where: { createdById: user.id } })
      await prisma.user.delete({ where: { id: user.id } })
      await prisma.division.delete({ where: { id: division.id } })
    }
  })

  it('authorizes reminder execution and deduplicates due notifications', async () => {
    const suffix = randomUUID()
    const division = await prisma.division.create({ data: { name: `Reminder ${suffix}`, description: 'Test-only division' } })
    const user = await prisma.user.create({ data: { employeeId: `REM-${suffix.slice(0, 12)}`, name: 'Reminder User', username: `reminder-${suffix}`, usernameNormalized: `reminder-${suffix}`, passwordHash: 'test-hash', divisionId: division.id } })
    let leadId = ''
    try {
      const lead = await prisma.lead.create({ data: { reference: `REM-${suffix}`, businessName: 'Reminder Lead', contactChannels: [], divisionId: division.id, ownerId: user.id, createdById: user.id, updatedById: user.id } })
      leadId = lead.id
      const followUp = await prisma.followUp.create({ data: { scheduledAt: new Date(Date.now() - 60_000), leadId: lead.id, userId: user.id } })
      const cronSecret = process.env.CRON_SECRET ?? 'integration-cron-secret'
      const unauthorized = await runReminders(new NextRequest('http://localhost/api/cron/reminders'))
      expect(unauthorized.status).toBe(401)
      const first = await runReminders(new NextRequest('http://localhost/api/cron/reminders', { headers: { authorization: `Bearer ${cronSecret}` } }))
      const second = await runReminders(new NextRequest('http://localhost/api/cron/reminders', { headers: { authorization: `Bearer ${cronSecret}` } }))
      await expect(first.json()).resolves.toMatchObject({ scanned: 1, created: 1 })
      await expect(second.json()).resolves.toMatchObject({ scanned: 1, created: 0 })
      await expect(prisma.notification.count({ where: { userId: user.id, dedupeKey: { contains: followUp.id } } })).resolves.toBe(1)
    } finally {
      await prisma.notification.deleteMany({ where: { userId: user.id } })
      if (leadId) await prisma.followUp.deleteMany({ where: { leadId } })
      await prisma.lead.deleteMany({ where: { divisionId: division.id } })
      await prisma.user.delete({ where: { id: user.id } })
      await prisma.division.delete({ where: { id: division.id } })
    }
  })
})
