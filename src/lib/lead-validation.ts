export type LeadInput = {
  businessName: string
  leadLink?: string
  phone?: string
  email?: string
  classification: 'HOT' | 'COLD'
  followUpAt?: string
}

export type ValidationResult = { valid: true; normalized: LeadInput } | { valid: false; errors: Record<string, string> }

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const urlPattern = /^https?:\/\/[^\s]+$/i

export function normalizePhone(value: string): string {
  return value.trim().replace(/[().\s-]/g, '')
}

export function parseLeadValue(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const parsed = Number(trimmed.replace(/[^0-9.-]/g, ''))
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

export function validateLeadInput(input: LeadInput): ValidationResult {
  const errors: Record<string, string> = {}
  const businessName = input.businessName.trim()
  const phone = input.phone ? normalizePhone(input.phone) : ''
  const email = input.email?.trim().toLowerCase() ?? ''
  const leadLink = input.leadLink?.trim() ?? ''

  if (!businessName) errors.businessName = 'Business name is required'
  if (email && !emailPattern.test(email)) errors.email = 'Enter a valid email address'
  if (leadLink && !urlPattern.test(leadLink)) errors.leadLink = 'Enter a valid URL beginning with http:// or https://'
  if (!phone && !email && !leadLink) errors.contact = 'Add at least one phone number, email address, or lead link'
  if (input.followUpAt) {
    const followUpTime = Date.parse(input.followUpAt)
    if (Number.isNaN(followUpTime)) errors.followUpAt = 'Enter a valid follow-up date'
    else if (followUpTime <= Date.now()) errors.followUpAt = 'Follow-up must be scheduled in the future'
  }

  if (Object.keys(errors).length > 0) return { valid: false, errors }
  return { valid: true, normalized: { ...input, businessName, phone, email, leadLink } }
}
