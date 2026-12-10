import { afterEach, describe, expect, it } from 'vitest'
import {
  BIRD_FAVICON_URL,
  BIRD_PIP_FAVICON_URL,
  getBirdFaviconHref,
  isBirdFaviconHref,
  isFaviconLink,
  replaceFavicons,
  restoreFavicons,
  restoreLogo,
} from './restoreLogo'

interface FakeLink {
  tagName: string
  dataset: Record<string, string | undefined>
  getAttribute(name: string): string | null
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
}

function createFakeLink(attrs: Record<string, string>, tagName = 'LINK'): FakeLink {
  const map = new Map<string, string>(Object.entries(attrs))
  const dataset: Record<string, string | undefined> = new Proxy(
    {},
    {
      get(_target, prop: string) {
        const attrName =
          'data-' + prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)
        return map.get(attrName)
      },
      set(_target, prop: string, value: string) {
        const attrName =
          'data-' + prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)
        map.set(attrName, value)
        return true
      },
      deleteProperty(_target, prop: string) {
        const attrName =
          'data-' + prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)
        map.delete(attrName)
        return true
      },
    },
  )
  return {
    tagName,
    dataset,
    getAttribute(name: string) {
      return map.get(name) ?? null
    },
    setAttribute(name: string, value: string) {
      map.set(name, value)
    },
    removeAttribute(name: string) {
      map.delete(name)
    },
  }
}

function createFakeDocument(links: FakeLink[]) {
  const head = {
    querySelectorAll(sel: string) {
      if (sel === 'link[rel]') {
        return links.filter(
          (el) => el.tagName === 'LINK' && el.getAttribute('rel') !== null,
        )
      }
      if (sel === 'link[data-ct-orig-href]') {
        return links.filter(
          (el) =>
            el.tagName === 'LINK' &&
            el.getAttribute('data-ct-orig-href') !== null,
        )
      }
      return []
    },
  }
  return {
    head,
    querySelector() {
      return null
    },
    querySelectorAll() {
      return []
    },
  } as unknown as Document
}

describe('restoreLogo favicon helpers', () => {
  it('matches icon and shortcut icon links only', () => {
    expect(isFaviconLink(createFakeLink({ rel: 'icon' }) as unknown as Element)).toBe(true)
    expect(
      isFaviconLink(createFakeLink({ rel: 'shortcut icon' }) as unknown as Element),
    ).toBe(true)
    expect(
      isFaviconLink(createFakeLink({ rel: '  SHORTCUT   ICON ' }) as unknown as Element),
    ).toBe(true)
    expect(
      isFaviconLink(createFakeLink({ rel: 'apple-touch-icon' }) as unknown as Element),
    ).toBe(false)
    expect(
      isFaviconLink(createFakeLink({ rel: 'mask-icon' }) as unknown as Element),
    ).toBe(false)
    expect(
      isFaviconLink(createFakeLink({ rel: 'manifest' }) as unknown as Element),
    ).toBe(false)
    expect(isFaviconLink(createFakeLink({}) as unknown as Element)).toBe(false)
    expect(
      isFaviconLink(createFakeLink({ rel: 'icon' }, 'A') as unknown as Element),
    ).toBe(false)
  })

  it('maps standard and unread pip favicons to classic bird equivalents', () => {
    expect(getBirdFaviconHref('https://abs.twimg.com/favicons/twitter.3.ico')).toBe(
      BIRD_FAVICON_URL,
    )
    expect(getBirdFaviconHref('//abs.twimg.com/favicons/twitter.3.ico')).toBe(
      BIRD_FAVICON_URL,
    )
    expect(
      getBirdFaviconHref('https://abs.twimg.com/favicons/twitter-pip.3.ico'),
    ).toBe(BIRD_PIP_FAVICON_URL)
    expect(
      getBirdFaviconHref('https://abs.twimg.com/favicons/twitter-pip.2.ico'),
    ).toBe(BIRD_PIP_FAVICON_URL)
    expect(isBirdFaviconHref(BIRD_FAVICON_URL)).toBe(true)
    expect(isBirdFaviconHref(BIRD_PIP_FAVICON_URL)).toBe(true)
    expect(
      isBirdFaviconHref('https://abs.twimg.com/favicons/twitter.3.ico'),
    ).toBe(false)
  })

  it('replaces both new rel="icon" and legacy rel="shortcut icon" without touching apple-touch-icon', () => {
    const newIcon = createFakeLink({
      rel: 'icon',
      href: 'https://abs.twimg.com/favicons/twitter.3.ico',
    })
    const legacyIcon = createFakeLink({
      rel: 'shortcut icon',
      href: '//abs.twimg.com/favicons/twitter.3.ico',
    })
    const appleIcon = createFakeLink({
      rel: 'apple-touch-icon',
      href: 'https://abs.twimg.com/responsive-web/client-web/icon-ios.77d25eba.png',
    })
    const doc = createFakeDocument([newIcon, legacyIcon, appleIcon])

    replaceFavicons(doc)
    expect(newIcon.getAttribute('href')).toBe(BIRD_FAVICON_URL)
    expect(newIcon.dataset.ctOrigHref).toBe(
      'https://abs.twimg.com/favicons/twitter.3.ico',
    )
    expect(legacyIcon.getAttribute('href')).toBe(BIRD_FAVICON_URL)
    expect(legacyIcon.dataset.ctOrigHref).toBe(
      '//abs.twimg.com/favicons/twitter.3.ico',
    )
    expect(appleIcon.getAttribute('href')).toBe(
      'https://abs.twimg.com/responsive-web/client-web/icon-ios.77d25eba.png',
    )

    // Repeated calls must not overwrite ctOrigHref with BIRD_FAVICON_URL
    replaceFavicons(doc)
    expect(newIcon.dataset.ctOrigHref).toBe(
      'https://abs.twimg.com/favicons/twitter.3.ico',
    )

    restoreFavicons(doc)
    expect(newIcon.getAttribute('href')).toBe(
      'https://abs.twimg.com/favicons/twitter.3.ico',
    )
    expect(newIcon.dataset.ctOrigHref).toBeUndefined()
    expect(legacyIcon.getAttribute('href')).toBe(
      '//abs.twimg.com/favicons/twitter.3.ico',
    )
    expect(legacyIcon.dataset.ctOrigHref).toBeUndefined()
  })

  it('tracks unread pip transitions and restores the latest original href', () => {
    const icon = createFakeLink({
      rel: 'icon',
      href: 'https://abs.twimg.com/favicons/twitter.3.ico',
    })
    const doc = createFakeDocument([icon])

    replaceFavicons(doc)
    expect(icon.getAttribute('href')).toBe(BIRD_FAVICON_URL)

    // X switches favicon to unread notification pip
    icon.setAttribute('href', 'https://abs.twimg.com/favicons/twitter-pip.3.ico')
    replaceFavicons(doc)
    expect(icon.getAttribute('href')).toBe(BIRD_PIP_FAVICON_URL)
    expect(icon.dataset.ctOrigHref).toBe(
      'https://abs.twimg.com/favicons/twitter-pip.3.ico',
    )

    // Restoring returns X's latest unread icon
    restoreFavicons(doc)
    expect(icon.getAttribute('href')).toBe(
      'https://abs.twimg.com/favicons/twitter-pip.3.ico',
    )
    expect(icon.dataset.ctOrigHref).toBeUndefined()
  })
})

describe('restoreLogo plugin lifecycle', () => {
  const originalDocument = globalThis.document
  const originalMutationObserver = globalThis.MutationObserver

  afterEach(() => {
    globalThis.document = originalDocument
    globalThis.MutationObserver = originalMutationObserver
  })

  it('replaces favicon even without SVG logos, observes <head>, and cleans up cleanly', () => {
    const icon = createFakeLink({
      rel: 'icon',
      href: 'https://abs.twimg.com/favicons/twitter.3.ico',
    })
    const links = [icon]
    globalThis.document = createFakeDocument(links)

    let observerCallback: MutationCallback | null = null
    let observedTarget: Node | null = null
    let disconnected = false

    class FakeMutationObserver {
      constructor(cb: MutationCallback) {
        observerCallback = cb
      }
      observe(target: Node) {
        observedTarget = target
      }
      disconnect() {
        disconnected = true
      }
      takeRecords() {
        return []
      }
    }
    globalThis.MutationObserver =
      FakeMutationObserver as unknown as typeof MutationObserver

    const plugin = restoreLogo()
    const cleanup = plugin.init() as () => void

    expect(icon.getAttribute('href')).toBe(BIRD_FAVICON_URL)
    expect(observedTarget).toBe(globalThis.document.head)
    expect(plugin.observer?.()).toBeUndefined()

    // Simulate X updating favicon href for unread badge via <head> mutation
    icon.setAttribute('href', 'https://abs.twimg.com/favicons/twitter-pip.3.ico')
    observerCallback!(
      [
        {
          type: 'attributes',
          target: icon as unknown as Node,
          addedNodes: [] as unknown as NodeList,
        } as unknown as MutationRecord,
      ],
      {} as MutationObserver,
    )
    expect(icon.getAttribute('href')).toBe(BIRD_PIP_FAVICON_URL)

    // Simulate X replacing <link rel="icon"> with a newly inserted node
    const replacementIcon = createFakeLink({
      rel: 'icon',
      href: 'https://abs.twimg.com/favicons/twitter.3.ico',
    })
    links.splice(0, links.length, replacementIcon)
    observerCallback!(
      [
        {
          type: 'childList',
          target: globalThis.document.head,
          addedNodes: [replacementIcon] as unknown as NodeList,
        } as unknown as MutationRecord,
      ],
      {} as MutationObserver,
    )
    expect(replacementIcon.getAttribute('href')).toBe(BIRD_FAVICON_URL)

    // Cleanup disconnects <head> observer and restores original favicon
    cleanup()
    expect(disconnected).toBe(true)
    expect(replacementIcon.getAttribute('href')).toBe(
      'https://abs.twimg.com/favicons/twitter.3.ico',
    )
    expect(replacementIcon.dataset.ctOrigHref).toBeUndefined()
  })

  it('waits for <head> when initialized at document_start before <head> exists', () => {
    const icon = createFakeLink({
      rel: 'icon',
      href: 'https://abs.twimg.com/favicons/twitter.3.ico',
    })
    const links = [icon]
    const fakeDocumentElement = {} as unknown as HTMLElement
    const fakeHead = createFakeDocument(links).head
    const fakeDoc: Record<string, unknown> = {
      head: null,
      documentElement: fakeDocumentElement,
      querySelector() {
        return null
      },
      querySelectorAll() {
        return []
      },
    }
    globalThis.document = fakeDoc as unknown as Document

    const observers: {
      cb: MutationCallback
      target: Node | null
      disconnected: boolean
    }[] = []

    class FakeMutationObserver {
      private record: {
        cb: MutationCallback
        target: Node | null
        disconnected: boolean
      }
      constructor(cb: MutationCallback) {
        this.record = { cb, target: null, disconnected: false }
        observers.push(this.record)
      }
      observe(target: Node) {
        this.record.target = target
      }
      disconnect() {
        this.record.disconnected = true
      }
      takeRecords() {
        return []
      }
    }
    globalThis.MutationObserver =
      FakeMutationObserver as unknown as typeof MutationObserver

    const plugin = restoreLogo()
    const cleanup = plugin.init() as () => void

    expect(observers.length).toBe(1)
    expect(observers[0]?.target).toBe(fakeDocumentElement)

    // Simulate HTML parser inserting <head>
    fakeDoc.head = fakeHead
    observers[0]!.cb([], {} as MutationObserver)

    expect(observers[0]?.disconnected).toBe(true)
    expect(observers.length).toBe(2)
    expect(observers[1]?.target).toBe(fakeHead)
    expect(icon.getAttribute('href')).toBe(BIRD_FAVICON_URL)

    cleanup()
    expect(observers[1]?.disconnected).toBe(true)
    expect(icon.getAttribute('href')).toBe(
      'https://abs.twimg.com/favicons/twitter.3.ico',
    )
  })
})
