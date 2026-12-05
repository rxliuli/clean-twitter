export const REVIEW_USAGE_KEY = 'review-usage'
export const REVIEW_STATE_KEY = 'review-state'

export const REVIEW_MIN_ACTIVE_DAYS = 5
export const REVIEW_MIN_AGE_MS = 7 * 24 * 60 * 60 * 1000
export const REVIEW_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000
export const REVIEW_MAX_SNOOZES = 1

export const STORE_REVIEW_URLS = {
  chrome:
    'https://chromewebstore.google.com/detail/lbbfmkbgembfbohdadeggdcgdkmfdmpb/reviews',
  edge: 'https://microsoftedge.microsoft.com/addons/detail/akhbfdeilcclmfbmbkndjabkgfhgdede',
  firefox:
    'https://addons.mozilla.org/en-US/firefox/addon/clean-twitter-2333/reviews/',
  safari: 'https://apps.apple.com/app/id6752027292?action=write-review',
} as const

export const FEEDBACK_URL = 'https://discord.gg/gFhKUthc88'

const EDGE_EXTENSION_ID = 'akhbfdeilcclmfbmbkndjabkgfhgdede'

export interface ReviewUsage {
  installedAt: number
  activeDays: string[]
}

export interface ReviewPromptState {
  status: 'reviewed' | 'dismissed' | 'snoozed'
  snoozedUntil?: number
  snoozeCount?: number
}

export interface ReviewPromptMeta {
  visible: boolean
  canSnooze: boolean
  activeDaysCount: number
}

let thresholdReachedInSession = false
let lastRecordedDayInSession: string | null = null

export function resetReviewThresholdCache() {
  thresholdReachedInSession = false
  lastRecordedDayInSession = null
}

export function toLocalDateKey(now = Date.now()): string {
  const date = new Date(now)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function hasLocalStorage(): boolean {
  return typeof browser !== 'undefined' && !!browser.storage?.local
}

function hasSyncStorage(): boolean {
  return typeof browser !== 'undefined' && !!browser.storage?.sync
}

async function readReviewUsage(): Promise<ReviewUsage | undefined> {
  if (!hasLocalStorage()) {
    return undefined
  }
  const result = await browser.storage.local.get(REVIEW_USAGE_KEY)
  const raw = result[REVIEW_USAGE_KEY] as Partial<ReviewUsage> | undefined
  if (
    !raw ||
    typeof raw.installedAt !== 'number' ||
    !Array.isArray(raw.activeDays)
  ) {
    return undefined
  }
  const activeDays = raw.activeDays.filter(
    (day): day is string => typeof day === 'string' && day.length > 0,
  )
  return {
    installedAt: raw.installedAt,
    activeDays,
  }
}

async function writeReviewUsage(usage: ReviewUsage): Promise<void> {
  if (!hasLocalStorage()) {
    return
  }
  await browser.storage.local.set({ [REVIEW_USAGE_KEY]: usage })
}

async function readReviewState(): Promise<ReviewPromptState | undefined> {
  if (hasSyncStorage()) {
    try {
      const result = await browser.storage.sync.get(REVIEW_STATE_KEY)
      const raw = result[REVIEW_STATE_KEY] as ReviewPromptState | undefined
      if (raw) {
        return raw
      }
    } catch {
      // Fall back to local storage if sync is unavailable
    }
  }
  if (!hasLocalStorage()) {
    return undefined
  }
  const localResult = await browser.storage.local.get(REVIEW_STATE_KEY)
  return localResult[REVIEW_STATE_KEY] as ReviewPromptState | undefined
}

async function writeReviewState(state: ReviewPromptState): Promise<void> {
  if (hasSyncStorage()) {
    try {
      await browser.storage.sync.set({ [REVIEW_STATE_KEY]: state })
      return
    } catch {
      // Fall back to local storage if sync is unavailable
    }
  }
  if (hasLocalStorage()) {
    await browser.storage.local.set({ [REVIEW_STATE_KEY]: state })
  }
}

export async function ensureReviewInstallTime(
  now = Date.now(),
): Promise<ReviewUsage | undefined> {
  if (!hasLocalStorage()) {
    return undefined
  }
  try {
    const existing = await readReviewUsage()
    if (existing) {
      return existing
    }
    const initial: ReviewUsage = { installedAt: now, activeDays: [] }
    await writeReviewUsage(initial)
    return initial
  } catch (error) {
    console.error('Failed to initialize review install time', error)
    return undefined
  }
}

let pendingRecord: Promise<void> = Promise.resolve()

export function recordActiveDay(now = Date.now()): Promise<void> {
  const dayKey = toLocalDateKey(now)
  if (
    thresholdReachedInSession ||
    lastRecordedDayInSession === dayKey ||
    !hasLocalStorage()
  ) {
    return Promise.resolve()
  }
  pendingRecord = pendingRecord
    .then(async () => {
      if (thresholdReachedInSession || lastRecordedDayInSession === dayKey) {
        return
      }
      const existing = await readReviewUsage()
      const existingDays = existing?.activeDays ?? []
      if (existingDays.length >= REVIEW_MIN_ACTIVE_DAYS) {
        thresholdReachedInSession = true
        return
      }
      if (existingDays.includes(dayKey)) {
        lastRecordedDayInSession = dayKey
        return
      }
      const nextDays = [...existingDays, dayKey]
      const next: ReviewUsage = {
        installedAt: existing?.installedAt ?? now,
        activeDays: nextDays,
      }
      await writeReviewUsage(next)
      lastRecordedDayInSession = dayKey
      if (nextDays.length >= REVIEW_MIN_ACTIVE_DAYS) {
        thresholdReachedInSession = true
      }
    })
    .catch((error) => {
      console.error('Failed to record active day', error)
    })
  return pendingRecord
}

export async function getReviewPromptMeta(
  now = Date.now(),
): Promise<ReviewPromptMeta> {
  const hidden: ReviewPromptMeta = {
    visible: false,
    canSnooze: false,
    activeDaysCount: 0,
  }
  if (!hasLocalStorage()) {
    return hidden
  }
  try {
    const state = await readReviewState()
    if (state?.status === 'reviewed' || state?.status === 'dismissed') {
      return hidden
    }
    if (
      state?.status === 'snoozed' &&
      typeof state.snoozedUntil === 'number' &&
      now < state.snoozedUntil
    ) {
      return hidden
    }
    const usage = await ensureReviewInstallTime(now)
    if (!usage) {
      return hidden
    }
    const eligible =
      usage.activeDays.length >= REVIEW_MIN_ACTIVE_DAYS &&
      now - usage.installedAt >= REVIEW_MIN_AGE_MS
    const snoozeCount = state?.snoozeCount ?? 0
    return {
      visible: eligible,
      canSnooze: snoozeCount < REVIEW_MAX_SNOOZES,
      activeDaysCount: usage.activeDays.length,
    }
  } catch (error) {
    console.error('Failed to check review prompt eligibility', error)
    return hidden
  }
}

export async function markReviewReviewed(): Promise<void> {
  await writeReviewState({ status: 'reviewed' })
}

export async function markReviewDismissed(): Promise<void> {
  await writeReviewState({ status: 'dismissed' })
}

export async function snoozeReviewPrompt(now = Date.now()): Promise<void> {
  const existing = await readReviewState()
  const nextCount = (existing?.snoozeCount ?? 0) + 1
  if (nextCount > REVIEW_MAX_SNOOZES) {
    await writeReviewState({ status: 'dismissed', snoozeCount: nextCount })
    return
  }
  await writeReviewState({
    status: 'snoozed',
    snoozedUntil: now + REVIEW_SNOOZE_MS,
    snoozeCount: nextCount,
  })
}

export function getStoreReviewUrl(options?: {
  browserTarget?: 'chrome' | 'edge' | 'firefox' | 'safari'
  userAgent?: string
  runtimeId?: string
}): string {
  if (options?.browserTarget) {
    return STORE_REVIEW_URLS[options.browserTarget]
  }
  if (import.meta.env.FIREFOX) {
    return STORE_REVIEW_URLS.firefox
  }
  if (import.meta.env.SAFARI) {
    return STORE_REVIEW_URLS.safari
  }
  const runtimeId =
    options?.runtimeId ??
    (typeof browser !== 'undefined' ? browser.runtime?.id : undefined)
  const ua =
    options?.userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '')
  if (runtimeId === EDGE_EXTENSION_ID || /\bEdg\//.test(ua)) {
    return STORE_REVIEW_URLS.edge
  }
  return STORE_REVIEW_URLS.chrome
}
