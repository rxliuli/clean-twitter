import {
  collectMediaTweetIds,
  getStatusIdFromPathname,
  getTweetRestIdFromRequestUrl,
  stripHomeTimelineMedia,
} from './stripTweetMedia'

type AnyRecord = Record<string, any>

export interface TextModeFilterContext {
  requestUrl: string
  response: Response
  requestPathname?: string
  getPagePathname: () => string
  isEnabled: () => Promise<boolean>
}

export interface TextModeFilterController {
  readonly revealedTweetIds: ReadonlySet<string>
  handleResponse(ctx: TextModeFilterContext): Promise<Response>
}

export function isHomePathname(pathname: string): boolean {
  return pathname === '/home' || pathname === '/'
}

export function isHomeTimelineEndpoint(pathname: string): boolean {
  return /\/Home(?:Latest)?Timeline(?:Query)?$/i.test(pathname)
}

export function isTweetResultByRestIdEndpoint(pathname: string): boolean {
  return /\/TweetResultByRestId(?:Query)?$/i.test(pathname)
}

export function isCreateTweetEndpoint(pathname: string): boolean {
  return /\/(?:Create(?:Note)?Tweet|createTweetNoteTweetMutation)(?:Mutation)?$/i.test(
    pathname,
  )
}

function getCreatedTweetRestId(data: AnyRecord | undefined): string | null {
  const tweetResults =
    data?.data?.create_tweet?.tweet_results ??
    data?.data?.notetweet_create?.tweet_results
  const result = tweetResults?.result
  const tweet = result?.tweet ?? result
  const restId = tweet?.rest_id ?? tweetResults?.rest_id
  return typeof restId === 'string' && restId ? restId : null
}

function getTweetRestIdFromResponseData(data: AnyRecord | undefined): string | null {
  const result =
    data?.data?.tweet_result_by_rest_id?.result ?? data?.data?.tweetResult?.result
  const tweet = result?.tweet ?? result
  return typeof tweet?.rest_id === 'string' && tweet.rest_id ? tweet.rest_id : null
}

function isJsonResponse(res: Response): boolean {
  const contentType = res.headers.get('content-type')
  return contentType === null || contentType.toLowerCase().includes('json')
}

function rebuildJsonResponse(original: Response, data: unknown): Response {
  const headers = new Headers(original.headers)
  headers.delete('content-length')
  headers.delete('content-encoding')
  return new Response(JSON.stringify(data), {
    status: original.status,
    statusText: original.statusText,
    headers,
  })
}

export function createTextModeFilterController(): TextModeFilterController {
  const revealedTweetIds = new Set<string>()

  async function handleResponse(ctx: TextModeFilterContext): Promise<Response> {
    let endpointPathname: string
    try {
      endpointPathname = new URL(ctx.requestUrl, 'https://x.com').pathname
    } catch {
      return ctx.response
    }

    const isHomeTimeline = isHomeTimelineEndpoint(endpointPathname)
    const isTweetByRestId = isTweetResultByRestIdEndpoint(endpointPathname)
    const isCreateTweet = isCreateTweetEndpoint(endpointPathname)
    const isGraphql = /\/graphql\//i.test(endpointPathname)
    if (!isHomeTimeline && !isTweetByRestId && !isCreateTweet && !isGraphql) {
      return ctx.response
    }

    const initialPathname = ctx.requestPathname ?? ctx.getPagePathname()
    const startedOnHome = isHomePathname(initialPathname)
    const pagePathname = ctx.getPagePathname()
    const onHomePage = isHomePathname(pagePathname)
    // Skip non-Home/non-TweetResultByRestId/non-CreateTweet GraphQL requests while still on /home
    if (!isHomeTimeline && !isTweetByRestId && !isCreateTweet && onHomePage) {
      return ctx.response
    }

    let enabled = false
    try {
      enabled = await ctx.isEnabled()
    } catch {
      return ctx.response
    }
    if (!enabled) {
      return ctx.response
    }

    if (!ctx.response.ok || !isJsonResponse(ctx.response)) {
      return ctx.response
    }

    let json: AnyRecord
    try {
      json = await ctx.response.clone().json()
    } catch {
      return ctx.response
    }

    // Re-read current pathname after awaiting config/JSON so rapid SPA transitions
    // are evaluated against the latest active route.
    const latestPathname = ctx.getPagePathname()
    const latestOnHome = isHomePathname(latestPathname)

    if (isCreateTweet) {
      const createdRestId = getCreatedTweetRestId(json)
      if (createdRestId) {
        revealedTweetIds.add(createdRestId)
      }
      collectMediaTweetIds(json, revealedTweetIds)
      return ctx.response
    }

    if (isHomeTimeline) {
      stripHomeTimelineMedia(json, { preservedTweetIds: revealedTweetIds })
      return rebuildJsonResponse(ctx.response, json)
    }

    if (isTweetByRestId) {
      const pageStatusId = getStatusIdFromPathname(latestPathname)
      const targetRestId =
        getTweetRestIdFromRequestUrl(ctx.requestUrl) ??
        getTweetRestIdFromResponseData(json)
      const matchesActiveStatusPage =
        pageStatusId !== null && targetRestId !== null && targetRestId === pageStatusId

      // Only strip TweetResultByRestId prefetches that started on or resolved on /home
      // (and don't match the active status page). Hover prefetches initiated and resolved
      // on non-/home pages (e.g. SSR-hydrated status replies or profiles) must pass through.
      if (matchesActiveStatusPage || (!startedOnHome && !latestOnHome)) {
        collectMediaTweetIds(json, revealedTweetIds)
        return ctx.response
      }

      stripHomeTimelineMedia(json, { preservedTweetIds: revealedTweetIds })
      return rebuildJsonResponse(ctx.response, json)
    }

    // Other GraphQL responses received after navigating away from /home
    // (e.g. TweetDetail, tweetMediaViewerQuery, UserOriginalsTimeline, NotificationsTimeline,
    // BookmarkTimeline, SearchTimeline): remember their media tweets so returning to /home
    // never erases media the user already saw.
    if (!latestOnHome) {
      collectMediaTweetIds(json, revealedTweetIds)
    }
    return ctx.response
  }

  return {
    revealedTweetIds,
    handleResponse,
  }
}
