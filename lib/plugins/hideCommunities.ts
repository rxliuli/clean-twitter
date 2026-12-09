import { hideElement } from '../css'
import type { BasePlugin } from './plugin'

export function hideNavCommunities(): BasePlugin {
  return {
    name: 'hideNavCommunities',
    description: 'Communities',
    init() {
      hideElement([
        // desktop
        '[role="navigation"] > a[href$="/communities"]',
        'nav > a[href$="/communities"]',
        // desktop dropdown menu
        '[data-testid="Dropdown"] > [href^="/i/communitynotes/noterequest/"]',
        '[role="menu"] [role="menuitem"]:has(svg[data-icon="icon-megaphone"])',
        // mobile
        'div:has( > a[href$="/communities"])',
      ])
    },
  }
}
