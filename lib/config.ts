import { plugins } from './plugins'
import type { BasePlugin } from './plugins/plugin'
import { hideNavChat } from './plugins/hideNavChat'
import { hideNavCalls } from './plugins/hideNavCalls'
import { hideNavGrok } from './plugins/hideNavGrok'
import { hideFloatingGrok } from './plugins/hideFloatingGrok'
import { hideFloatingChat } from './plugins/hideFloatingChat'
import { hideNavHistory } from './plugins/hideHistory'
import { hideNavProfile } from './plugins/hideNavProfile'
import { hideNavMore } from './plugins/hideNavMore'
import { hideNavXMoney } from './plugins/hideNavXMoney'
import { hideActionGrok } from './plugins/hideActionGrok'
import { hideActionAnalytics } from './plugins/hideActionAnalytics'
import { hideActionBookmarks } from './plugins/hideActionBookmarks'
import { hideActionRepostCount } from './plugins/hideActionRepostCount'
import { hideActionLikeCount } from './plugins/hideActionLikeCount'
import { hideForYou } from './plugins/hideForYou'
import { textMode } from './plugins/textMode'

const disabledByDefault = new Set(
  [
    hideNavChat(),
    hideNavCalls(),
    hideNavGrok(),
    hideFloatingGrok(),
    hideFloatingChat(),
    hideNavHistory(),
    hideNavProfile(),
    hideNavMore(),
    hideNavXMoney(),
    hideActionGrok(),
    hideActionAnalytics(),
    hideActionBookmarks(),
    hideActionRepostCount(),
    hideActionLikeCount(),
    hideForYou(),
    textMode(),
  ].map((it) => it.name),
)

const enabledPlugins: BasePlugin[] = plugins.filter(
  (it) => !disabledByDefault.has(it.name),
)

export const DEFAULT_CONFIG: Record<string, boolean> = enabledPlugins.reduce(
  (config, plugin) => {
    config[plugin.name] = true
    return config
  },
  {} as Record<string, boolean>,
)

export async function getConfig() {
  const stored =
    (
      await browser.storage.sync.get<{
        config: Record<string, boolean>
      }>('config')
    ).config ?? {}
  return {
    ...DEFAULT_CONFIG,
    ...stored,
  }
}

export async function setConfig(config: Partial<Record<string, boolean>>) {
  await browser.storage.sync.set({ config })
}
