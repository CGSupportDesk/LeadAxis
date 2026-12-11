import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '../../../src/server/auth'
import { assertAdmin } from '../../../src/server/authorization'
import { prisma } from '../../../src/server/prisma'

const optionList = z.array(z.string().trim().min(1).max(240)).max(100)
const settingsSchema = z.object({ organisationName: z.string().trim().min(1).max(160), timezone: z.string().trim().min(1).max(80), currency: z.enum(['INR', 'USD', 'EUR', 'GBP']), dateFormat: z.enum(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']), workingDays: z.array(z.enum(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'])).min(1), reminderIntervals: z.array(z.number().int().min(0).max(365)).min(1), browserNotifications: z.boolean(), emailNotifications: z.boolean(), leadSources: optionList, serviceInterests: optionList, contactChannels: optionList, services: optionList, courses: optionList, contactOutcomes: optionList, lostReasons: optionList, tags: optionList })
const defaults = { organisationName: 'LeadAxis', timezone: 'Asia/Kolkata', currency: 'INR' as const, dateFormat: 'DD/MM/YYYY' as const, workingDays: ['MON', 'TUE', 'WED', 'THU', 'FRI'] as const, reminderIntervals: [0, 1, 3, 7], browserNotifications: true, emailNotifications: false, leadSources: ['Instagram', 'Facebook', 'LinkedIn', 'Google Search', 'Google Maps', 'Referral', 'Website enquiry', 'WhatsApp enquiry', 'Cold calling', 'Email outreach', 'Paid advertisement', 'Walk-in', 'Existing customer', 'Other'], serviceInterests: ['Branding', 'Website', 'Digital marketing', 'Courses'], contactChannels: ['Call', 'WhatsApp', 'Instagram'], services: ['Branding', 'Website', 'Digital marketing', 'Content production'], courses: ['LeadAxis fundamentals'], contactOutcomes: ['Connected', 'No answer', 'Interested', 'Not interested', 'Call back requested'], lostReasons: ['No response', 'Budget', 'Not a fit', 'Competitor', 'Not interested', 'Other'], tags: ['Priority', 'Warm', 'Partner', 'Referral'] }

export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  const record = await prisma.appSetting.findUnique({ where: { key: 'workspace' } })
  const parsed = settingsSchema.safeParse(record?.value)
  return NextResponse.json({ settings: parsed.success ? parsed.data : defaults }, { headers: { 'Cache-Control': 'private, no-store' } })
}

export async function PATCH(request: NextRequest) {
  const actor = await getCurrentUser(request)
  if (!actor) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  try {
    assertAdmin(actor)
    const input = settingsSchema.parse(await request.json())
    const setting = await prisma.appSetting.upsert({ where: { key: 'workspace' }, update: { value: input, updatedById: actor.id }, create: { key: 'workspace', value: input, updatedById: actor.id } })
    await prisma.auditLog.create({ data: { action: 'WORKSPACE_SETTINGS_UPDATED', entityType: 'AppSetting', entityId: setting.key, after: input, userId: actor.id } })
    return NextResponse.json({ settings: input })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid workspace settings', fields: error.flatten().fieldErrors }, { status: 422 })
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to save workspace settings' }, { status: 403 })
  }
}
