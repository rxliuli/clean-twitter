import { reviewPrompt } from '@/lib/review'

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    void reviewPrompt.ensureInstalled()
  })
})
