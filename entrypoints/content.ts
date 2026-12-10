import { getConfig } from '@/lib/config'
import { cleanCSS } from '@/lib/css'
import { plugins } from '@/lib/plugins'
import { reviewPrompt } from '@/lib/review'

export default defineContentScript({
  matches: ['https://x.com/**'],
  runAt: 'document_start',
  async main() {
    let config = await getConfig()

    const effects: (() => void)[] = []
    const activePlugins = () => {
      cleanCSS()
      effects.forEach((it) => it())
      effects.length = 0
      // init
      const enabledPlugins = plugins.filter((it) => config[it.name])
      enabledPlugins.forEach((it) => {
        const r = it.init()
        if (typeof r === 'function') {
          effects.push(r)
        }
      })
      if (enabledPlugins.length > 0) {
        void reviewPrompt.recordAction()
      }
    }

    const runObservers = () => {
      plugins
        .filter((it) => config[it.name] && it.observer)
        .forEach((it) => {
          const r = it.observer!()
          if (typeof r === 'function') {
            effects.push(r)
          }
        })
    }

    const startBodyObserver = () => {
      if (!document.body) {
        return
      }
      new MutationObserver(() => {
        requestAnimationFrame(runObservers)
      }).observe(document.body, {
        childList: true,
        subtree: true,
      })
      runObservers()
    }

    activePlugins()

    if (document.body) {
      startBodyObserver()
    } else if (document.documentElement) {
      const waitForBody = new MutationObserver(() => {
        if (document.body) {
          waitForBody.disconnect()
          startBodyObserver()
        }
      })
      waitForBody.observe(document.documentElement, { childList: true })
    } else {
      document.addEventListener('DOMContentLoaded', startBodyObserver, {
        once: true,
      })
    }

    browser.storage.sync.onChanged.addListener(async (changes) => {
      if (changes.config) {
        config = changes.config.newValue as Record<string, boolean>
        activePlugins()
      }
    })
  },
})
