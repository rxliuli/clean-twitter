import { hideElement } from '../css'
import type { BasePlugin } from './plugin'

export function hideNavXMoney(): BasePlugin {
  return {
    name: 'hideNavXMoney',
    description: 'X Money',
    init() {
      hideElement([
        '[role="navigation"] > a[href="/i/money"]',
        '[href="/i/money"]',
      ])
    },
  }
}
