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
      requestPathname: '/home',
      getPagePathname: () => '/home',
      isEnabled: async () => true,
    })
    const json = await res.json()
    const tweet = json.data.tweet_result_by_rest_id.result
    expect(tweet.media_entities2).toEqual([])
    expect(tweet.url_entities[0].display_url).toBe('pic.x.com/Code201')
    expect(controller.revealedTweetIds.has('201')).toBe(false)
  })

  it('RACE: hovering tweet B on /home (or /) then clicking tweet A / profile / notifications still strips stray TweetResultByRestId(B)', async () => {
    const destinations = [
      '/XiaoMouzOvO/status/999001',
      '/XiaoMouzOvO',
      '/notifications',
      '/i/bookmarks',
      '/search',
    ]

    for (const originPath of ['/home', '/']) {
      for (const destPath of destinations) {
        const controller = createTextModeFilterController()
        // Tweet B's hover preload started on /home and resolves AFTER location.pathname changed to destPath
        const res = await controller.handleResponse({
          requestUrl: makeTweetByRestIdUrl('809221418445438976'),
          response: makeTweetByRestIdResponse(
            makeRelayMediaTweet('809221418445438976', 'Quoted maimai tweet'),
          ),
          requestPathname: originPath,
          getPagePathname: () => destPath,
          isEnabled: async () => true,
        })
        const json = await res.json()
        const tweet = json.data.tweet_result_by_rest_id.result
        expect(tweet.media_entities2).toEqual([])
        expect(tweet.url_entities[0].display_url).toBe('pic.x.com/Code809221418445438976')
        expect(controller.revealedTweetIds.has('809221418445438976')).toBe(false)
      }
    }
  })

  it('RACE: clicking into tweet A from /home allows matching TweetResultByRestId(A) — including POST without query vars', async () => {
    const controller = createTextModeFilterController()
    const res = await controller.handleResponse({
      requestUrl: makeTweetByRestIdUrl('301', true),
      response: makeTweetByRestIdResponse(makeRelayMediaTweet('301', 'Focal post')),
      requestPathname: '/home',
      getPagePathname: () => '/alice/status/301',
      isEnabled: async () => true,
    })
    const json = await res.json()
    const tweet = json.data.tweet_result_by_rest_id.result
    expect(tweet.media_entities2).toHaveLength(1)
    expect(tweet.url_entities).toEqual([])
    expect(controller.revealedTweetIds.has('301')).toBe(true)
  })

  it('keeps reply images intact when hovering replies on an SSR-hydrated tweet detail page', async () => {
    const controller = createTextModeFilterController()
    const detailPath = '/poteto/status/2126754224843473374'
    const replyWithQuote = makeRelayMediaTweet('2126772887411704180', 'Reply with photo', 'ReplyImg', {
      quoted_tweet_results: {
        result: makeRelayMediaTweet('2126772887411709999', 'Quoted photo', 'QuotedImg'),
      },
    })
    const originalRes = makeTweetByRestIdResponse(replyWithQuote)

    // Direct load/reload: revealedTweetIds is empty because SSR did not issue TweetDetail
    expect(controller.revealedTweetIds.size).toBe(0)

    const res = await controller.handleResponse({
      requestUrl: makeTweetByRestIdUrl('2126772887411704180'),
      response: originalRes,
      requestPathname: detailPath,
      getPagePathname: () => detailPath,
      isEnabled: async () => true,
    })

    expect(res).toBe(originalRes)
    const json = await res.json()
    const tweet = json.data.tweet_result_by_rest_id.result
    expect(tweet.media_entities2).toHaveLength(1)
    expect(tweet.url_entities).toEqual([])
    expect(tweet.quoted_tweet_results.result.media_entities2).toHaveLength(1)
    expect(controller.revealedTweetIds.has('2126772887411704180')).toBe(true)
    expect(controller.revealedTweetIds.has('2126772887411709999')).toBe(true)
  })

  it('allows TweetResultByRestId hover prefetches initiated and resolved on non-/home pages and remembers their media', async () => {
    const nonHomePages = ['/alice', '/notifications', '/i/bookmarks', '/search']

    for (const [idx, pagePath] of nonHomePages.entries()) {
      const controller = createTextModeFilterController()
      const tweetId = `91000${idx}`
      const originalRes = makeTweetByRestIdResponse(makeRelayMediaTweet(tweetId, 'Off-home media'))

      const res = await controller.handleResponse({
        requestUrl: makeTweetByRestIdUrl(tweetId),
        response: originalRes,
        requestPathname: pagePath,
        getPagePathname: () => pagePath,
        isEnabled: async () => true,
      })

      expect(res).toBe(originalRes)
      expect((await res.json()).data.tweet_result_by_rest_id.result.media_entities2).toHaveLength(1)
      expect(controller.revealedTweetIds.has(tweetId)).toBe(true)

      // Returning to /home preserves that already-viewed media
      const homeRes = await controller.handleResponse({
        requestUrl: 'https://api.x.com/graphql/p6Si3tN_kmcdVtGikgkD0w/HomeTimeline',
        response: makeHomeTimelineResponse([makeRelayMediaTweet(tweetId, 'Off-home media')]),
        requestPathname: '/home',
        getPagePathname: () => '/home',
        isEnabled: async () => true,
      })
      const homeTweet =
        (await homeRes.json()).data.home.home_timeline_urt.instructions[0].entries[0].content
          .itemContent.tweet_results.result
      expect(homeTweet.media_entities2).toHaveLength(1)
    }
  })

  it('RACE: hovering an unrevealed tweet on a non-/home page then navigating back to /home before resolution still strips it', async () => {
    const controller = createTextModeFilterController()
    const res = await controller.handleResponse({
      requestUrl: makeTweetByRestIdUrl('920001'),
      response: makeTweetByRestIdResponse(makeRelayMediaTweet('920001', 'Resolved on home')),
      requestPathname: '/poteto/status/2126754224843473374',
      getPagePathname: () => '/home',
      isEnabled: async () => true,
    })

    const json = await res.json()
    const tweet = json.data.tweet_result_by_rest_id.result
    expect(tweet.media_entities2).toEqual([])
    expect(tweet.url_entities[0].display_url).toBe('pic.x.com/Code920001')
    expect(controller.revealedTweetIds.has('920001')).toBe(false)
  })

  it('RACE: route switches away from /home while config check is awaiting still strips /home-originated hover prefetch', async () => {
    const controller = createTextModeFilterController()
    let currentPathname = '/home'

    const res = await controller.handleResponse({
      requestUrl: makeTweetByRestIdUrl('930001'),
      response: makeTweetByRestIdResponse(makeRelayMediaTweet('930001', 'Home hover in flight')),
      requestPathname: '/home',
      getPagePathname: () => currentPathname,
      isEnabled: async () => {
        currentPathname = '/poteto/status/2126754224843473374'
        return true
      },
    })

    const json = await res.json()
    const tweet = json.data.tweet_result_by_rest_id.result
    expect(tweet.media_entities2).toEqual([])
    expect(tweet.url_entities[0].display_url).toBe('pic.x.com/Code930001')
    expect(controller.revealedTweetIds.has('930001')).toBe(false)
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

  it('preserves a newly posted media tweet on /home across HomeTimeline, HomeLatestTimelineQuery, and TweetResultByRestId refetches', async () => {
    const controller = createTextModeFilterController()
    const isEnabled = async () => true
    const createdTweet = makeRelayMediaTweet('950001', 'Fresh post with photo', 'ZPt2rGz7dk')
    const createRes = new Response(
      JSON.stringify({
        data: {
          create_tweet: {
            tweet_results: {
              rest_id: '950001',
              result: createdTweet,
            },
          },
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )

    // 1. User posts a tweet with an image directly from the /home composer
    const handledCreate = await controller.handleResponse({
      requestUrl: 'https://api.x.com/graphql/YXGbXa3S51HkZ2icHEo4yQ/CreateTweet',
      response: createRes,
      requestPathname: '/home',
      getPagePathname: () => '/home',
      isEnabled,
    })
    expect(handledCreate).toBe(createRes)
    expect(controller.revealedTweetIds.has('950001')).toBe(true)

    // 2. Returning to tab / foreground poll triggers HomeTimeline containing both the new post and another unviewed post
    const homeRes = await controller.handleResponse({
      requestUrl: 'https://api.x.com/graphql/2c6tmlXp4P7qsDigv9x-cQ/HomeTimeline',
      response: makeHomeTimelineResponse([
        makeRelayMediaTweet('950001', 'Fresh post with photo', 'ZPt2rGz7dk'),
        makeRelayMediaTweet('950002', 'Other feed post', 'Other950002'),
      ]),
      requestPathname: '/home',
      getPagePathname: () => '/home',
      isEnabled,
    })
    const homeEntries = (await homeRes.json()).data.home.home_timeline_urt.instructions[0].entries
    const ownInHome = homeEntries[0].content.itemContent.tweet_results.result
    const otherInHome = homeEntries[1].content.itemContent.tweet_results.result
    expect(ownInHome.media_entities2).toHaveLength(1)
    expect(ownInHome.url_entities).toEqual([])
    expect(otherInHome.media_entities2).toEqual([])
    expect(otherInHome.url_entities[0].display_url).toBe('pic.x.com/Other950002')

    // 3. Switching to Following (HomeLatestTimelineQuery) also preserves the newly posted tweet
    const latestRes = await controller.handleResponse({
      requestUrl: 'https://api.x.com/graphql/npRVtzkWXZcJd8ynGJ61-A/HomeLatestTimelineQuery',
      response: makeHomeTimelineResponse([
        makeRelayMediaTweet('950001', 'Fresh post with photo', 'ZPt2rGz7dk'),
      ]),
      requestPathname: '/home',
      getPagePathname: () => '/home',
      isEnabled,
    })
    const ownInLatest =
      (await latestRes.json()).data.home.home_timeline_urt.instructions[0].entries[0].content
        .itemContent.tweet_results.result
    expect(ownInLatest.media_entities2).toHaveLength(1)

    // 4. Hovering the newly posted tweet on /home (TweetResultByRestId) keeps its image intact
    const hoverRes = await controller.handleResponse({
      requestUrl: makeTweetByRestIdUrl('950001'),
      response: makeTweetByRestIdResponse(
        makeRelayMediaTweet('950001', 'Fresh post with photo', 'ZPt2rGz7dk'),
      ),
      requestPathname: '/home',
      getPagePathname: () => '/home',
      isEnabled,
    })
    const ownInHover = (await hoverRes.json()).data.tweet_result_by_rest_id.result
    expect(ownInHover.media_entities2).toHaveLength(1)
    expect(ownInHover.url_entities).toEqual([])
  })

  it('preserves long-tweet creation mutations (createTweetNoteTweetMutation / CreateNoteTweet) and /compose/post return-to-home races', async () => {
    const controller = createTextModeFilterController()
    const isEnabled = async () => true

    // New X long-tweet mutation with TweetWithVisibilityResults wrapper
    const noteRes = new Response(
      JSON.stringify({
        data: {
          notetweet_create: {
            tweet_results: {
              result: {
                __typename: 'TweetWithVisibilityResults',
                tweet: makeRelayMediaTweet('960001', 'Long note tweet', 'Note960001'),
              },
            },
          },
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )
    await controller.handleResponse({
      requestUrl: 'https://api.x.com/graphql/abc123/createTweetNoteTweetMutation',
      response: noteRes,
      requestPathname: '/home',
      getPagePathname: () => '/home',
      isEnabled,
    })
    expect(controller.revealedTweetIds.has('960001')).toBe(true)

    // Classic X CreateNoteTweet with tweet_results.rest_id fallback
    const classicNoteRes = new Response(
      JSON.stringify({
        data: {
          notetweet_create: {
            tweet_results: {
              rest_id: '960003',
              result: { __typename: 'Tweet' },
            },
          },
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )
    await controller.handleResponse({
      requestUrl: 'https://x.com/i/api/graphql/xyz789/CreateNoteTweet',
      response: classicNoteRes,
      requestPathname: '/home',
      getPagePathname: () => '/home',
      isEnabled,
    })
    expect(controller.revealedTweetIds.has('960003')).toBe(true)

    // Modal /compose/post closes back to /home before CreateTweet resolves, and card is enriched later
    let currentPathname = '/compose/post'
    const modalRes = new Response(
      JSON.stringify({
        data: {
          create_tweet: {
            tweet_results: {
              result: {
                __typename: 'Tweet',
                rest_id: '960002',
                details: { full_text: 'Check this link https://t.co/Card960002', display_text_range: [0, 39] },
                media_entities2: [],
                card_results: null,
              },
            },
          },
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )
    await controller.handleResponse({
      requestUrl: 'https://api.x.com/graphql/YXGbXa3S51HkZ2icHEo4yQ/CreateTweet',
      response: modalRes,
      requestPathname: '/compose/post',
      getPagePathname: () => currentPathname,
      isEnabled: async () => {
        currentPathname = '/home'
        return isEnabled()
      },
    })
    expect(controller.revealedTweetIds.has('960002')).toBe(true)

    // Later HomeTimeline returns 960002 with an enriched card_results -> preserved
    const enrichedHomeRes = await controller.handleResponse({
      requestUrl: 'https://api.x.com/graphql/2c6tmlXp4P7qsDigv9x-cQ/HomeTimeline',
      response: makeHomeTimelineResponse([
        {
          __typename: 'Tweet',
          rest_id: '960002',
          details: { full_text: 'Check this link https://t.co/Card960002', display_text_range: [0, 39] },
          media_entities2: [],
          card_results: { result: { legacy: { name: 'summary_large_image' } } },
        },
      ]),
      requestPathname: '/home',
      getPagePathname: () => '/home',
      isEnabled,
    })
    const enrichedTweet =
      (await enrichedHomeRes.json()).data.home.home_timeline_urt.instructions[0].entries[0].content
        .itemContent.tweet_results.result
    expect(enrichedTweet.card_results).toEqual({
      result: { legacy: { name: 'summary_large_image' } },
    })
  })
})
