import { describe, expect, it } from 'vitest'
import { createTextModeFilterController } from './textModeFilter'

function makeRelayMediaTweet(
  id: string,
  text: string,
  code = `Code${id}`,
  extra: Record<string, any> = {},
) {
  const shortUrl = `https://t.co/${code}`
  const fullText = text ? `${text} ${shortUrl}` : shortUrl
  const chars = Array.from(fullText)
  const start = text ? Array.from(text).length + 1 : 0
  const end = chars.length
  return {
    __typename: 'Tweet',
    rest_id: id,
    details: {
      full_text: fullText,
      display_text_range: [0, text ? Array.from(text).length : 0],
    },
    url_entities: [],
    media_entities2: [
      {
        __typename: 'ApiMediaEntity',
        type: 'photo',
        expanded_url: `https://x.com/user/status/${id}/photo/1`,
        indices: [start, end],
      },
    ],
    ...extra,
  }
}

function makeHomeTimelineResponse(tweets: any[]) {
  return new Response(
    JSON.stringify({
      data: {
        home: {
          home_timeline_urt: {
            instructions: [
              {
                __typename: 'TimelineAddEntries',
                entries: tweets.map((tweet) => ({
                  content: {
                    __typename: 'TimelineTimelineItem',
                    itemContent: {
                      tweet_results: { result: tweet },
                    },
                  },
                })),
              },
            ],
          },
        },
      },
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  )
}

function makeTweetByRestIdUrl(restId: string, omitVariables = false) {
  if (omitVariables) {
    return 'https://api.x.com/graphql/xBkKE4nKrQakPeV3-kd3Kg/TweetResultByRestId'
  }
  const vars = encodeURIComponent(
    JSON.stringify({ restId, withFocalTweet: true }),
  )
  return `https://api.x.com/graphql/xBkKE4nKrQakPeV3-kd3Kg/TweetResultByRestId?variables=${vars}`
}

function makeTweetByRestIdResponse(tweet: any) {
  return new Response(
    JSON.stringify({
      data: {
        tweet_result_by_rest_id: {
          result: tweet,
        },
      },
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  )
}

function makeTweetDetailResponse(focalTweet: any, replies: any[] = []) {
  return new Response(
    JSON.stringify({
      data: {
        tweet_result_by_rest_id: { result: focalTweet },
        threaded_conversation_with_injections_v2: {
          instructions: [
            {
              __typename: 'TimelineAddEntries',
              entries: [
                {
                  content: {
                    __typename: 'TimelineTimelineItem',
                    itemContent: { tweet_results: { result: focalTweet } },
                  },
                },
                ...replies.map((reply) => ({
                  content: {
                    __typename: 'TimelineTimelineItem',
                    itemContent: { tweet_results: { result: reply } },
                  },
                })),
              ],
            },
          ],
        },
      },
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  )
}

describe('createTextModeFilterController — edge-case matrix', () => {
  it('strips HomeTimeline and HomeLatestTimelineQuery and restores pic.x.com short links', async () => {
    const controller = createTextModeFilterController()
    let pathname = '/home'
    const isEnabled = async () => true

    for (const url of [
      'https://api.x.com/graphql/p6Si3tN_kmcdVtGikgkD0w/HomeTimeline',
      'https://api.x.com/graphql/feyPLoA__3HzgHM6C5Iqeg/HomeLatestTimelineQuery',
    ]) {
      const res = await controller.handleResponse({
        requestUrl: url,
        response: makeHomeTimelineResponse([
          makeRelayMediaTweet('101', 'Hello 👋'),
          makeRelayMediaTweet('102', ''),
        ]),
        getPagePathname: () => pathname,
        isEnabled,
      })
      const json = await res.json()
      const entries = json.data.home.home_timeline_urt.instructions[0].entries
      const t1 = entries[0].content.itemContent.tweet_results.result
      const t2 = entries[1].content.itemContent.tweet_results.result

      expect(t1.media_entities2).toEqual([])
      expect(t1.url_entities[0].display_url).toBe('pic.x.com/Code101')
      expect(t1.details.display_text_range[1]).toBe(Array.from(t1.details.full_text).length)

      expect(t2.media_entities2).toEqual([])
      expect(t2.url_entities[0].display_url).toBe('pic.x.com/Code102')
      expect(t2.details.display_text_range).toEqual([0, t2.details.full_text.length])
      expect(controller.revealedTweetIds.size).toBe(0)
    }
  })

  it('strips hover TweetResultByRestId prefetches on /home without recording them as revealed', async () => {
    const controller = createTextModeFilterController()
    const res = await controller.handleResponse({
      requestUrl: makeTweetByRestIdUrl('201'),
      response: makeTweetByRestIdResponse(makeRelayMediaTweet('201', 'Hover me')),
      getPagePathname: () => '/home',
      isEnabled: async () => true,
    })
    const json = await res.json()
    const tweet = json.data.tweet_result_by_rest_id.result
    expect(tweet.media_entities2).toEqual([])
    expect(tweet.url_entities[0].display_url).toBe('pic.x.com/Code201')
    expect(controller.revealedTweetIds.has('201')).toBe(false)
  })

  it('RACE: hovering tweet B on /home then clicking tweet A / profile / notifications still strips stray TweetResultByRestId(B)', async () => {
    const destinations = [
      '/XiaoMouzOvO/status/999001',
      '/XiaoMouzOvO',
      '/notifications',
      '/i/bookmarks',
      '/search',
    ]

    for (const destPath of destinations) {
      const controller = createTextModeFilterController()
      // Tweet B's hover preload resolves AFTER location.pathname already changed to destPath
      const res = await controller.handleResponse({
        requestUrl: makeTweetByRestIdUrl('809221418445438976'),
        response: makeTweetByRestIdResponse(
          makeRelayMediaTweet('809221418445438976', 'Quoted maimai tweet'),
        ),
        getPagePathname: () => destPath,
        isEnabled: async () => true,
      })
      const json = await res.json()
      const tweet = json.data.tweet_result_by_rest_id.result
      expect(tweet.media_entities2).toEqual([])
      expect(tweet.url_entities[0].display_url).toBe('pic.x.com/Code809221418445438976')
      expect(controller.revealedTweetIds.has('809221418445438976')).toBe(false)
    }
  })

  it('RACE: clicking into tweet A allows matching TweetResultByRestId(A) — including POST without query vars', async () => {
    const controller = createTextModeFilterController()
    const res = await controller.handleResponse({
      requestUrl: makeTweetByRestIdUrl('301', true),
      response: makeTweetByRestIdResponse(makeRelayMediaTweet('301', 'Focal post')),
      getPagePathname: () => '/alice/status/301',
      isEnabled: async () => true,
    })
    const json = await res.json()
    const tweet = json.data.tweet_result_by_rest_id.result
    expect(tweet.media_entities2).toHaveLength(1)
    expect(tweet.url_entities).toEqual([])
    expect(controller.revealedTweetIds.has('301')).toBe(true)
  })

  it('preserves viewed media across returning to /home, tab return TweetResultByRestId, and HomeTimeline pagination', async () => {
    const controller = createTextModeFilterController()
    let pathname = '/alice/status/401'
    const isEnabled = async () => true

    // 1. User opens TweetDetail for 401 (which has media)
    await controller.handleResponse({
      requestUrl:
        'https://api.x.com/graphql/pEDMsZIivF0PKsTlGyQhDw/TweetDetail?variables=%7B%22focalTweetId%22%3A%22401%22%7D',
      response: makeTweetDetailResponse(makeRelayMediaTweet('401', 'Viewed post')),
      getPagePathname: () => pathname,
      isEnabled,
    })
    expect(controller.revealedTweetIds.has('401')).toBe(true)

    // 2. User returns to /home; returning to tab triggers TweetResultByRestId(401)
    pathname = '/home'
    const refetchRes = await controller.handleResponse({
      requestUrl: makeTweetByRestIdUrl('401'),
      response: makeTweetByRestIdResponse(makeRelayMediaTweet('401', 'Viewed post')),
      getPagePathname: () => pathname,
      isEnabled,
    })
    const refetchJson = await refetchRes.json()
    expect(refetchJson.data.tweet_result_by_rest_id.result.media_entities2).toHaveLength(1)
    expect(refetchJson.data.tweet_result_by_rest_id.result.url_entities).toEqual([])

    // 3. Subsequent HomeTimeline contains both viewed 401 and unviewed 402
    const timelineRes = await controller.handleResponse({
      requestUrl: 'https://api.x.com/graphql/p6Si3tN_kmcdVtGikgkD0w/HomeTimeline',
      response: makeHomeTimelineResponse([
        makeRelayMediaTweet('401', 'Viewed post'),
        makeRelayMediaTweet('402', 'Unviewed post'),
      ]),
      getPagePathname: () => pathname,
      isEnabled,
    })
    const timelineJson = await timelineRes.json()
    const entries = timelineJson.data.home.home_timeline_urt.instructions[0].entries
    const t401 = entries[0].content.itemContent.tweet_results.result
    const t402 = entries[1].content.itemContent.tweet_results.result
    expect(t401.media_entities2).toHaveLength(1)
    expect(t402.media_entities2).toEqual([])
    expect(t402.url_entities[0].display_url).toBe('pic.x.com/Code402')
  })

  it('handles quoted tweets and reposts independently based on which tweet ID was revealed', async () => {
    const controller = createTextModeFilterController()
    const isEnabled = async () => true

    // User opens original tweet 502 (without opening outer quoting tweet 501 or repost wrapper 503)
    await controller.handleResponse({
      requestUrl: 'https://api.x.com/graphql/pEDMsZIivF0PKsTlGyQhDw/TweetDetail',
      response: makeTweetDetailResponse(makeRelayMediaTweet('502', 'Original media tweet')),
      getPagePathname: () => '/bob/status/502',
      isEnabled,
    })

    // Back on /home:
    // - 501 (unviewed, has media) quotes 502 (viewed, has media) -> 501 stripped, 502 preserved
    // - 503 (repost wrapper duplicating media_entities2) reposts 502 (viewed) -> both preserved
    const timelineRes = await controller.handleResponse({
      requestUrl: 'https://api.x.com/graphql/p6Si3tN_kmcdVtGikgkD0w/HomeTimeline',
      response: makeHomeTimelineResponse([
        makeRelayMediaTweet('501', 'Quoting 502', 'Outer501', {
          quoted_tweet_results: {
            result: makeRelayMediaTweet('502', 'Original media tweet'),
          },
        }),
        makeRelayMediaTweet('503', 'RT @bob: Original', 'OuterRT503', {
          legacy: {
            retweeted_status_results: {
              result: makeRelayMediaTweet('502', 'Original media tweet'),
            },
          },
        }),
      ]),
      getPagePathname: () => '/home',
      isEnabled,
    })

    const json = await timelineRes.json()
    const entries = json.data.home.home_timeline_urt.instructions[0].entries
    const quoting = entries[0].content.itemContent.tweet_results.result
    const repost = entries[1].content.itemContent.tweet_results.result

    expect(quoting.media_entities2).toEqual([])
    expect(quoting.url_entities[0].display_url).toBe('pic.x.com/Outer501')
    expect(quoting.quoted_tweet_results.result.media_entities2).toHaveLength(1)

    expect(repost.media_entities2).toHaveLength(1)
    expect(repost.legacy.retweeted_status_results.result.media_entities2).toHaveLength(1)
  })

  it('handles TimelineAddToModule (moduleItems) and TweetWithVisibilityResults wrappers', async () => {
    const controller = createTextModeFilterController()
    const res = await controller.handleResponse({
      requestUrl: 'https://api.x.com/graphql/p6Si3tN_kmcdVtGikgkD0w/HomeTimeline',
      response: new Response(
        JSON.stringify({
          data: {
            home: {
              home_timeline_urt: {
                instructions: [
                  {
                    __typename: 'TimelineAddToModule',
                    moduleItems: [
                      {
                        item: {
                          itemContent: {
                            tweet_results: {
                              result: {
                                __typename: 'TweetWithVisibilityResults',
                                tweet: makeRelayMediaTweet('601', 'Module reply'),
                              },
                            },
                          },
                        },
                      },
                    ],
                  },
                ],
              },
            },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
      getPagePathname: () => '/home',
      isEnabled: async () => true,
    })

    const json = await res.json()
    const tweet =
      json.data.home.home_timeline_urt.instructions[0].moduleItems[0].item.itemContent
        .tweet_results.result.tweet
    expect(tweet.media_entities2).toEqual([])
    expect(tweet.url_entities[0].display_url).toBe('pic.x.com/Code601')
  })

  it('handles off-home timelines (Profile / Bookmarks / Notifications) and preserves their media on /home without leaking on /home hover', async () => {
    const controller = createTextModeFilterController()
    const isEnabled = async () => true

    // User visits profile /alice and views tweet 701 with media
    await controller.handleResponse({
      requestUrl: 'https://api.x.com/graphql/DuVHXQqbaSoe8FHpM-LMOA/UserOriginalsTimeline',
      response: new Response(
        JSON.stringify({
          data: {
            user: {
              result: {
                timeline: {
                  timeline: {
                    instructions: [
                      {
                        entries: [
                          {
                            content: {
                              __typename: 'TimelineTimelineItem',
                              itemContent: {
                                tweet_results: {
                                  result: makeRelayMediaTweet('701', 'Profile pic'),
                                },
                              },
                            },
                          },
                        ],
                      },
                    ],
                  },
                },
              },
            },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
      getPagePathname: () => '/alice',
      isEnabled,
    })
    expect(controller.revealedTweetIds.has('701')).toBe(true)

    // Hovering 701 on /home or profile keeps its media; hovering unviewed 702 strips it
    const r701 = await controller.handleResponse({
      requestUrl: makeTweetByRestIdUrl('701'),
      response: makeTweetByRestIdResponse(makeRelayMediaTweet('701', 'Profile pic')),
      getPagePathname: () => '/home',
      isEnabled,
    })
    expect((await r701.json()).data.tweet_result_by_rest_id.result.media_entities2).toHaveLength(1)

    const r702 = await controller.handleResponse({
      requestUrl: makeTweetByRestIdUrl('702'),
      response: makeTweetByRestIdResponse(makeRelayMediaTweet('702', 'Never viewed')),
      getPagePathname: () => '/home',
      isEnabled,
    })
    expect((await r702.json()).data.tweet_result_by_rest_id.result.media_entities2).toEqual([])
  })

  it('respects dynamic textMode toggling and safely passes through non-JSON / error / non-GraphQL responses', async () => {
    const controller = createTextModeFilterController()
    let enabled = false

    // Disabled -> HomeTimeline passes through untouched
    const raw1 = await controller.handleResponse({
      requestUrl: 'https://api.x.com/graphql/p6Si3tN_kmcdVtGikgkD0w/HomeTimeline',
      response: makeHomeTimelineResponse([makeRelayMediaTweet('801', 'Media kept')]),
      getPagePathname: () => '/home',
      isEnabled: async () => enabled,
    })
    expect(
      (await raw1.json()).data.home.home_timeline_urt.instructions[0].entries[0].content
        .itemContent.tweet_results.result.media_entities2,
    ).toHaveLength(1)

    // Enabled -> HomeTimeline is stripped
    enabled = true
    const stripped = await controller.handleResponse({
      requestUrl: 'https://api.x.com/graphql/p6Si3tN_kmcdVtGikgkD0w/HomeTimeline',
      response: makeHomeTimelineResponse([makeRelayMediaTweet('801', 'Media stripped')]),
      getPagePathname: () => '/home',
      isEnabled: async () => enabled,
    })
    expect(
      (await stripped.json()).data.home.home_timeline_urt.instructions[0].entries[0].content
        .itemContent.tweet_results.result.media_entities2,
    ).toEqual([])

    // Non-JSON / 500 error responses pass through without throwing
    const errRes = new Response('Internal Server Error', {
      status: 500,
      headers: { 'content-type': 'text/plain' },
    })
    const handledErr = await controller.handleResponse({
      requestUrl: 'https://api.x.com/graphql/p6Si3tN_kmcdVtGikgkD0w/HomeTimeline',
      response: errRes,
      getPagePathname: () => '/home',
      isEnabled: async () => true,
    })
    expect(handledErr).toBe(errRes)
  })
})
