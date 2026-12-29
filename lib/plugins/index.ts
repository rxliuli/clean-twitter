// Branding
import { restoreLogo } from './restoreLogo'

// Layout
import { hideRightSidebar } from './hideRightSidebar'
import { hideFloatingGrok } from './hideFloatingGrok'
import { hideFloatingChat } from './hideFloatingChat'
import { hideAppDownload } from './hideAppDownload'

// Left Navigation
import { hideNavFollow } from './hideNavFollow'
import { hideNavArticles } from './hideNavArticles'
import { hideNavChat } from './hideNavChat'
import { hideNavCalls } from './hideNavCalls'
import { hideNavHistory } from './hideHistory'
import { hideNavLists } from './hideNavLists'
import { hideNavCommunities } from './hideCommunities'
import { hideNavPremium } from './hideNavPremium'
import { hideNavXMoney } from './hideNavXMoney'
import { hideNavGrok } from './hideNavGrok'
import { hideNavProfile } from './hideNavProfile'
import { hideNavCreatorStudio } from './hideNavCreatorStudio'
import { hideNavCreateSpace } from './hideNavCreateSpace'
import { hideNavMore } from './hideNavMore'

// Tweet Actions
import { hideActionAnalytics } from './hideActionAnalytics'

// Content Area
import { hideSearchExplore } from './hideTimelineExplore'
import { hideDiscoverMore } from './hideDiscoverMore'
import { hideAdvertisement } from './hideAdvertisement'
import { hideTodayNews } from './hideTodayNews'
import { hideActionGrok } from './hideActionGrok'
import { hideActionBookmarks } from './hideActionBookmarks'
import { hideActionRepostCount } from './hideActionRepostCount'
import { hideActionLikeCount } from './hideActionLikeCount'
import { hideNavAds } from './hideNavAds'
import { hideWhoToFollow } from './hideWhoToFollow'
import { hideNotificationRecommendation } from './hideNotificationRecommendation'
import { hideForYou } from './hideForYou'
import { textMode } from './textMode'

export const pluginGroups = {
  branding: [restoreLogo()],
  layout: [
    hideRightSidebar(),
    hideFloatingGrok(),
    hideFloatingChat(),
    hideAppDownload(),
  ],
  leftNavigation: [
    hideNavFollow(),
    hideNavArticles(),
    hideNavChat(),
    hideNavCalls(),
    hideNavGrok(),
    hideNavLists(),
    hideNavHistory(),
    hideNavCommunities(),
    hideNavPremium(),
    hideNavXMoney(),
    hideNavProfile(),
    hideNavCreatorStudio(),
    hideNavAds(),
    hideNavCreateSpace(),
    hideNavMore(),
  ],
  tweetActions: [
    hideActionGrok(),
    hideActionAnalytics(),
    hideActionBookmarks(),
    hideActionRepostCount(),
    hideActionLikeCount(),
  ],
  contentArea: [
    hideSearchExplore(),
    hideDiscoverMore(),
    hideAdvertisement(),
    hideTodayNews(),
    hideWhoToFollow(),
    hideNotificationRecommendation(),
    hideForYou(),
    textMode(),
  ],
}

// Flat array for backward compatibility
export const plugins = [
  ...pluginGroups.branding,
  ...pluginGroups.layout,
  ...pluginGroups.leftNavigation,
  ...pluginGroups.tweetActions,
  ...pluginGroups.contentArea,
]
