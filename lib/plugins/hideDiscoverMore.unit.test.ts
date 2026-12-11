import { afterEach, describe, expect, it } from 'vitest'
import {
  STATUS_SECTION_ATTR,
  hideDiscoverMore,
  isStatusPathname,
} from './hideDiscoverMore'

interface FakeStyle {
  tagName: string
  dataset: Record<string, string | undefined>
  textContent: string | null
  removed: boolean
  remove(): void
}

interface FakeSection {
  tagName: 'SECTION'
  attrs: Map<string, string>
  getAttribute(name: string): string | null
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
  hasAttribute(name: string): boolean
}

function createFakeSection(): FakeSection {
  const attrs = new Map<string, string>()
  return {
    tagName: 'SECTION',
    attrs,
    getAttribute(name: string) {
      return attrs.get(name) ?? null
    },
    setAttribute(name: string, value: string) {
      attrs.set(name, value)
    },
    removeAttribute(name: string) {
      attrs.delete(name)
    },
    hasAttribute(name: string) {
      return attrs.has(name)
    },
  }
}

function createFakeDom(initialPathname: string, initialSections: FakeSection[] = []) {
  const styles: FakeStyle[] = []
  const sections: FakeSection[] = [...initialSections]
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
      if (sel === 'main section') {
        return sections
      }
      if (sel === `section[${STATUS_SECTION_ATTR}]`) {
        return sections.filter((s) => s.hasAttribute(STATUS_SECTION_ATTR))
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

  return { doc, win, loc, styles, sections, listeners }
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

  it('keeps outgoing status section hidden during back-navigation transition and never tags non-status sections', () => {
    const profileSection = createFakeSection()
    const env = createFakeDom('/cloudflare', [profileSection])
    globalThis.document = env.doc as unknown as Document
    globalThis.window = env.win as unknown as Window & typeof globalThis
    globalThis.location = env.loc as unknown as Location

    const plugin = hideDiscoverMore()
    const cleanup = plugin.init() as () => void

    // Scoped CSS is installed once, but Profile section must not be tagged
    expect(env.styles.length).toBe(2)
    expect(
      env.styles.every(
        (s) =>
          s.dataset.cleanTwitter === 'hideDiscoverMore' &&
          s.textContent?.includes(`section[${STATUS_SECTION_ATTR}="1"]`),
      ),
    ).toBe(true)
    expect(profileSection.hasAttribute(STATUS_SECTION_ATTR)).toBe(false)

    // Forward SPA transition: URL changes to /status/... before React unmounts profileSection
    env.loc.pathname = '/nateberkopec/status/2130409180695793949'
    plugin.observer?.()
    expect(profileSection.hasAttribute(STATUS_SECTION_ATTR)).toBe(false)

    // React unmounts profileSection and mounts a new statusSection
    const statusSection = createFakeSection()
    env.sections.splice(0, env.sections.length, statusSection)
    plugin.observer?.()
    expect(statusSection.getAttribute(STATUS_SECTION_ATTR)).toBe('1')
    expect(env.styles.length).toBe(2)

    // Back navigation via popstate: URL becomes /home while statusSection is STILL mounted
    // Outgoing statusSection must remain tagged and CSS must remain active to prevent flicker
    env.loc.pathname = '/home'
    env.win.dispatch('popstate')
    plugin.observer?.()
    expect(statusSection.getAttribute(STATUS_SECTION_ATTR)).toBe('1')
    expect(env.styles.length).toBe(2)

    // React finishes transitioning: unmounts statusSection and mounts homeSection
    const homeSection = createFakeSection()
    env.sections.splice(0, env.sections.length, homeSection)
    plugin.observer?.()
    expect(homeSection.hasAttribute(STATUS_SECTION_ATTR)).toBe(false)

    // Re-enter another status page and verify cleanup removes both CSS and section attr
    env.loc.pathname = '/supabase/status/2130679254220488967'
    const statusSection2 = createFakeSection()
    env.sections.splice(0, env.sections.length, statusSection2)
    plugin.observer?.()
    expect(statusSection2.getAttribute(STATUS_SECTION_ATTR)).toBe('1')

    cleanup()
    expect(env.styles.length).toBe(0)
    expect(statusSection2.hasAttribute(STATUS_SECTION_ATTR)).toBe(false)
    expect(env.listeners.get('popstate')?.size ?? 0).toBe(0)
  })
})
