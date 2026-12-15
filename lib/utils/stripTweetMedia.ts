type AnyRecord = Record<string, any>

export interface StripHomeTimelineMediaOptions {
  preservedTweetIds?: ReadonlySet<string>
}

export function getStatusIdFromPathname(pathname: string): string | null {
  const match = pathname.match(/\/status\/(\d+)(?:\/|$)/)
  return match?.[1] ?? null
}

export function getTweetRestIdFromRequestUrl(url: string): string | null {
  try {
    const parsed = new URL(url, 'https://x.com')
    const rawVars = parsed.searchParams.get('variables')
    if (!rawVars) return null
    const vars = JSON.parse(rawVars) as Record<string, unknown>
    const id = vars.restId ?? vars.tweetId ?? vars.rest_id ?? vars.tweet_id
    return typeof id === 'string' && id ? id : null
  } catch {
    return null
  }
}

export function isMatchingTweetDetailPrefetch(
  requestUrl: string,
  pagePathname: string,
): boolean {
  const pageStatusId = getStatusIdFromPathname(pagePathname)
  if (!pageStatusId) return false
  const reqId = getTweetRestIdFromRequestUrl(requestUrl)
  return reqId !== null && reqId === pageStatusId
}

function findInstructionsArrays(node: unknown, out: AnyRecord[][] = [], depth = 0): AnyRecord[][] {
  if (!node || typeof node !== 'object' || depth > 8) return out
  if (Array.isArray(node)) {
    for (const item of node) findInstructionsArrays(item, out, depth + 1)
    return out
  }
  const rec = node as AnyRecord
  if (Array.isArray(rec.instructions)) {
    out.push(rec.instructions)
  }
  for (const val of Object.values(rec)) {
    if (val && typeof val === 'object') {
      findInstructionsArrays(val, out, depth + 1)
    }
  }
  return out
}

function stripModuleItems(
  items: AnyRecord[] | undefined,
  visited: WeakSet<object>,
  preservedTweetIds?: ReadonlySet<string>,
): void {
  for (const item of items ?? []) {
    const itemContent = item?.item?.itemContent ?? item?.item?.content
    stripTweetResult(
      itemContent?.tweet_results?.result ?? itemContent?.tweet_result?.result,
      visited,
      preservedTweetIds,
    )
  }
}

function stripTimelineEntry(
  entry: AnyRecord | undefined,
  visited: WeakSet<object>,
  preservedTweetIds?: ReadonlySet<string>,
): void {
  const content = entry?.content
  const entryType = content?.entryType ?? content?.__typename
  if (entryType === 'TimelineTimelineItem') {
    const itemContent = content.itemContent ?? content.content
    stripTweetResult(
      itemContent?.tweet_results?.result ?? itemContent?.tweet_result?.result,
      visited,
      preservedTweetIds,
    )
  } else if (entryType === 'TimelineTimelineModule') {
    stripModuleItems(content?.items, visited, preservedTweetIds)
  }
}

export function stripHomeTimelineMedia<T extends AnyRecord>(
  data: T,
  options?: StripHomeTimelineMediaOptions,
): T {
  const visited = new WeakSet<object>()
  const preservedTweetIds = options?.preservedTweetIds
  const instructionLists = findInstructionsArrays(data?.data)
  for (const instructions of instructionLists) {
    for (const instruction of instructions) {
      if (instruction?.entry) {
        stripTimelineEntry(instruction.entry, visited, preservedTweetIds)
      }
      for (const entry of instruction?.entries ?? []) {
        stripTimelineEntry(entry, visited, preservedTweetIds)
      }
      if (Array.isArray(instruction?.moduleItems)) {
        stripModuleItems(instruction.moduleItems, visited, preservedTweetIds)
      }
    }
  }

  // Also support single-tweet responses (e.g. New X `TweetResultByRestId` prefetches on /home)
  const singleResult =
    data?.data?.tweet_result_by_rest_id?.result ?? data?.data?.tweetResult?.result
  if (singleResult) {
    stripTweetResult(singleResult, visited, preservedTweetIds)
  }

  return data
}

function isPollCard(card: AnyRecord | undefined): boolean {
  if (!card || typeof card !== 'object') return false
  const name: string = card.legacy?.name ?? card.name ?? card.result?.legacy?.name ?? ''
  return typeof name === 'string' && name.startsWith('poll')
}

function hasStrippableMedia(tweet: AnyRecord): boolean {
  if (Array.isArray(tweet.media_entities2) && tweet.media_entities2.length > 0) {
    return true
  }
  if (
    tweet.details &&
    typeof tweet.details === 'object' &&
    Array.isArray(tweet.details.media_entities2) &&
    tweet.details.media_entities2.length > 0
  ) {
    return true
  }
  const legacy = tweet.legacy
  if (legacy && typeof legacy === 'object') {
    if (Array.isArray(legacy.entities?.media) && legacy.entities.media.length > 0) {
      return true
    }
    if (
      Array.isArray(legacy.extended_entities?.media) &&
      legacy.extended_entities.media.length > 0
    ) {
      return true
    }
  }
  const inlineMedia = tweet.note_tweet?.note_tweet_results?.result?.media?.inline_media
  if (Array.isArray(inlineMedia) && inlineMedia.length > 0) {
    return true
  }
  if (tweet.card && !isPollCard(tweet.card)) return true
  if (tweet.card_results && !isPollCard(tweet.card_results)) return true
  if (tweet.article || tweet.article_results) return true
  return false
}

export function collectMediaTweetIds(data: unknown, out: Set<string> = new Set()): Set<string> {
  const visited = new WeakSet<object>()
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object') return
    if (visited.has(node)) return
    visited.add(node)
    if (Array.isArray(node)) {
      for (const item of node) walk(item)
      return
    }
    const rec = node as AnyRecord
    if (typeof rec.rest_id === 'string' && rec.rest_id && hasStrippableMedia(rec)) {
      out.add(rec.rest_id)
    }
    for (const val of Object.values(rec)) {
      if (val && typeof val === 'object') {
        walk(val)
      }
    }
  }
  walk(data)
  return out
}

function toMediaDisplayUrl(shortUrl: string): string {
  const match = shortUrl.match(/^https?:\/\/t\.co\/([A-Za-z0-9]+)$/i)
  if (match) {
    return `pic.x.com/${match[1]}`
  }
  return shortUrl.replace(/^https?:\/\//i, '')
}

function pushUniqueUrlEntity(
  list: AnyRecord[],
  entity: {
    __typename: string
    display_url: string
    expanded_url: string
    indices: [number, number]
    url: string
  },
): void {
  const exists = list.some(
    (item) =>
      item?.url === entity.url ||
      (Array.isArray(item?.indices) &&
        item.indices[0] === entity.indices[0] &&
        item.indices[1] === entity.indices[1]),
  )
  if (!exists) {
    list.push(entity)
  }
}

function preserveRelayMediaShortLink(tweet: AnyRecord): void {
  const mediaList: AnyRecord[] = Array.isArray(tweet.media_entities2) && tweet.media_entities2.length > 0
    ? tweet.media_entities2
    : Array.isArray(tweet.details?.media_entities2) && tweet.details.media_entities2.length > 0
      ? tweet.details.media_entities2
      : []
  if (mediaList.length === 0) return

  const fullText = tweet.details?.full_text
  if (typeof fullText !== 'string' || !fullText) return
  const codePoints = Array.from(fullText)

  const mediaWithIndices = mediaList.find(
    (m) =>
      Array.isArray(m?.indices) &&
      typeof m.indices[0] === 'number' &&
      typeof m.indices[1] === 'number' &&
      m.indices[0] >= 0 &&
      m.indices[1] > m.indices[0] &&
      m.indices[1] <= codePoints.length,
  )
  if (!mediaWithIndices) return

  const [start, end] = mediaWithIndices.indices as [number, number]
  const shortUrl = codePoints.slice(start, end).join('')
  if (!/^https?:\/\/\S+$/i.test(shortUrl)) return

  const expandedUrl =
    (typeof mediaWithIndices.expanded_url === 'string' && mediaWithIndices.expanded_url) ||
    (typeof tweet.legacy?.entities?.media?.[0]?.expanded_url === 'string' &&
      tweet.legacy.entities.media[0].expanded_url) ||
    shortUrl
  const displayUrl = toMediaDisplayUrl(shortUrl)

  // New X strictly clips rendered text to `details.display_text_range`, which excludes the trailing media t.co link.
  if (
    Array.isArray(tweet.details.display_text_range) &&
    typeof tweet.details.display_text_range[0] === 'number' &&
    typeof tweet.details.display_text_range[1] === 'number'
  ) {
    tweet.details.display_text_range = [
      tweet.details.display_text_range[0],
      Math.max(tweet.details.display_text_range[1], end),
    ]
  }

  if (!Array.isArray(tweet.url_entities)) {
    tweet.url_entities = []
  }
  pushUniqueUrlEntity(tweet.url_entities, {
    __typename: 'UrlsEntity',
    display_url: displayUrl,
    expanded_url: expandedUrl,
    indices: [start, end],
    url: shortUrl,
  })

  // For long tweets (`note_tweet`), New X renders `note_tweet.text` instead of `details.full_text`,
  // and `note_tweet.text` does not contain the trailing media t.co URL.
  const noteResult = tweet.note_tweet?.note_tweet_results?.result
  if (
    noteResult &&
    typeof noteResult.text === 'string' &&
    noteResult.text.length > 0 &&
    !noteResult.text.includes(shortUrl)
  ) {
    const baseLen = Array.from(noteResult.text).length
    const sep = /\s$/.test(noteResult.text) ? '' : ' '
    const noteStart = baseLen + sep.length
    const noteEnd = noteStart + Array.from(shortUrl).length
    noteResult.text = `${noteResult.text}${sep}${shortUrl}`
    if (!noteResult.entity_set || typeof noteResult.entity_set !== 'object') {
      noteResult.entity_set = {}
    }
    if (!Array.isArray(noteResult.entity_set.urls)) {
      noteResult.entity_set.urls = []
    }
    pushUniqueUrlEntity(noteResult.entity_set.urls, {
      __typename: 'UrlsEntity',
      display_url: displayUrl,
      expanded_url: expandedUrl,
      indices: [noteStart, noteEnd],
      url: shortUrl,
    })
  }
}

function stripNestedTweetFields(
  obj: AnyRecord,
  visited: WeakSet<object>,
  preservedTweetIds?: ReadonlySet<string>,
): void {
  for (const [key, val] of Object.entries(obj)) {
    if (!val || typeof val !== 'object') continue
    if (/(?:quoted|retweet|repost)/i.test(key)) {
      const inner = (val as AnyRecord).result ?? val
      stripTweetResult(inner, visited, preservedTweetIds)
    }
  }
}

function getRetweetedRestId(tweet: AnyRecord): string | undefined {
  const legacy = tweet.legacy
  if (!legacy || typeof legacy !== 'object') return undefined
  const rt =
    legacy.retweeted_status_results?.result ??
    legacy.retweeted_status_result?.result
  const inner = rt?.tweet ?? rt
  return typeof inner?.rest_id === 'string' ? inner.rest_id : undefined
}

function stripTweetResult(
  result: AnyRecord | undefined,
  visited = new WeakSet<object>(),
  preservedTweetIds?: ReadonlySet<string>,
): void {
  if (!result || typeof result !== 'object') return
  if (visited.has(result)) return
  visited.add(result)

  const tweet = result.tweet ?? result
  if (!tweet || typeof tweet !== 'object') return
  if (tweet !== result) {
    if (visited.has(tweet)) return
    visited.add(tweet)
  }

  const legacy = tweet.legacy
  const restId = typeof tweet.rest_id === 'string' ? tweet.rest_id : undefined
  const retweetedRestId = getRetweetedRestId(tweet)
  const isPreserved = Boolean(
    (restId && preservedTweetIds?.has(restId)) ||
      (retweetedRestId && preservedTweetIds?.has(retweetedRestId)),
  )

  if (!isPreserved) {
    const isRelayTweet =
      'media_entities2' in tweet ||
      'details' in tweet ||
      'card_results' in tweet ||
      'article_results' in tweet

    if (isRelayTweet) {
      preserveRelayMediaShortLink(tweet)
    }

    // Classic X fields (and New X `legacy.retweeted_status_results` plural repost container)
    if (legacy && typeof legacy === 'object') {
      if (legacy.entities && 'media' in legacy.entities) {
        delete legacy.entities.media
      }
      if ('extended_entities' in legacy) {
        delete legacy.extended_entities
      }
    }

    // New X Relay fields: keep `media_entities2` as an empty array so Relay doesn't treat the field as missing
    if (Array.isArray(tweet.media_entities2)) {
      tweet.media_entities2 = []
    }
    if (tweet.details && typeof tweet.details === 'object' && Array.isArray(tweet.details.media_entities2)) {
      tweet.details.media_entities2 = []
    }
    if (tweet.note_tweet?.note_tweet_results?.result?.media) {
      tweet.note_tweet.note_tweet_results.result.media = { inline_media: [] }
    }

    if (tweet.card && !isPollCard(tweet.card)) {
      if (isRelayTweet) {
        tweet.card = null
      } else {
        delete tweet.card
      }
    }
    if (tweet.card_results && !isPollCard(tweet.card_results)) {
      if (isRelayTweet) {
        tweet.card_results = null
      } else {
        delete tweet.card_results
      }
    }

    if (tweet.article) {
      if (isRelayTweet) {
        tweet.article = null
      } else {
        delete tweet.article
      }
    }
    if (tweet.article_results) {
      if (isRelayTweet) {
        tweet.article_results = null
      } else {
        delete tweet.article_results
      }
    }
  }

  // Recursively process any nested quote/repost tweet results regardless of whether the outer tweet was preserved
  if (legacy && typeof legacy === 'object') {
    stripNestedTweetFields(legacy, visited, preservedTweetIds)
  }
  stripNestedTweetFields(tweet, visited, preservedTweetIds)
}
