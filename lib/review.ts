import { createReviewPrompt } from '@extport/sdk/review'

export const FEEDBACK_URL = 'https://discord.gg/gFhKUthc88'

export const reviewPrompt = createReviewPrompt({
  urls: {
    chrome:
      'https://chromewebstore.google.com/detail/lbbfmkbgembfbohdadeggdcgdkmfdmpb/reviews',
    edge: 'https://microsoftedge.microsoft.com/addons/detail/akhbfdeilcclmfbmbkndjabkgfhgdede',
    firefox:
      'https://addons.mozilla.org/en-US/firefox/addon/clean-twitter-2333/reviews/',
    safari: 'https://apps.apple.com/app/id6752027292?action=write-review',
  },
  minActiveDays: 5,
})
