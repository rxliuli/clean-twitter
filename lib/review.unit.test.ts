import { toLocalDateKey } from '@extport/sdk/review'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reviewPrompt } from './review'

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

describe('clean-twitter reviewPrompt config & migration', () => {
  const T0 = new Date(2026, 10, 1, 12, 0, 0).getTime()
  let localStore: Record<string, unknown>
  let syncStore: Record<string, unknown>

  beforeEach(() => {
    localStore = {}
    syncStore = {}
    vi.stubGlobal('browser', {
      storage: {
        local: createMemoryArea(localStore),
        sync: createMemoryArea(syncStore),
      },
      runtime: {
        id: 'lbbfmkbgembfbohdadeggdcgdkmfdmpb',
        getURL: () => 'chrome-extension://lbbfmkbgembfbohdadeggdcgdkmfdmpb/',
      },
    })
    reviewPrompt.resetSessionCache()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('unlocks after 7 days and 5 distinct active days under extport-review-usage', async () => {
    await reviewPrompt.ensureInstalled(T0)
    for (let day = 0; day < 5; day++) {
      await reviewPrompt.recordAction(T0 + day * DAY_MS)
      await reviewPrompt.recordAction(T0 + day * DAY_MS + 60_000)
    }

    expect((await reviewPrompt.getMeta(T0 + 6 * DAY_MS)).visible).toBe(false)
    expect(await reviewPrompt.getMeta(T0 + 7 * DAY_MS)).toMatchObject({
      visible: true,
      canSnooze: true,
      activeDays: 5,
      reviewUrl:
        'https://chromewebstore.google.com/detail/lbbfmkbgembfbohdadeggdcgdkmfdmpb/reviews',
    })
  })

  it('migrates legacy review-usage (activeDays) into extport-review-usage', async () => {
    const legacyDays = Array.from({ length: 5 }, (_, i) =>
      toLocalDateKey(T0 + i * DAY_MS),
    )
    localStore['review-usage'] = { installedAt: T0, activeDays: legacyDays }

    const meta = await reviewPrompt.getMeta(T0 + 7 * DAY_MS)
    expect(meta.visible).toBe(true)
    expect(meta.activeDays).toBe(5)
    expect(localStore['extport-review-usage']).toEqual({
      installedAt: T0,
      actions: 0,
      activeDays: legacyDays,
    })
    expect(localStore['review-usage']).toBeUndefined()
  })
})
