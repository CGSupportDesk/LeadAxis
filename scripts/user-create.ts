import argon2 from 'argon2'
import { PrismaClient, Role } from '@prisma/client'
import { createInterface } from 'node:readline/promises'
import { stdin as input, stdout as output } from 'node:process'

const prisma = new PrismaClient()
const rl = createInterface({ input, output })

async function ask(label: string, hidden = false): Promise<string> {
  if (!hidden) return (await rl.question(`${label}: `)).trim()
  process.stdout.write(`${label}: `)
  const chunks: Buffer[] = []
  return new Promise(resolve => {
    input.setRawMode?.(true); input.resume()
    const onData = (chunk: Buffer) => {
      if (chunk.toString() === '\r' || chunk.toString() === '\n') {
        input.setRawMode?.(false); input.removeListener('data', onData); process.stdout.write('\n'); resolve(Buffer.concat(chunks).toString().trim())
      } else if (chunk[0] === 3) {
        input.setRawMode?.(false); input.removeListener('data', onData); process.exit(1)
      } else chunks.push(chunk)
    }
    input.on('data', onData)
  })
}

async function main() {
  const username = (await ask('Username')).toLowerCase()
  const name = await ask('Name')
  const password = await ask('Password', true)
  const roleInput = (await ask('Role (ADMIN or SALES_EXECUTIVE)', false)).toUpperCase() || 'SALES_EXECUTIVE'
  const divisionName = await ask('Division (Studio or EdTech)')
  const role = roleInput === 'ADMIN' ? Role.ADMIN : Role.SALES_EXECUTIVE
  if (!username || !name || !password || !['ADMIN', 'SALES_EXECUTIVE'].includes(roleInput)) throw new Error('Username, name, password, and a valid role are required')
  const division = await prisma.division.findFirst({ where: { name: { equals: divisionName, mode: 'insensitive' }, active: true } })
  if (!division) throw new Error('Active division not found; use Studio or EdTech')
  const existing = await prisma.user.findUnique({ where: { usernameNormalized: username } })
  if (existing) throw new Error(`Username ${username} already exists; no password or account data was changed`)
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id })
  const user = await prisma.user.create({ data: { employeeId: `EMP-${Date.now().toString(36).toUpperCase()}`, name, username, usernameNormalized: username, passwordHash, role, status: 'ACTIVE', forcePasswordChange: role !== Role.ADMIN, divisionId: division.id } })
  console.log(`${user.role === Role.ADMIN ? 'Administrator' : 'Employee'} ${user.username} created in ${division.name}. Store the password securely; LeadAxis will not display it again.`)
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1 }).finally(() => { rl.close(); void prisma.$disconnect() })
