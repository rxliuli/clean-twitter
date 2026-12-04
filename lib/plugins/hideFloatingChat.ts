import { hideElement } from '../css'
import type { BasePlugin } from './plugin'

export function hideFloatingChat(): BasePlugin {
  return {
    name: 'hideFloatingChat',
    description: 'Hide floating Chat button',
    init() {
      hideElement([
        // Classic X: bottom-right floating Chat drawer (below the Grok drawer)
        '[data-testid="chat-drawer-root"]',
      ])
    },
  }
}
