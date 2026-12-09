import { hideElement } from '../css'
import type { BasePlugin } from './plugin'

export function hideActionBookmarks(): BasePlugin {
  return {
    name: 'hideActionBookmarks',
    description: 'Hide Bookmarks',
    init() {
      hideElement([
        '[data-testid="cellInnerDiv"] div:has(> [data-testid="bookmark"])',
        '[data-testid="cellInnerDiv"] div:has(> [data-testid="removeBookmark"])',
        // New X Relay frontend: focal tweet wraps Bookmark button in flex-1 column
        'article div.min-w-0.flex-1:has(> button svg use[href="#icon-bookmark"])',
        'article div.min-w-0.flex-1:has(> button svg use[xlink\\:href="#icon-bookmark"])',
        'article div.min-w-0.flex-1:has(> button svg[data-icon="icon-bookmark"])',
        'article div.min-w-0.flex-1:has(> button svg[data-icon="icon-bookmark-fill"])',
        // New X Relay frontend: timeline & already-bookmarked tweets
        'article button:has(svg use[href="#icon-bookmark"])',
        'article button:has(svg use[xlink\\:href="#icon-bookmark"])',
        'article button:has(svg[data-icon="icon-bookmark"])',
        'article button:has(svg[data-icon="icon-bookmark-fill"])',
      ])
    },
  }
}
