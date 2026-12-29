import { cleanCSS, hideElement } from '../css'
import type { BasePlugin } from './plugin'

export const FOR_YOU_ATTR = 'data-clean-twitter-for-you'
const CSS_TAG = 'hideForYou'
const EXCLUDED_TABLIST_ANCESTOR =
  'aside, [role="dialog"], [data-testid="sheetDialog"], [data-slot="xds-dock-window"]'
const CLICK_COOLDOWN_MS = 250
const MAX_CLICK_ATTEMPTS = 5
const RETRY_DELAY_MS = 300

export function isHomePathname(pathname: string): boolean {
  return pathname === '/' || pathname === '/home' || pathname === '/home/'
}

export function isTabSelected(tab: Element): boolean {
  return (
    tab.getAttribute('aria-selected') === 'true' ||
    tab.getAttribute('data-state') === 'active' ||
    tab.getAttribute('aria-current') === 'page'
  )
}

export function getTabContainer(
  tab: Element,
  siblingTab: Element,
  tablist: Element,
): Element {
  let cur: Element = tab
  while (
    cur.parentElement &&
    cur.parentElement !== tablist &&
    !cur.parentElement.contains(siblingTab)
  ) {
    cur = cur.parentElement
  }
  return cur
}

export function hideForYou(): BasePlugin {
  let syncHomeTabs: (() => void) | null = null

  return {
    name: 'hideForYou',
    description: 'Hide For You',
    init() {
      const nonHomeTablists = new WeakSet<Element>()
      const taggedTablists = new WeakSet<Element>()
      const clickState = new WeakMap<
        Element,
        { lastClickAt: number; attempts: number }
      >()
      let retryTimer: ReturnType<typeof setTimeout> | null = null

      hideElement([`[${FOR_YOU_ATTR}="1"]`], CSS_TAG)

      const sync = () => {
        const tablists = document.querySelectorAll('[role="tablist"]')
        const onHome = isHomePathname(location.pathname)

        tablists.forEach((tablist) => {
          if (tablist.closest?.(EXCLUDED_TABLIST_ANCESTOR)) {
            return
          }

          if (!onHome) {
            if (!taggedTablists.has(tablist)) {
              nonHomeTablists.add(tablist)
            }
            return
          }

          if (nonHomeTablists.has(tablist)) {
            return
          }

          const tabs = [...tablist.querySelectorAll('[role="tab"]')]
          if (tabs.length < 2) {
            return
          }

          const forYouTab = tabs[0]!
          const followingTab = tabs[1]!
          const hideTarget = getTabContainer(forYouTab, followingTab, tablist)
          hideTarget.setAttribute(FOR_YOU_ATTR, '1')
          taggedTablists.add(tablist)

          if (isTabSelected(forYouTab) && !isTabSelected(followingTab)) {
            const now = Date.now()
            const state = clickState.get(followingTab) ?? {
              lastClickAt: 0,
              attempts: 0,
            }
            if (
              state.attempts < MAX_CLICK_ATTEMPTS &&
              now - state.lastClickAt >= CLICK_COOLDOWN_MS
            ) {
              clickState.set(followingTab, {
                lastClickAt: now,
                attempts: state.attempts + 1,
              })
              ;(followingTab as HTMLElement).click()
              if (retryTimer === null) {
                retryTimer = setTimeout(() => {
                  retryTimer = null
                  sync()
                }, RETRY_DELAY_MS)
              }
            }
          } else if (!isTabSelected(forYouTab)) {
            clickState.delete(followingTab)
          }
        })
      }

      syncHomeTabs = sync
      sync()
      window.addEventListener('popstate', sync)

      return () => {
        if (retryTimer !== null) {
          clearTimeout(retryTimer)
          retryTimer = null
        }
        window.removeEventListener('popstate', sync)
        syncHomeTabs = null
        cleanCSS(CSS_TAG)
        document
          .querySelectorAll(`[${FOR_YOU_ATTR}]`)
          .forEach((el) => el.removeAttribute(FOR_YOU_ATTR))
      }
    },
    observer() {
      syncHomeTabs?.()
    },
  }
}
