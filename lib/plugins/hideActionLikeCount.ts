import { hideElement } from '../css'
import type { BasePlugin } from './plugin'

export function hideActionLikeCount(): BasePlugin {
  return {
    name: 'hideActionLikeCount',
    description: 'Hide Like count',
    init() {
      hideElement([
        // Classic X
        '[data-testid="like"] [data-testid="app-text-transition-container"]',
        '[data-testid="unlike"] [data-testid="app-text-transition-container"]',
        // New X (Relay)
        '[data-engagement-action="like"] .x-engagement-pill > span:has(.x-animated-count-visual)',
      ])
    },
  }
}
