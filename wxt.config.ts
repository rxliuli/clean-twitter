import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type UserManifest } from 'wxt'

export default defineConfig({
  vite: () => ({
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        '@': __dirname,
      },
    },
  }),
  modules: ['@wxt-dev/module-react', '@extport/wxt'],
  extport: {
    extension: 'ext_CECOPdH35ZpP6JI6wuWc',
    analytics: true,
    safari: {
      appCategory: 'public.app-category.productivity',
      bundleIdentifier: 'com.rxliuli.Cleaner-for-X',
      developmentTeam: 'N2X78TUUFG',
      issuerId: '48f39427-c063-4e33-98d2-31de80aad0be',
      keyId: '8N27UWG9RG',
    },
  },
  webExt: {
    disabled: true,
  },
  manifestVersion: 3,
  manifest: (env) => {
    const manifest: UserManifest = {
      name: 'Clean Twitter: Distraction-Free X Timeline',
      description:
        'Hide promoted posts, Grok, right sidebar, trending topics, and clutter on X (Twitter). Restore the classic bird logo for free.',
      permissions: ['storage'],
      author: {
        email: 'rxliuli@gmail.com',
      },
      action: {
        default_title: 'Clean Twitter',
      },
      homepage_url: 'https://store.rxliuli.com/extensions/clean-twitter/',
    }
    if (env.browser === 'firefox') {
      manifest.browser_specific_settings = {
        gecko: {
          // Might as well go with the flow.
          id: 'clean-twttier@rxliuli.com',
        },
        // Empty = compatible with Firefox for Android at AMO's default
        // minimum — compatibility is a property of the build, not a
        // submission-time checkbox.
        gecko_android: {},
      }
      // https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/author
      // @ts-expect-error
      manifest.author = 'rxliuli'
    }
    if (env.browser === 'safari') {
      manifest.name = 'CleanFeed'
      manifest.description =
        'Hide promoted posts, AI assistants, sidebars, trending topics, and clutter from your social timeline.'
      manifest.homepage_url = 'https://store.rxliuli.com/support/'
      manifest.icons = {
        '16': 'icon/safari/16.png',
        '32': 'icon/safari/32.png',
        '48': 'icon/safari/48.png',
        '96': 'icon/safari/96.png',
        '128': 'icon/safari/128.png',
      }
      manifest.action = {
        ...manifest.action,
        default_title: 'CleanFeed',
        default_icon: manifest.icons,
      }
    }
    return manifest
  },
  hooks: {
    'build:manifestGenerated': (wxt, manifest) => {
      if (wxt.config.browser === 'safari' && manifest.action) {
        manifest.action.default_title = 'CleanFeed'
      }
    },
  },
})
