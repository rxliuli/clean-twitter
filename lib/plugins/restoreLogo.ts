import { cleanCSS, insertCSS } from '../css'
import type { BasePlugin } from './plugin'

const CSS_TAG = 'restoreLogo'
const SVG_NS = 'http://www.w3.org/2000/svg'

const BIRD_PATH =
  'M221.95 51.29c.15 2.17.15 4.34.15 6.53 0 66.73-50.8 143.69-143.69 143.69v-.04c-27.44.04-54.31-7.82-77.41-22.64 3.99.48 8 .72 12.02.73 22.74.02 44.83-7.61 62.72-21.66-21.61-.41-40.56-14.5-47.18-35.07 7.57 1.46 15.37 1.16 22.8-.87-23.56-4.76-40.51-25.46-40.51-49.5v-.64c7.02 3.91 14.88 6.08 22.92 6.32C11.58 63.31 4.74 33.79 18.14 10.71c25.64 31.55 63.47 50.73 104.08 52.76-4.07-17.54 1.49-35.92 14.61-48.25 20.34-19.12 52.33-18.14 71.45 2.19 11.31-2.23 22.15-6.38 32.07-12.26-3.77 11.69-11.66 21.62-22.2 27.93 10.01-1.18 19.79-3.86 29-7.95-6.78 10.16-15.32 19.01-25.2 26.16z'

const CLASSIC_X_PATH =
  'M21.742 21.75l-7.563-11.179 7.056-8.321h-2.456l-5.691 6.714-4.54-6.714H2.359l7.29 10.776L2.25 21.75h2.456l6.035-7.118 4.818 7.118h6.191-.008zM7.739 3.818L18.81 20.182h-2.447L5.29 3.818h2.447z'

export const BIRD_FAVICON_URL = 'https://abs.twimg.com/favicons/twitter.ico'
export const BIRD_PIP_FAVICON_URL =
  'https://abs.twimg.com/favicons/twitter-pip.ico'

const BIRD_FAVICON_URLS = new Set([
  BIRD_FAVICON_URL,
  BIRD_PIP_FAVICON_URL,
  '//abs.twimg.com/favicons/twitter.ico',
  '//abs.twimg.com/favicons/twitter-pip.ico',
])

const selector = [
  `svg:has(path[d="${CLASSIC_X_PATH}"]):not([data-clean-twitter="restore-logo"])`,
  'svg[data-icon="icon-logo-x"]:not([data-clean-twitter="restore-logo"])',
].join(', ')

// New X renders the desktop top-left brand icon as an animated multi-element SVG
// (`viewBox="0 0 240 240"` with `<clipPath>` + `<rect>`) inside `<a aria-label="X" href="/home">`
// without `data-icon="icon-logo-x"` or `role="heading"`. Hide the original SVG and insert a
// sibling bird SVG instead of mutating `innerHTML` so React reconciliation stays intact.
const compositeLogoSelector = [
  'a[href="/home"][aria-label="X"] > svg:not([data-clean-twitter])',
  'svg[viewBox="0 0 240 240"]:has(clipPath[id$="-slash"]):not([data-clean-twitter])',
  '[role="heading"] > [href="/home"] svg:not([data-clean-twitter])',
].join(', ')

export function isFaviconLink(el: Element): el is HTMLLinkElement {
  if (el.tagName.toUpperCase() !== 'LINK') {
    return false
  }
  const rel = el.getAttribute('rel')
  if (!rel) {
    return false
  }
  return rel.trim().toLowerCase().split(/\s+/).includes('icon')
}

export function isBirdFaviconHref(href: string): boolean {
  return BIRD_FAVICON_URLS.has(href)
}

export function getBirdFaviconHref(currentHref: string): string {
  return currentHref.includes('twitter-pip')
    ? BIRD_PIP_FAVICON_URL
    : BIRD_FAVICON_URL
}

function getFaviconLinks(doc: Document = document): HTMLLinkElement[] {
  if (!doc.head) {
    return []
  }
  return [...doc.head.querySelectorAll('link[rel]')].filter(isFaviconLink)
}

export function replaceFavicons(doc: Document = document) {
  const links = getFaviconLinks(doc)
  links.forEach((link) => {
    const currentHref = link.getAttribute('href') ?? ''
    if (!currentHref || isBirdFaviconHref(currentHref)) {
      return
    }
    link.dataset.ctOrigHref = currentHref
    link.setAttribute('href', getBirdFaviconHref(currentHref))
  })
}

export function restoreFavicons(doc: Document = document) {
  if (!doc.head) {
    return
  }
  const links = [
    ...doc.head.querySelectorAll<HTMLLinkElement>('link[data-ct-orig-href]'),
  ]
  links.forEach((link) => {
    const origHref = link.dataset.ctOrigHref
    if (origHref !== undefined) {
      link.setAttribute('href', origHref)
      delete link.dataset.ctOrigHref
    }
  })
}

function isLinkNode(node: unknown): boolean {
  return (
    !!node &&
    typeof node === 'object' &&
    'tagName' in node &&
    typeof (node as { tagName?: unknown }).tagName === 'string' &&
    (node as { tagName: string }).tagName.toUpperCase() === 'LINK'
  )
}

function observeFaviconChanges(doc: Document = document): () => void {
  if (typeof MutationObserver === 'undefined') {
    return () => {}
  }

  let activeObserver: MutationObserver | null = null
  let disposed = false

  const attachHeadObserver = (head: HTMLHeadElement) => {
    if (disposed) {
      return
    }
    activeObserver?.disconnect()
    replaceFavicons(doc)
    const headObserver = new MutationObserver((mutations) => {
      const hasLinkMutation = mutations.some((mutation) => {
        if (mutation.type === 'attributes') {
          return isLinkNode(mutation.target)
        }
        return [...mutation.addedNodes].some(isLinkNode)
      })
      if (hasLinkMutation) {
        replaceFavicons(doc)
      }
    })
    headObserver.observe(head, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['href', 'rel'],
    })
    activeObserver = headObserver
  }

  if (doc.head) {
    attachHeadObserver(doc.head)
  } else if (doc.documentElement) {
    const waitForHead = new MutationObserver(() => {
      if (doc.head) {
        attachHeadObserver(doc.head)
      }
    })
    waitForHead.observe(doc.documentElement, {
      childList: true,
    })
    activeObserver = waitForHead
  }

  return () => {
    disposed = true
    activeObserver?.disconnect()
    activeObserver = null
  }
}

export function replaceSvgLogos(doc: Document = document) {
  const logos = [...doc.querySelectorAll(selector)] as SVGElement[]
  logos.forEach((it) => {
    const path = it.querySelector('path')
    it.dataset.ctOrigViewBox = it.getAttribute('viewBox') ?? '0 0 24 24'
    if (path) {
      it.dataset.ctOrigD = path.getAttribute('d') ?? CLASSIC_X_PATH
      it.dataset.ctOrigFill = path.getAttribute('fill') ?? ''
      path.setAttribute('d', BIRD_PATH)
      path.setAttribute('fill', '#1d9bf0')
    }
    it.setAttribute('data-clean-twitter', 'restore-logo')
    it.setAttribute('viewBox', '0 0 248 204')
  })

  const compositeLogos = [
    ...doc.querySelectorAll(compositeLogoSelector),
  ] as SVGElement[]
  compositeLogos.forEach((orig) => {
    const bird = doc.createElementNS(SVG_NS, 'svg')
    const origClass = orig.getAttribute('class')
    if (origClass) {
      bird.setAttribute('class', origClass)
    }
    const origWidth = orig.getAttribute('width')
    if (origWidth) {
      bird.setAttribute('width', origWidth)
    }
    const origHeight = orig.getAttribute('height')
    if (origHeight) {
      bird.setAttribute('height', origHeight)
    }
    bird.setAttribute('aria-hidden', 'true')
    bird.setAttribute('viewBox', '0 0 248 204')
    bird.setAttribute('data-clean-twitter', 'restore-logo-bird')

    const path = doc.createElementNS(SVG_NS, 'path')
    path.setAttribute('d', BIRD_PATH)
    path.setAttribute('fill', '#1d9bf0')
    bird.appendChild(path)

    orig.dataset.ctOrigDisplay = orig.style.display
    orig.style.display = 'none'
    orig.setAttribute('data-clean-twitter', 'restore-logo-hidden')
    orig.parentNode?.insertBefore(bird, orig.nextSibling)
  })
}

export function restoreSvgLogos(doc: Document = document) {
  const logos = [
    ...doc.querySelectorAll('svg[data-clean-twitter="restore-logo"]'),
  ] as SVGElement[]
  logos.forEach((it) => {
    const path = it.querySelector('path')
    if (path) {
      path.setAttribute('d', it.dataset.ctOrigD ?? CLASSIC_X_PATH)
      const origFill = it.dataset.ctOrigFill ?? ''
      if (origFill) path.setAttribute('fill', origFill)
      else path.removeAttribute('fill')
    }
    it.style.width = ''
    it.style.height = ''
    it.setAttribute('viewBox', it.dataset.ctOrigViewBox ?? '0 0 24 24')
    delete it.dataset.ctOrigD
    delete it.dataset.ctOrigFill
    delete it.dataset.ctOrigViewBox
    it.removeAttribute('data-clean-twitter')
  })

  ;[
    ...doc.querySelectorAll('svg[data-clean-twitter="restore-logo-bird"]'),
  ].forEach((it) => it.remove())

  const hiddenLogos = [
    ...doc.querySelectorAll('svg[data-clean-twitter="restore-logo-hidden"]'),
  ] as SVGElement[]
  hiddenLogos.forEach((it) => {
    it.style.display = it.dataset.ctOrigDisplay ?? ''
    delete it.dataset.ctOrigDisplay
    it.removeAttribute('data-clean-twitter')
  })
}

export function restoreLogo(): BasePlugin {
  return {
    name: 'restoreLogo',
    description: 'Restore logo',
    init() {
      insertCSS(
        `${[
          'a[href="/home"][aria-label="X"] > svg:not([data-clean-twitter="restore-logo"]):not([data-clean-twitter="restore-logo-bird"])',
          'svg[viewBox="0 0 240 240"]:has(clipPath[id$="-slash"]):not([data-clean-twitter="restore-logo-bird"])',
        ].join(',')}{ display: none !important; }`,
        CSS_TAG,
      )
      replaceSvgLogos()
      replaceFavicons()
      const disconnectHeadObserver = observeFaviconChanges()
      return () => {
        disconnectHeadObserver()
        cleanCSS(CSS_TAG)
        restoreSvgLogos()
        restoreFavicons()
      }
    },
    observer() {
      replaceSvgLogos()
      replaceFavicons()
    },
  }
}
