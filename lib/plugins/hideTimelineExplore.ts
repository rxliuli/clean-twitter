import { hideElement } from '../css'
import type { BasePlugin } from './plugin'

export function hideSearchExplore(): BasePlugin {
  return {
    name: 'hideSearchExplore',
    description: 'Hide Search Explore',
    init() {
      hideElement([
        ':has([href="/settings/explore"]) [aria-labelledby^="accessible-list-"]',
        ':has([href="/settings/explore"]) [data-testid="ScrollSnap-List"]',
        // New X Relay frontend: hide Explore category tabs and feed while keeping Search input
        'main:has([href="/settings/explore"]) div:has(> div > [role="tablist"])',
        'main:has([href="/settings/explore"]) section',
      ])
    },
  }
}
