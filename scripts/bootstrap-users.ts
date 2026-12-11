import argon2 from 'argon2'
import { PrismaClient, Role } from '@prisma/client'

const prisma = new PrismaClient()

function required(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`${name} is required`)
  return value
}

async function main() {
  const accounts = [
    { username: 'admin', name: 'LeadAxis Administrator', password: required('LEADAXIS_ADMIN_PASSWORD'), role: Role.ADMIN, divisionName: 'Studio', forcePasswordChange: false },
    { username: 'kris', name: 'Kris', password: required('LEADAXIS_STUDIO_PASSWORD'), role: Role.SALES_EXECUTIVE, divisionName: 'Studio', forcePasswordChange: false },
    { username: 'sach', name: 'Sach', password: required('LEADAXIS_EDTECH_PASSWORD'), role: Role.SALES_EXECUTIVE, divisionName: 'EdTech', forcePasswordChange: false },
  ]
  const divisions = await prisma.division.findMany({ where: { name: { in: ['Studio', 'EdTech'] }, active: true } })
  if (divisions.length !== 2) throw new Error('Both active Studio and EdTech divisions must exist before bootstrapping users')
  const divisionByName = new Map(divisions.map(division => [division.name, division]))
  await prisma.$transaction(async tx => {
    for (const account of accounts) {
      const division = divisionByName.get(account.divisionName)
      if (!division) throw new Error(`Missing active division: ${account.divisionName}`)
      const passwordHash = await argon2.hash(account.password, { type: argon2.argon2id })
      const existing = await tx.user.findUnique({ where: { usernameNormalized: account.username } })
      await tx.user.upsert({
        where: { usernameNormalized: account.username },
        update: { name: account.name, passwordHash, role: account.role, status: 'ACTIVE', forcePasswordChange: account.forcePasswordChange, divisionId: division.id },
        create: { employeeId: `EMP-${Date.now().toString(36).toUpperCase()}-${account.username.toUpperCase()}`, name: account.name, username: account.username, usernameNormalized: account.username, passwordHash, role: account.role, status: 'ACTIVE', forcePasswordChange: account.forcePasswordChange, divisionId: division.id },
      })
      console.log(`${existing ? 'Updated' : 'Created'} ${account.role === Role.ADMIN ? 'admin' : account.divisionName} account: ${account.username}`)
    }
  })
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1 }).finally(() => { void prisma.$disconnect() })
