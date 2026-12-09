import { hideElement } from '../css'
import type { BasePlugin } from './plugin'

export function hideAppDownload(): BasePlugin {
  return {
    name: 'hideAppDownload',
    description: 'Hide App Download',
    platform: 'mobile',
    init() {
      hideElement([
        'div:has(> a[href^="https://apps.apple.com/app/apple-store/id333903271"])',
        // New X mobile drawer "Never miss what's happening / Get the app" footer
        'div:has(> a[href*="launch_app_store=true"])',
      ])
    },
  }
}