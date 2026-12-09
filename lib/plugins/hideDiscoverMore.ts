import { cleanCSS, hasCSS, hideElement, hideVirtualListItem } from '../css'
import type { BasePlugin } from './plugin'

const CSS_TAG = 'hideDiscoverMore'

export function isStatusPathname(pathname: string): boolean {
  return /\/status\/\d+(?:\/|$)/.test(pathname)
}

function syncDiscoverMoreCSS() {
  if (isStatusPathname(location.pathname)) {
    if (hasCSS(CSS_TAG)) {
      return
    }
    hideElement(
      [
        `section div[data-testid=cellInnerDiv]:has(h2[role="heading"] + div)`,
        `section div[data-testid=cellInnerDiv]:has(h2[role="heading"] + div) ~ div`,
      ],
      CSS_TAG,
    )
    // New X Relay frontend: "Discover more" heading sits inside a virtualized li[data-index]
    // outside any <article>, followed by recommended tweet li[data-index] siblings.
    // Scoped to tweet detail (`/status/<id>`) pages so Profile ("Who to follow") and
    // Explore ("Today's News") headings do not hide subsequent real timeline items.
    hideVirtualListItem(
      [
        'section ul > li[data-index]:has(h2):not(:has(article h2))',
        'section ul > li[data-index]:has(h2):not(:has(article h2)) ~ li[data-index]',
      ],
      CSS_TAG,
    )
  } else if (hasCSS(CSS_TAG)) {
    cleanCSS(CSS_TAG)
  }
}

export function hideDiscoverMore(): BasePlugin {
  return {
    name: 'hideDiscoverMore',
    description: 'Hide Discover More',
    init() {
      syncDiscoverMoreCSS()
      const onPopState = () => syncDiscoverMoreCSS()
      window.addEventListener('popstate', onPopState)
      return () => {
        window.removeEventListener('popstate', onPopState)
        cleanCSS(CSS_TAG)
      }
    },
    observer() {
      syncDiscoverMoreCSS()
    },
  }
}
