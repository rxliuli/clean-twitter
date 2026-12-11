import { afterEach, describe, expect, it } from 'vitest'
import {
  BIRD_FAVICON_URL,
  BIRD_PIP_FAVICON_URL,
  getBirdFaviconHref,
  isBirdFaviconHref,
  isFaviconLink,
  replaceFavicons,
  replaceSvgLogos,
  restoreFavicons,
  restoreLogo,
  restoreSvgLogos,
} from './restoreLogo'

interface FakeStyle {
  tagName: string
  dataset: Record<string, string | undefined>
  textContent: string | null
  remove(): void
}

interface FakeNode {
  tagName: string
  attrs: Map<string, string>
  dataset: Record<string, string | undefined>
  style: Record<string, string>
  children: FakeNode[]
  parentNode: FakeNode | null
  readonly nextSibling: FakeNode | null
  getAttribute(name: string): string | null
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
  appendChild(child: FakeNode): FakeNode
  insertBefore(child: FakeNode, ref: FakeNode | null): FakeNode
  remove(): void
}

function createFakeNode(
  tagName: string,
  attrs: Record<string, string> = {},
): FakeNode {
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
  const node: FakeNode = {
    tagName: tagName.toUpperCase(),
    attrs: map,
    dataset,
    style: { display: '' },
    children: [],
    parentNode: null,
    get nextSibling() {
      if (!this.parentNode) return null
      const idx = this.parentNode.children.indexOf(this)
      return idx >= 0 ? (this.parentNode.children[idx + 1] ?? null) : null
    },
    getAttribute(name: string) {
      return map.get(name) ?? null
    },
    setAttribute(name: string, value: string) {
      map.set(name, value)
    },
    removeAttribute(name: string) {
      map.delete(name)
    },
    appendChild(child: FakeNode) {
      child.parentNode = this
      this.children.push(child)
      return child
    },
    insertBefore(child: FakeNode, ref: FakeNode | null) {
      child.parentNode = this
      const idx = ref ? this.children.indexOf(ref) : -1
      if (idx >= 0) {
        this.children.splice(idx, 0, child)
      } else {
        this.children.push(child)
      }
      return child
    },
    remove() {
      if (!this.parentNode) return
      const idx = this.parentNode.children.indexOf(this)
      if (idx >= 0) this.parentNode.children.splice(idx, 1)
      this.parentNode = null
    },
  }
  return node
}

interface FakeLink {
  tagName: string
  dataset: Record<string, string | undefined>
  getAttribute(name: string): string | null
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
}

function createFakeLink(attrs: Record<string, string>, tagName = 'LINK'): FakeLink {
  return createFakeNode(tagName, attrs)
}

function createFakeDocument(
  links: FakeLink[],
  compositeContainer?: FakeNode,
) {
  const styles: FakeStyle[] = []

  const makeStyle = (): FakeStyle => {
    const dataset: Record<string, string | undefined> = {}
    const style: FakeStyle = {
      tagName: 'STYLE',
      dataset,
      textContent: null,
      remove() {
        const idx = styles.indexOf(this)
        if (idx >= 0) styles.splice(idx, 1)
      },
    }
    return style
  }

  const head = {
    appendChild(el: FakeStyle) {
      styles.push(el)
      return el
    },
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

  const allSvgs = () =>
    compositeContainer
      ? compositeContainer.children.filter((c) => c.tagName === 'SVG')
      : []

  return {
    head,
    styles,
    createElement(tag: string) {
      if (tag.toLowerCase() === 'style') {
        return makeStyle()
      }
      return createFakeNode(tag)
    },
    createElementNS(_ns: string, tag: string) {
      return createFakeNode(tag)
    },
    querySelector() {
      return null
    },
    querySelectorAll(sel: string) {
      const m = sel.match(/^style\[data-clean-twitter="([^"]*)"\]$/)
      if (m) {
        return styles.filter((s) => s.dataset.cleanTwitter === m[1])
      }
      if (sel === 'style[data-clean-twitter]') {
        return styles.filter((s) => s.dataset.cleanTwitter !== undefined)
      }
      if (sel.includes('a[href="/home"][aria-label="X"]')) {
        return allSvgs().filter((s) => s.getAttribute('data-clean-twitter') === null)
      }
      if (sel === 'svg[data-clean-twitter="restore-logo-bird"]') {
        return allSvgs().filter(
          (s) => s.getAttribute('data-clean-twitter') === 'restore-logo-bird',
        )
      }
      if (sel === 'svg[data-clean-twitter="restore-logo-hidden"]') {
        return allSvgs().filter(
          (s) => s.getAttribute('data-clean-twitter') === 'restore-logo-hidden',
        )
      }
      return []
    },
  } as unknown as Document & { styles: FakeStyle[] }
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
    const docWithHead = createFakeDocument(links)
    const appendedToHtml: unknown[] = []
    const fakeDocumentElement = {
      appendChild(el: unknown) {
        appendedToHtml.push(el)
        return el
      },
    } as unknown as HTMLElement
    const fakeHead = docWithHead.head
    const fakeDoc: Record<string, unknown> = {
      head: null,
      documentElement: fakeDocumentElement,
      createElement: docWithHead.createElement.bind(docWithHead),
      createElementNS: docWithHead.createElementNS.bind(docWithHead),
      querySelector() {
        return null
      },
      querySelectorAll: docWithHead.querySelectorAll.bind(docWithHead),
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

    expect(appendedToHtml.length).toBe(1)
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

  it('replaces New X animated top-left X SVG with a sibling bird SVG without mutating original children and restores cleanly', () => {
    const anchor = createFakeNode('a', { href: '/home', 'aria-label': 'X' })
    const origSvg = createFakeNode('svg', {
      'aria-hidden': 'true',
      class: 'size-[30px]',
      viewBox: '0 0 240 240',
    })
    const defs = createFakeNode('defs')
    origSvg.appendChild(defs)
    anchor.appendChild(origSvg)

    const doc = createFakeDocument([], anchor)
    globalThis.document = doc

    replaceSvgLogos(doc)

    // Original SVG is hidden in place with its React-managed children untouched
    expect(origSvg.style.display).toBe('none')
    expect(origSvg.getAttribute('data-clean-twitter')).toBe('restore-logo-hidden')
    expect(origSvg.children).toEqual([defs])

    // Sibling bird SVG is inserted right after original SVG with matching sizing class
    expect(anchor.children.length).toBe(2)
    const birdSvg = anchor.children[1]!
    expect(birdSvg.tagName).toBe('SVG')
    expect(birdSvg.getAttribute('class')).toBe('size-[30px]')
    expect(birdSvg.getAttribute('viewBox')).toBe('0 0 248 204')
    expect(birdSvg.getAttribute('data-clean-twitter')).toBe('restore-logo-bird')
    expect(birdSvg.children.length).toBe(1)
    expect(birdSvg.children[0]!.getAttribute('fill')).toBe('#1d9bf0')

    // Repeated observer runs are idempotent
    replaceSvgLogos(doc)
    expect(anchor.children.length).toBe(2)

    // Restoring removes the sibling bird SVG and restores the original SVG display
    restoreSvgLogos(doc)
    expect(anchor.children).toEqual([origSvg])
    expect(origSvg.style.display).toBe('')
    expect(origSvg.getAttribute('data-clean-twitter')).toBeNull()
    expect(origSvg.dataset.ctOrigDisplay).toBeUndefined()
  })
})
