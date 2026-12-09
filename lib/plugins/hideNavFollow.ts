import { hideElement } from '../css'
import type { BasePlugin } from './plugin'

export function hideNavFollow(): BasePlugin {
  return {
    name: 'hideNavFollow',
    description: 'Follow',
    platform: 'desktop',
    init() {
      hideElement(['[href="/i/connect_people"]', '[href="/i/follow_people"]'])
    },
  }
}
