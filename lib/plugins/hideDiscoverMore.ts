import { cleanCSS, hideElement, hideVirtualListItem } from '../css'
import type { BasePlugin } from './plugin'

const CSS_TAG = 'hideDiscoverMore'
export const STATUS_SECTION_ATTR = 'data-clean-twitter-status-section'

export function isStatusPathname(pathname: string): boolean {
  return /\/status\/\d+(?:\/|$)/.test(pathname)
}

export function hideDiscoverMore(): BasePlugin {
  let syncStatusSections: (() => void) | null = null

  return {
    name: 'hideDiscoverMore',
    description: 'Hide Discover More',
    init() {
      const nonStatusSections = new WeakSet<Element>()

      hideElement(
        [
          `section[${STATUS_SECTION_ATTR}="1"] div[data-testid=cellInnerDiv]:has(h2[role="heading"] + div)`,
          `section[${STATUS_SECTION_ATTR}="1"] div[data-testid=cellInnerDiv]:has(h2[role="heading"] + div) ~ div`,
        ],
        CSS_TAG,
      )
      // New X Relay frontend: "Discover more" heading sits inside a virtualized li[data-index]
      // outside any <article>, followed by recommended tweet li[data-index] siblings.
      // Scoped to status `<section>` instances instead of toggling CSS on pathname change so
      // outgoing `/status/<id>` DOM stays hidden during SPA back/forward transitions until
      // React unmounts it, while Profile ("Who to follow") and Explore ("Today's News")
      // sections are never tagged.
      hideVirtualListItem(
        [
          `section[${STATUS_SECTION_ATTR}="1"] ul > li[data-index]:has(h2):not(:has(article h2))`,
          `section[${STATUS_SECTION_ATTR}="1"] ul > li[data-index]:has(h2):not(:has(article h2)) ~ li[data-index]`,
        ],
        CSS_TAG,
      )

      const sync = () => {
        const sections = document.querySelectorAll('main section')
        if (isStatusPathname(location.pathname)) {
          sections.forEach((sec) => {
            if (!nonStatusSections.has(sec)) {
              sec.setAttribute(STATUS_SECTION_ATTR, '1')
            }
          })
        } else {
          sections.forEach((sec) => {
            if (!sec.hasAttribute(STATUS_SECTION_ATTR)) {
              nonStatusSections.add(sec)
            }
          })
        }
      }

      syncStatusSections = sync
      sync()
      window.addEventListener('popstate', sync)
      return () => {
        window.removeEventListener('popstate', sync)
        syncStatusSections = null
        cleanCSS(CSS_TAG)
        document
          .querySelectorAll(`section[${STATUS_SECTION_ATTR}]`)
          .forEach((sec) => sec.removeAttribute(STATUS_SECTION_ATTR))
      }
    },
    observer() {
      syncStatusSections?.()
    },
  }
}
