import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  FOR_YOU_ATTR,
  getTabContainer,
  hideForYou,
  isHomePathname,
  isTabSelected,
} from './hideForYou'

interface FakeStyle {
  tagName: string
  dataset: Record<string, string | undefined>
  textContent: string | null
  removed: boolean
  remove(): void
}

interface FakeElement {
  tagName: string
  role?: string
  attrs: Map<string, string>
  parentElement: FakeElement | null
  children: FakeElement[]
  excludedAncestor: boolean
  clickCount: number
  getAttribute(name: string): string | null
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
  hasAttribute(name: string): boolean
  appendChild(child: FakeElement): FakeElement
  contains(target: FakeElement): boolean
  closest(selector: string): FakeElement | null
  querySelectorAll(selector: string): FakeElement[]
  click(): void
}

function createFakeElement(
  tagName: string,
  attrs: Record<string, string> = {},
  options: { excludedAncestor?: boolean } = {},
): FakeElement {
  const attrMap = new Map<string, string>(Object.entries(attrs))
  const el: FakeElement = {
    tagName: tagName.toUpperCase(),
    role: attrs.role,
    attrs: attrMap,
    parentElement: null,
    children: [],
    excludedAncestor: Boolean(options.excludedAncestor),
    clickCount: 0,
    getAttribute(name: string) {
      return attrMap.get(name) ?? null
    },
    setAttribute(name: string, value: string) {
      attrMap.set(name, value)
      if (name === 'role') el.role = value
    },
    removeAttribute(name: string) {
      attrMap.delete(name)
      if (name === 'role') el.role = undefined
    },
    hasAttribute(name: string) {
      return attrMap.has(name)
    },
    appendChild(child: FakeElement) {
      child.parentElement = el
      el.children.push(child)
      return child
    },
    contains(target: FakeElement) {
      if (target === el) return true
      return el.children.some((c) => c.contains(target))
    },
    closest(_selector: string) {
      let cur: FakeElement | null = el
      while (cur) {
        if (cur.excludedAncestor) return cur
        cur = cur.parentElement
      }
      return null
    },
    querySelectorAll(selector: string) {
      const results: FakeElement[] = []
      const visit = (node: FakeElement) => {
        for (const child of node.children) {
          if (selector === '[role="tab"]' && child.getAttribute('role') === 'tab') {
            results.push(child)
          }
          visit(child)
        }
      }
      visit(el)
      return results
    },
    click() {
      el.clickCount += 1
    },
  }
  return el
}

function createFakeTablist(
  tabAttrs: Record<string, string>[],
  options: {
    wrapEach?: boolean
    sharedWrapper?: boolean
    excludedAncestor?: boolean
  } = {},
) {
  const tablist = createFakeElement(
    'div',
    { role: 'tablist' },
    { excludedAncestor: options.excludedAncestor },
  )
  const container = options.sharedWrapper
    ? tablist.appendChild(createFakeElement('div', { class: 'flex' }))
    : tablist
  const wrappers: FakeElement[] = []
  const tabs: FakeElement[] = []

  for (const attrs of tabAttrs) {
    const tab = createFakeElement('button', { role: 'tab', ...attrs })
    if (options.wrapEach) {
      const wrapper = createFakeElement('div', { role: 'presentation' })
      wrapper.appendChild(tab)
      container.appendChild(wrapper)
      wrappers.push(wrapper)
    } else {
      container.appendChild(tab)
      wrappers.push(tab)
    }
    tabs.push(tab)
  }

  return { tablist, container, wrappers, tabs }
}

function createFakeDom(
  initialPathname: string,
  initialTablists: FakeElement[] = [],
) {
  const styles: FakeStyle[] = []
  const tablists: FakeElement[] = [...initialTablists]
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

  const collectWithAttr = (root: FakeElement, attr: string, out: FakeElement[]) => {
    if (root.hasAttribute(attr)) out.push(root)
    for (const child of root.children) {
      collectWithAttr(child, attr, out)
    }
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
      if (sel === '[role="tablist"]') {
        return tablists
      }
      if (sel === `[${FOR_YOU_ATTR}]`) {
        const out: FakeElement[] = []
        for (const tl of tablists) {
          collectWithAttr(tl, FOR_YOU_ATTR, out)
        }
        return out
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

  return { doc, win, loc, styles, tablists, listeners }
}

describe('isHomePathname', () => {
  it('matches home timeline paths only', () => {
    expect(isHomePathname('/')).toBe(true)
    expect(isHomePathname('/home')).toBe(true)
    expect(isHomePathname('/home/')).toBe(true)
    expect(isHomePathname('/explore')).toBe(false)
    expect(isHomePathname('/search')).toBe(false)
    expect(isHomePathname('/notifications')).toBe(false)
    expect(isHomePathname('/username')).toBe(false)
    expect(isHomePathname('/home/foo')).toBe(false)
  })
})

describe('isTabSelected', () => {
  it('detects selected state across ARIA and data-state attributes', () => {
    const ariaSelected = createFakeElement('a', { 'aria-selected': 'true' })
    const dataActive = createFakeElement('button', { 'data-state': 'active' })
    const ariaCurrent = createFakeElement('a', { 'aria-current': 'page' })
    const inactive = createFakeElement('a', {
      'aria-selected': 'false',
      'data-state': 'inactive',
    })

    expect(isTabSelected(ariaSelected as unknown as Element)).toBe(true)
    expect(isTabSelected(dataActive as unknown as Element)).toBe(true)
    expect(isTabSelected(ariaCurrent as unknown as Element)).toBe(true)
    expect(isTabSelected(inactive as unknown as Element)).toBe(false)
  })
})

describe('getTabContainer', () => {
  it('resolves Classic X per-tab wrapper', () => {
    const { tablist, wrappers, tabs } = createFakeTablist(
      [{ 'aria-selected': 'true' }, { 'aria-selected': 'false' }],
      { wrapEach: true },
    )
    expect(
      getTabContainer(
        tabs[0]! as unknown as Element,
        tabs[1]! as unknown as Element,
        tablist as unknown as Element,
      ),
    ).toBe(wrappers[0])
  })

  it('resolves New X direct tabs under tablist', () => {
    const { tablist, tabs } = createFakeTablist([
      { 'data-state': 'active' },
      { 'data-state': 'inactive' },
    ])
    expect(
      getTabContainer(
        tabs[0]! as unknown as Element,
        tabs[1]! as unknown as Element,
        tablist as unknown as Element,
      ),
    ).toBe(tabs[0])
  })

  it('stops before shared inner flex wrapper when tabs are direct children', () => {
    const { tablist, tabs } = createFakeTablist(
      [{ 'data-state': 'active' }, { 'data-state': 'inactive' }],
      { sharedWrapper: true },
    )
    expect(
      getTabContainer(
        tabs[0]! as unknown as Element,
        tabs[1]! as unknown as Element,
        tablist as unknown as Element,
      ),
    ).toBe(tabs[0])
  })

  it('resolves per-tab wrapper inside shared inner flex wrapper', () => {
    const { tablist, wrappers, tabs } = createFakeTablist(
      [{ 'aria-selected': 'true' }, { 'aria-selected': 'false' }],
      { sharedWrapper: true, wrapEach: true },
    )
    expect(
      getTabContainer(
        tabs[0]! as unknown as Element,
        tabs[1]! as unknown as Element,
        tablist as unknown as Element,
      ),
    ).toBe(wrappers[0])
  })
})

describe('hideForYou plugin lifecycle', () => {
  const originalDocument = globalThis.document
  const originalWindow = globalThis.window
  const originalLocation = globalThis.location

  afterEach(() => {
    vi.useRealTimers()
    globalThis.document = originalDocument
    globalThis.window = originalWindow
    globalThis.location = originalLocation
  })

  it('hides For You and clicks Following when For You is selected on /home', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-29T12:00:00Z'))

    const home = createFakeTablist(
      [{ 'aria-selected': 'true' }, { 'aria-selected': 'false' }],
      { wrapEach: true },
    )
    const env = createFakeDom('/home', [home.tablist])
    globalThis.document = env.doc as unknown as Document
    globalThis.window = env.win as unknown as Window & typeof globalThis
    globalThis.location = env.loc as unknown as Location

    const plugin = hideForYou()
    const cleanup = plugin.init() as () => void

    expect(env.styles.length).toBe(1)
    expect(env.styles[0]?.dataset.cleanTwitter).toBe('hideForYou')
    expect(env.styles[0]?.textContent).toContain(`[${FOR_YOU_ATTR}="1"]`)
    expect(home.wrappers[0]?.getAttribute(FOR_YOU_ATTR)).toBe('1')
    expect(home.wrappers[1]?.hasAttribute(FOR_YOU_ATTR)).toBe(false)
    expect(home.tabs[1]?.clickCount).toBe(1)

    cleanup()
    expect(env.styles.length).toBe(0)
    expect(home.wrappers[0]?.hasAttribute(FOR_YOU_ATTR)).toBe(false)
    expect(env.listeners.get('popstate')?.size ?? 0).toBe(0)
  })

  it('keeps For You hidden without clicking Following when a pinned List tab is active', () => {
    const home = createFakeTablist([
      { 'aria-selected': 'false' },
      { 'aria-selected': 'false' },
      { 'aria-selected': 'true' },
    ])
    const env = createFakeDom('/home', [home.tablist])
    globalThis.document = env.doc as unknown as Document
    globalThis.window = env.win as unknown as Window & typeof globalThis
    globalThis.location = env.loc as unknown as Location

    const plugin = hideForYou()
    const cleanup = plugin.init() as () => void

    expect(home.tabs[0]?.getAttribute(FOR_YOU_ATTR)).toBe('1')
    expect(home.tabs[1]?.clickCount).toBe(0)
    expect(home.tabs[2]?.clickCount).toBe(0)

    cleanup()
  })

  it('throttles clicks, caps retries, resets after unselecting, and clears pending retry timer on cleanup', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-29T12:00:00Z'))

    const home = createFakeTablist([
      { 'aria-selected': 'true' },
      { 'aria-selected': 'false' },
    ])
    const env = createFakeDom('/home', [home.tablist])
    globalThis.document = env.doc as unknown as Document
    globalThis.window = env.win as unknown as Window & typeof globalThis
    globalThis.location = env.loc as unknown as Location

    const plugin = hideForYou()
    const cleanup = plugin.init() as () => void

    // Immediate observer call inside cooldown does not double-click
    expect(home.tabs[1]?.clickCount).toBe(1)
    plugin.observer?.()
    expect(home.tabs[1]?.clickCount).toBe(1)

    // Retry timer fires repeatedly up to max 5 attempts total
    for (let i = 0; i < 6; i++) {
      vi.advanceTimersByTime(300)
    }
    expect(home.tabs[1]?.clickCount).toBe(5)

    // Switching away resets click state so a later return can switch again
    home.tabs[0]!.setAttribute('aria-selected', 'false')
    home.tabs[1]!.setAttribute('aria-selected', 'true')
    plugin.observer?.()

    home.tabs[0]!.setAttribute('aria-selected', 'true')
    home.tabs[1]!.setAttribute('aria-selected', 'false')
    plugin.observer?.()
    expect(home.tabs[1]?.clickCount).toBe(6)

    // Cleanup cancels pending retry timer
    cleanup()
    vi.advanceTimersByTime(1000)
    expect(home.tabs[1]?.clickCount).toBe(6)
  })

  it('ignores tablists inside excluded containers', () => {
    const sidebarTabs = createFakeTablist(
      [{ 'aria-selected': 'true' }, { 'aria-selected': 'false' }],
      { excludedAncestor: true },
    )
    const env = createFakeDom('/home', [sidebarTabs.tablist])
    globalThis.document = env.doc as unknown as Document
    globalThis.window = env.win as unknown as Window & typeof globalThis
    globalThis.location = env.loc as unknown as Location

    const plugin = hideForYou()
    const cleanup = plugin.init() as () => void

    expect(sidebarTabs.tabs[0]?.hasAttribute(FOR_YOU_ATTR)).toBe(false)
    expect(sidebarTabs.tabs[1]?.clickCount).toBe(0)

    cleanup()
  })

  it('never tags outgoing non-home tablists and keeps outgoing home tablist hidden during SPA transitions', () => {
    const explore = createFakeTablist([
      { 'aria-selected': 'true' },
      { 'aria-selected': 'false' },
    ])
    const env = createFakeDom('/explore', [explore.tablist])
    globalThis.document = env.doc as unknown as Document
    globalThis.window = env.win as unknown as Window & typeof globalThis
    globalThis.location = env.loc as unknown as Location

    const plugin = hideForYou()
    const cleanup = plugin.init() as () => void

    expect(explore.tabs[0]?.hasAttribute(FOR_YOU_ATTR)).toBe(false)
    expect(explore.tabs[1]?.clickCount).toBe(0)

    // Path changes to /home before React unmounts Explore tablist
    env.loc.pathname = '/home'
    plugin.observer?.()
    expect(explore.tabs[0]?.hasAttribute(FOR_YOU_ATTR)).toBe(false)
    expect(explore.tabs[1]?.clickCount).toBe(0)

    // React mounts Home tablist
    const home = createFakeTablist([
      { 'aria-selected': 'false' },
      { 'aria-selected': 'true' },
    ])
    env.tablists.splice(0, env.tablists.length, home.tablist)
    plugin.observer?.()
    expect(home.tabs[0]?.getAttribute(FOR_YOU_ATTR)).toBe('1')

    // Back navigation to /username before React unmounts Home tablist
    env.loc.pathname = '/username'
    env.win.dispatch('popstate')
    plugin.observer?.()
    expect(home.tabs[0]?.getAttribute(FOR_YOU_ATTR)).toBe('1')
    expect(env.styles.length).toBe(1)

    // React mounts Profile tablist; must not be tagged
    const profile = createFakeTablist([
      { 'aria-selected': 'true' },
      { 'aria-selected': 'false' },
    ])
    env.tablists.splice(0, env.tablists.length, profile.tablist)
    plugin.observer?.()
    expect(profile.tabs[0]?.hasAttribute(FOR_YOU_ATTR)).toBe(false)

    cleanup()
  })
})
