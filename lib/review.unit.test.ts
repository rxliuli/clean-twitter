import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ensureReviewInstallTime,
  getReviewPromptMeta,
  getStoreReviewUrl,
  markReviewDismissed,
  markReviewReviewed,
  recordActiveDay,
  resetReviewThresholdCache,
  REVIEW_MIN_ACTIVE_DAYS,
  REVIEW_MIN_AGE_MS,
  REVIEW_SNOOZE_MS,
  REVIEW_STATE_KEY,
  REVIEW_USAGE_KEY,
  snoozeReviewPrompt,
  STORE_REVIEW_URLS,
  toLocalDateKey,
} from './review'

const DAY_MS = 24 * 60 * 60 * 1000

function createMemoryArea(store: Record<string, unknown>) {
  return {
    get: vi.fn(async (keys?: string | string[]) => {
      if (!keys) return { ...store }
      const list = Array.isArray(keys) ? keys : [keys]
      const out: Record<string, unknown> = {}
      for (const k of list) {
        if (k in store) out[k] = store[k]
      }
      return out
    }),
    set: vi.fn(async (items: Record<string, unknown>) => {
      Object.assign(store, items)
    }),
    remove: vi.fn(async (keys: string | string[]) => {
      const list = Array.isArray(keys) ? keys : [keys]
      for (const k of list) delete store[k]
    }),
  }
}

describe('clean-twitter review prompt logic', () => {
  const T0 = new Date(2026, 10, 1, 12, 0, 0).getTime()
  let localStore: Record<string, unknown>
  let syncStore: Record<string, unknown>
  let localArea: ReturnType<typeof createMemoryArea>
  let syncArea: ReturnType<typeof createMemoryArea>

  beforeEach(() => {
    localStore = {}
    syncStore = {}
    localArea = createMemoryArea(localStore)
    syncArea = createMemoryArea(syncStore)
    vi.stubGlobal('browser', {
      storage: {
        local: localArea,
        sync: syncArea,
      },
      runtime: { id: 'lbbfmkbgembfbohdadeggdcgdkmfdmpb' },
    })
    resetReviewThresholdCache()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('initializes installedAt once and preserves it on subsequent calls', async () => {
    const first = await ensureReviewInstallTime(T0)
    expect(first).toEqual({ installedAt: T0, activeDays: [] })

    const second = await ensureReviewInstallTime(T0 + 60_000)
    expect(second).toEqual({ installedAt: T0, activeDays: [] })
  })

  it('deduplicates same-day visits and stops writing once REVIEW_MIN_ACTIVE_DAYS is reached', async () => {
    await ensureReviewInstallTime(T0)
    localArea.set.mockClear()

    // Multiple visits on day 0 write only once
    await recordActiveDay(T0)
    await recordActiveDay(T0 + 60_000)
    await recordActiveDay(T0 + 120_000)
    expect(localArea.set).toHaveBeenCalledTimes(1)

    // Even after session cache reset, revisiting the same day does not rewrite storage
    resetReviewThresholdCache()
    await recordActiveDay(T0 + 180_000)
    expect(localArea.set).toHaveBeenCalledTimes(1)

    // Record remaining active days plus extras beyond the threshold
    for (let day = 1; day < REVIEW_MIN_ACTIVE_DAYS + 3; day++) {
      await recordActiveDay(T0 + day * DAY_MS)
    }

    expect(localArea.set).toHaveBeenCalledTimes(REVIEW_MIN_ACTIVE_DAYS)
    expect(localStore[REVIEW_USAGE_KEY]).toEqual({
      installedAt: T0,
      activeDays: Array.from({ length: REVIEW_MIN_ACTIVE_DAYS }, (_, i) =>
        toLocalDateKey(T0 + i * DAY_MS),
      ),
    })
  })

  it('stays hidden until both min age and min active days are met', async () => {
    await ensureReviewInstallTime(T0)

    // Enough age, not enough active days
    expect(
      await getReviewPromptMeta(T0 + REVIEW_MIN_AGE_MS + 1000),
    ).toMatchObject({ visible: false })

    // Enough active days, not enough age
    for (let day = 0; day < REVIEW_MIN_ACTIVE_DAYS; day++) {
      await recordActiveDay(T0 + day * DAY_MS)
    }
    expect(
      await getReviewPromptMeta(T0 + REVIEW_MIN_AGE_MS - 1000),
    ).toMatchObject({ visible: false })

    // Both met
    expect(await getReviewPromptMeta(T0 + REVIEW_MIN_AGE_MS)).toEqual({
      visible: true,
      canSnooze: true,
      activeDaysCount: REVIEW_MIN_ACTIVE_DAYS,
    })
  })

  it('hides permanently after marking reviewed or dismissed', async () => {
    localStore[REVIEW_USAGE_KEY] = {
      installedAt: T0,
      activeDays: Array.from({ length: REVIEW_MIN_ACTIVE_DAYS }, (_, i) =>
        toLocalDateKey(T0 + i * DAY_MS),
      ),
    }

    await markReviewReviewed()
    expect(
      await getReviewPromptMeta(T0 + REVIEW_MIN_AGE_MS * 10),
    ).toMatchObject({ visible: false })

    delete syncStore[REVIEW_STATE_KEY]
    await markReviewDismissed()
    expect(
      await getReviewPromptMeta(T0 + REVIEW_MIN_AGE_MS * 10),
    ).toMatchObject({ visible: false })
  })

  it('supports snoozing once for 14 days and disables further snoozes', async () => {
    const eligibleAt = T0 + REVIEW_MIN_AGE_MS
    localStore[REVIEW_USAGE_KEY] = {
      installedAt: T0,
      activeDays: Array.from({ length: REVIEW_MIN_ACTIVE_DAYS }, (_, i) =>
        toLocalDateKey(T0 + i * DAY_MS),
      ),
    }

    await snoozeReviewPrompt(eligibleAt)

    expect(
      await getReviewPromptMeta(eligibleAt + REVIEW_SNOOZE_MS - 1000),
    ).toMatchObject({ visible: false })

    expect(await getReviewPromptMeta(eligibleAt + REVIEW_SNOOZE_MS)).toEqual({
      visible: true,
      canSnooze: false,
      activeDaysCount: REVIEW_MIN_ACTIVE_DAYS,
    })

    await snoozeReviewPrompt(eligibleAt + REVIEW_SNOOZE_MS)
    expect(
      await getReviewPromptMeta(eligibleAt + REVIEW_SNOOZE_MS * 5),
    ).toMatchObject({ visible: false })
  })

  it('falls back to local storage when sync storage fails', async () => {
    localStore[REVIEW_USAGE_KEY] = {
      installedAt: T0,
      activeDays: Array.from({ length: REVIEW_MIN_ACTIVE_DAYS }, (_, i) =>
        toLocalDateKey(T0 + i * DAY_MS),
      ),
    }
    syncArea.set.mockRejectedValueOnce(new Error('sync disabled'))
    syncArea.get.mockRejectedValueOnce(new Error('sync disabled'))

    await markReviewDismissed()
    expect(localStore[REVIEW_STATE_KEY]).toEqual({ status: 'dismissed' })
    expect(
      await getReviewPromptMeta(T0 + REVIEW_MIN_AGE_MS * 2),
    ).toMatchObject({ visible: false })
  })

  it('returns the right store review URL per browser', () => {
    expect(getStoreReviewUrl({ browserTarget: 'chrome' })).toBe(
      STORE_REVIEW_URLS.chrome,
    )
    expect(getStoreReviewUrl({ browserTarget: 'edge' })).toBe(
      STORE_REVIEW_URLS.edge,
    )
    expect(getStoreReviewUrl({ browserTarget: 'firefox' })).toBe(
      STORE_REVIEW_URLS.firefox,
    )
    expect(getStoreReviewUrl({ browserTarget: 'safari' })).toBe(
      STORE_REVIEW_URLS.safari,
    )
    expect(
      getStoreReviewUrl({
        runtimeId: 'akhbfdeilcclmfbmbkndjabkgfhgdede',
      }),
    ).toBe(STORE_REVIEW_URLS.edge)
    expect(
      getStoreReviewUrl({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
      }),
    ).toBe(STORE_REVIEW_URLS.edge)
    expect(
      getStoreReviewUrl({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120.0.0.0 Safari/537.36',
      }),
    ).toBe(STORE_REVIEW_URLS.chrome)
  })
})
