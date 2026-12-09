import { hideElement, hideMobileBottomNavItem } from '../css'
import type { BasePlugin } from './plugin'

export function hideNavChat(): BasePlugin {
  return {
    name: 'hideNavChat',
    description: 'Chat',
    init() {
      hideElement(['[href="/i/chat"]'])
      hideMobileBottomNavItem('a[href="/i/chat"]')
    },
  }
}
