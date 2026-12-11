import { normalizePhone } from './lead-validation'

export type DuplicateLeadInput = { businessName: string; email?: string; phone?: string }

export function duplicateLeadKey(divisionId: string, input: DuplicateLeadInput): string {
  return [divisionId, input.businessName.trim().toLowerCase(), input.email?.trim().toLowerCase() ?? '', input.phone ? normalizePhone(input.phone) : ''].join('|')
}

export function duplicateLeadKeys(divisionId: string, input: DuplicateLeadInput): string[] {
  const keys = [`${divisionId}|business|${input.businessName.trim().toLowerCase()}`]
  if (input.email?.trim()) keys.push(`${divisionId}|email|${input.email.trim().toLowerCase()}`)
  if (input.phone?.trim()) keys.push(`${divisionId}|phone|${normalizePhone(input.phone)}`)
  return keys
}

export function buildDuplicateLeadWhere(divisionId: string, input: DuplicateLeadInput) {
  const matches: Array<Record<string, unknown>> = [{ businessName: { equals: input.businessName, mode: 'insensitive' } }]
  if (input.email) matches.push({ email: input.email })
  if (input.phone) matches.push({ phone: input.phone })
  return { divisionId, archivedAt: null, OR: matches }
}
