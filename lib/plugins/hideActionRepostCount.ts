import { hideElement } from '../css'
import type { BasePlugin } from './plugin'

export function hideActionRepostCount(): BasePlugin {
  const repostIcon = [
    'svg[data-icon^="icon-retweet"]',
    'svg[data-icon^="icon-repost"]',
    'svg[data-icon^="icon-repeat"]',
    'svg use[href^="#icon-retweet"]',
    'svg use[href^="#icon-repost"]',
    'svg use[href^="#icon-repeat"]',
    'svg use[xlink\\:href^="#icon-retweet"]',
    'svg use[xlink\\:href^="#icon-repost"]',
    'svg use[xlink\\:href^="#icon-repeat"]',
  ].join(', ')
  const repostButton = `article button:has(${repostIcon})`

  return {
    name: 'hideActionRepostCount',
    description: 'Hide Repost count',
    init() {
      hideElement([
        // Classic X timeline & focal action button counts (unreposted & reposted states)
        '[data-testid="retweet"] [data-testid="app-text-transition-container"]',
        '[data-testid="unretweet"] [data-testid="app-text-transition-container"]',
        // Classic X & New X focal tweet engagement stats "Reposts" link
        'article a[href*="/status/"][href$="/retweets"]',
        '[data-testid="cellInnerDiv"] a[href*="/status/"][href$="/retweets"]',
        // New X Relay frontend: keep repost icon interactive while hiding count siblings
        `${repostButton} > svg ~ *`,
        `${repostButton} > :has(svg) ~ *`,
        `${repostButton} > * > :has(svg) ~ *`,
        `${repostButton} > * > svg ~ span`,
        `article div.min-w-0.flex-1 > button:has(${repostIcon}) ~ *`,
      ])
    },
  }
}
