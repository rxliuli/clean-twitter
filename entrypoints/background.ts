import { ensureReviewInstallTime } from '@/lib/review'

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    void ensureReviewInstallTime()
  })
})
