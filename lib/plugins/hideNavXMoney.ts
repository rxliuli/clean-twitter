import { hideElement, hideMobileBottomNavItem } from '../css'
import type { BasePlugin } from './plugin'

export function hideNavXMoney(): BasePlugin {
  return {
    name: 'hideNavXMoney',
    description: 'X Money',
    init() {
      hideElement([
        '[data-testid="AppTabBar_Money_Link"]',
        '[href="/i/money"]',
        '[href^="/i/money/"]',
        '[href^="/i/money?"]',
        '[href="/i/xmoney"]',
        '[href^="/i/xmoney/"]',
        '[href^="/i/xmoney?"]',
        '[href^="https://money.x.com"]',
        '[role="navigation"] div:has(> a[href="/i/money"]:only-child)',
        '[role="navigation"] div:has(> a[href^="/i/money/"]:only-child)',
        '[role="navigation"] div:has(> a[href="/i/xmoney"]:only-child)',
        'nav div:has(> a[href="/i/money"]:only-child)',
        'nav div:has(> a[href^="/i/money/"]:only-child)',
        'nav div:has(> a[href="/i/xmoney"]:only-child)',
        '[role="menu"] [role="menuitem"]:has(a[href="/i/money"], a[href^="/i/money/"], a[href="/i/xmoney"], a[href^="https://money.x.com"])',
        'aside:has(> a[href^="/i/money"])',
        'aside [role="complementary"]:has(a[href^="/i/money"])',
        'aside section:has(a[href^="/i/money"])',
      ])
      hideMobileBottomNavItem(
        ':is(a[href="/i/money"], a[href^="/i/money/"], a[href="/i/xmoney"], a[href^="/i/xmoney/"])',
      )
    },
  }
}
