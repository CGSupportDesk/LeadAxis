import argon2 from 'argon2'
import { PrismaClient, Role } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const studio = await prisma.division.upsert({ where: { name: 'Studio' }, update: { active: true, description: 'Creative services, branding, marketing, design and content production.' }, create: { name: 'Studio', description: 'Creative services, branding, marketing, design and content production.' } })
  const edtech = await prisma.division.upsert({ where: { name: 'EdTech' }, update: { active: true, description: 'Training, education, courses and partnerships.' }, create: { name: 'EdTech', description: 'Training, education, courses and partnerships.' } })
  if (process.env.SEED_DEMO_DATA !== '1') { console.log(`LeadAxis master data ready: ${studio.name}, ${edtech.name}`); return }
  const passwordHash = await argon2.hash('LeadAxisDemo12!', { type: argon2.argon2id })
  const admin = await prisma.user.upsert({ where: { usernameNormalized: 'demo.admin' }, update: { forcePasswordChange: false }, create: { employeeId: 'EMP-DEMO-001', name: 'Demo Administrator', username: 'demo.admin', usernameNormalized: 'demo.admin', passwordHash, role: Role.ADMIN, forcePasswordChange: false, divisionId: studio.id } })
  const studioUser = await prisma.user.upsert({ where: { usernameNormalized: 'demo.studio' }, update: {}, create: { employeeId: 'EMP-DEMO-002', name: 'Demo Studio Executive', username: 'demo.studio', usernameNormalized: 'demo.studio', passwordHash, role: Role.SALES_EXECUTIVE, forcePasswordChange: false, divisionId: studio.id } })
  const edtechUser = await prisma.user.upsert({ where: { usernameNormalized: 'demo.edtech' }, update: {}, create: { employeeId: 'EMP-DEMO-003', name: 'Demo EdTech Executive', username: 'demo.edtech', usernameNormalized: 'demo.edtech', passwordHash, role: Role.SALES_EXECUTIVE, forcePasswordChange: false, divisionId: edtech.id } })
  await prisma.lead.upsert({ where: { reference: 'DEMO-STUDIO-001' }, update: {}, create: { reference: 'DEMO-STUDIO-001', businessName: 'Studio Demo Lead', contactChannels: ['CALL'], divisionId: studio.id, ownerId: studioUser.id, createdById: admin.id, updatedById: admin.id } })
  await prisma.lead.upsert({ where: { reference: 'DEMO-EDTECH-001' }, update: {}, create: { reference: 'DEMO-EDTECH-001', businessName: 'EdTech Demo Lead', contactChannels: ['EMAIL'], divisionId: edtech.id, ownerId: edtechUser.id, createdById: admin.id, updatedById: admin.id } })
  console.log(`Fictional development administrator created: ${admin.username}`)
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => prisma.$disconnect())
