import { hideElement } from '../css'
import type { BasePlugin } from './plugin'

export function hideActionRepostCount(): BasePlugin {
  return {
    name: 'hideActionRepostCount',
    description: 'Hide Repost count',
    init() {
      hideElement([
        // Classic X
        '[data-testid="retweet"] [data-testid="app-text-transition-container"]',
        '[data-testid="unretweet"] [data-testid="app-text-transition-container"]',
        // New X (Relay)
        '[data-engagement-action="retweet"] .x-engagement-pill > span:has(.x-animated-count-visual)',
      ])
    },
  }
}
