export type PluginPlatform = 'desktop' | 'mobile'

export interface BasePlugin {
  name: string
  description: string
  platform?: PluginPlatform
  init(): void | (() => void)
  observer?(): void | (() => void)
}
