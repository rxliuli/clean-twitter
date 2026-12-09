import { hideElement } from '../css'
import type { BasePlugin } from './plugin'

export function hideNavLists(): BasePlugin {
  return {
    name: 'hideNavLists',
    description: 'Lists',
    init() {
      hideElement([
        // desktop navigation
        '[role="navigation"] > a[href$="/lists"]',
        'nav > a[href$="/lists"]',
        // desktop dropdown menu
        '[data-testid="Dropdown"] > [href="/i/lists/add_member"]',
        '[data-testid="Dropdown"] > [href$="/lists"]',
        '[role="menu"] [role="menuitem"]:has(svg[data-icon="icon-lists"])',
        // mobile
        'a[href="/i/lists/add_member"]',
        'a[href$="/lists"]',
      ])
    },
  }
}
