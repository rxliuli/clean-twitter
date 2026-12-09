import { afterEach, describe, expect, it } from 'vitest'
import { hideDiscoverMore, isStatusPathname } from './hideDiscoverMore'

interface FakeStyle {
  tagName: string
  dataset: Record<string, string | undefined>
  textContent: string | null
  removed: boolean
  remove(): void
}

function createFakeDom(initialPathname: string) {
  const styles: FakeStyle[] = []
  const listeners = new Map<string, Set<() => void>>()
  const loc = { pathname: initialPathname }

  const makeStyle = (): FakeStyle => {
    const dataset: Record<string, string | undefined> = {}
    const style: FakeStyle = {
      tagName: 'STYLE',
      dataset,
      textContent: null,
      removed: false,
      remove() {
        this.removed = true
        const idx = styles.indexOf(this)
        if (idx >= 0) styles.splice(idx, 1)
      },
    }
    return style
  }

  const doc = {
    head: {
      appendChild(el: FakeStyle) {
        styles.push(el)
        return el
      },
    },
    createElement(tag: string) {
      if (tag.toLowerCase() !== 'style') {
        throw new Error(`Unexpected tag: ${tag}`)
      }
      return makeStyle()
    },
    querySelector(sel: string) {
      return this.querySelectorAll(sel)[0] ?? null
    },
    querySelectorAll(sel: string) {
      const m = sel.match(/^style\[data-clean-twitter="([^"]*)"\]$/)
      if (m) {
        return styles.filter((s) => s.dataset.cleanTwitter === m[1])
      }
      if (sel === 'style[data-clean-twitter]') {
        return styles.filter((s) => s.dataset.cleanTwitter !== undefined)
      }
      return []
    },
  }

  const win = {
    addEventListener(type: string, fn: () => void) {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type)!.add(fn)
    },
    removeEventListener(type: string, fn: () => void) {
      listeners.get(type)?.delete(fn)
    },
    dispatch(type: string) {
      listeners.get(type)?.forEach((fn) => fn())
    },
  }

  return { doc, win, loc, styles, listeners }
}

describe('isStatusPathname', () => {
  it('matches tweet detail status paths only', () => {
    expect(isStatusPathname('/nateberkopec/status/2130409180695793949')).toBe(
      true,
    )
    expect(isStatusPathname('/i/web/status/2130409180695793949')).toBe(true)
    expect(
      isStatusPathname('/nateberkopec/status/2130409180695793949/photo/1'),
    ).toBe(true)
    expect(isStatusPathname('/home')).toBe(false)
    expect(isStatusPathname('/explore')).toBe(false)
    expect(isStatusPathname('/cloudflare')).toBe(false)
    expect(isStatusPathname('/search')).toBe(false)
    expect(isStatusPathname('/status/notanumber')).toBe(false)
  })
})

describe('hideDiscoverMore plugin lifecycle', () => {
  const originalDocument = globalThis.document
  const originalWindow = globalThis.window
  const originalLocation = globalThis.location

  afterEach(() => {
    globalThis.document = originalDocument
    globalThis.window = originalWindow
    globalThis.location = originalLocation
  })

  it('injects CSS only on status routes and removes it when navigating away or cleaning up', () => {
    const env = createFakeDom('/cloudflare')
    globalThis.document = env.doc as unknown as Document
    globalThis.window = env.win as unknown as Window & typeof globalThis
    globalThis.location = env.loc as unknown as Location

    const plugin = hideDiscoverMore()
    const cleanup = plugin.init() as () => void

    // Profile page: must not inject hideDiscoverMore CSS
    expect(env.styles.length).toBe(0)

    // SPA navigate to Tweet Detail
    env.loc.pathname = '/nateberkopec/status/2130409180695793949'
    plugin.observer?.()
    expect(env.styles.length).toBe(2)
    expect(
      env.styles.every((s) => s.dataset.cleanTwitter === 'hideDiscoverMore'),
    ).toBe(true)

    // Repeated observer calls must not duplicate styles
    plugin.observer?.()
    expect(env.styles.length).toBe(2)

    // Navigate back to Explore via popstate: removes styles immediately
    env.loc.pathname = '/explore'
    env.win.dispatch('popstate')
    expect(env.styles.length).toBe(0)

    // Re-enter status page and disable plugin via cleanup
    env.loc.pathname = '/supabase/status/2130679254220488967'
    plugin.observer?.()
    expect(env.styles.length).toBe(2)

    cleanup()
    expect(env.styles.length).toBe(0)
    expect(env.listeners.get('popstate')?.size ?? 0).toBe(0)
  })
})
