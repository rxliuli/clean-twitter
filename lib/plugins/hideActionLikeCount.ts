import { hideElement } from '../css'
import type { BasePlugin } from './plugin'

export function hideActionLikeCount(): BasePlugin {
  const heartIcon =
    'svg[data-icon^="icon-heart"], svg use[href^="#icon-heart"], svg use[xlink\\:href^="#icon-heart"]'
  const heartButton = `article button:has(${heartIcon})`

  return {
    name: 'hideActionLikeCount',
    description: 'Hide Like count',
    init() {
      hideElement([
        // Classic X timeline & focal action button counts (unliked & liked states)
        '[data-testid="like"] [data-testid="app-text-transition-container"]',
        '[data-testid="unlike"] [data-testid="app-text-transition-container"]',
        // Classic X & New X focal tweet engagement stats "Likes" link
        'article a[href*="/status/"][href$="/likes"]',
        '[data-testid="cellInnerDiv"] a[href*="/status/"][href$="/likes"]',
        // New X Relay frontend: keep heart icon interactive while hiding count siblings
        `${heartButton} > svg ~ *`,
        `${heartButton} > :has(svg) ~ *`,
        `${heartButton} > * > :has(svg) ~ *`,
        `${heartButton} > * > svg ~ span`,
        `article div.min-w-0.flex-1 > button:has(${heartIcon}) ~ *`,
      ])
    },
  }
}
