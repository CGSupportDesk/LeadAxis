export function isAuthorizedCronRequest(authorization: string | null, cronSecret: string): boolean {
  return Boolean(cronSecret) && authorization === `Bearer ${cronSecret}`
}

const BUSINESS_TIMEZONE_OFFSET_MINUTES = 330

export function businessDateKey(value: Date): string {
  const businessTime = new Date(value.getTime() + BUSINESS_TIMEZONE_OFFSET_MINUTES * 60_000)
  return `${businessTime.getUTCFullYear()}-${String(businessTime.getUTCMonth() + 1).padStart(2, '0')}-${String(businessTime.getUTCDate()).padStart(2, '0')}`
}

export function endOfBusinessDayUtc(now: Date): Date {
  const businessTime = new Date(now.getTime() + BUSINESS_TIMEZONE_OFFSET_MINUTES * 60_000)
  return new Date(Date.UTC(businessTime.getUTCFullYear(), businessTime.getUTCMonth(), businessTime.getUTCDate(), 23, 59, 59, 999) - BUSINESS_TIMEZONE_OFFSET_MINUTES * 60_000)
}

export function startOfBusinessDayUtc(now: Date): Date {
  return new Date(endOfBusinessDayUtc(now).getTime() - 24 * 60 * 60 * 1000 + 1)
}

export function followUpNotificationDedupeKey(followUpId: string, scheduledAt: Date): string {
  return `follow-up:${followUpId}:${businessDateKey(scheduledAt)}`
}
