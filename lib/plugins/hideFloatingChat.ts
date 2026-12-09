import { hideElement } from '../css'
import type { BasePlugin } from './plugin'

export function hideFloatingChat(): BasePlugin {
  return {
    name: 'hideFloatingChat',
    description: 'Hide floating Chat button',
    platform: 'desktop',
    init() {
      hideElement([
        // Classic X: bottom-right floating Chat / legacy DM drawer (below the Grok drawer)
        '[data-testid="chat-drawer-root"]',
        '[data-testid="DMDrawer"]',
        // New X Relay frontend: floating Chat button/drawer container (leaves Grok untouched)
        '[data-slot="xds-dock-window"]:has(> [data-slot="xds-dock-launcher"] svg[data-icon="icon-chat"])',
      ])
    },
  }
}
