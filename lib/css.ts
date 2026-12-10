export function hideElement(selector: string[], tag?: string) {
  insertCSS(`${selector.join(',')}{ display: none !important; }`, tag)
}

/**
 * Hide virtualized TanStack Virtual `li[data-index]` rows on New X without leaving blank gaps.
 * Setting `display: none` breaks ResizeObserver measurement; keeping `height: 1px` while hiding
 * children triggers an immediate reflow.
 */
export function hideVirtualListItem(selectors: string[], tag?: string) {
  const joined = selectors.join(',')
  const children = selectors.map((s) => `${s} > *`).join(',')
  insertCSS(
    `${joined} { height: 1px !important; min-height: 0 !important; overflow: hidden !important; padding: 0 !important; margin: 0 !important; border: 0 !important; opacity: 0 !important; pointer-events: none !important; } ${children} { display: none !important; }`,
    tag,
  )
}

/**
 * Hide a link item inside the New X mobile floating pill bottom navigation bar.
 * Collapses the item's `flex-1` wrapper and moves the active pill highlight onto
 * `a[aria-current="page"]`, because X's sliding indicator hardcodes `width: 20%`
 * for 5 fixed slots.
 */
export function hideMobileBottomNavItem(hrefSelector: string, tag?: string) {
  const pillNav = 'nav:has(> span.pointer-events-none > span)'
  insertCSS(
    [
      `nav > div:has(> ${hrefSelector}:only-child), [role="navigation"] > div:has(> ${hrefSelector}:only-child) { display: none !important; }`,
      `${pillNav} > span.pointer-events-none { display: none !important; }`,
      `${pillNav} > div > a[aria-current="page"] { background-color: var(--x-fg-alpha-10, rgba(128, 128, 128, 0.15)) !important; }`,
    ].join('\n'),
    tag,
  )
}

export function wrapCSSOnMobile(selector: string) {
  return `@media (max-width: 768px) { ${selector} }`
}

export function hideElementOnMobile(selector: string[], tag?: string) {
  insertCSS(
    wrapCSSOnMobile(`${selector.join(',')}{ display: none !important; }`),
    tag,
  )
}

export function hideElementOnDesktop(selector: string[], tag?: string) {
  insertCSS(
    `@media (min-width: 769px) { ${selector.join(
      ',',
    )}{ display: none !important; } }`,
    tag,
  )
}

export function insertCSS(css: string, tag: string = '') {
  // 创建一个新的 <style> 元素
  const style = document.createElement('style')
  style.dataset.cleanTwitter = tag
  // 将 CSS 文本设置为 style 元素的内容
  style.textContent = css
  // 在 document_start 阶段 <head> 可能尚未解析出来，回退挂载到 <html> 以消除首屏闪烁
  ;(document.head ?? document.documentElement)?.appendChild(style)
}

export function generateHideCSS(...selector: string[]) {
  return `${selector.join(',')}{ display: none !important; }`
}

export function cleanCSS(tag?: string) {
  const selector = tag
    ? `style[data-clean-twitter="${tag}"]`
    : 'style[data-clean-twitter]'
  ;[...document.querySelectorAll(selector)].forEach((it) => it.remove())
}

export function hasCSS(tag: string) {
  return !!document.querySelector(`style[data-clean-twitter="${tag}"]`)
}
