import { describe, expect, it } from 'vitest'
import HomeTimeline from './assets/HomeTimeline.json'
import HomeLatestTimeline from './assets/HomeLatestTimeline.json'
import {
  collectMediaTweetIds,
  getStatusIdFromPathname,
  getTweetRestIdFromRequestUrl,
  isMatchingTweetDetailPrefetch,
  stripHomeTimelineMedia,
} from './stripTweetMedia'

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v))
}

function collectTweets(data: any): any[] {
  const out: any[] = []
  const visit = (result: any) => {
    if (!result) return
    const tweet = result.tweet ?? result
    if (!tweet || typeof tweet !== 'object') return
    out.push(tweet)
    if (tweet.quoted_status_result?.result) visit(tweet.quoted_status_result.result)
    if (tweet.legacy?.retweeted_status_result?.result) {
      visit(tweet.legacy.retweeted_status_result.result)
    }
  }
  const instructions = data?.data?.home?.home_timeline_urt?.instructions ?? []
  for (const instr of instructions) {
    for (const entry of instr?.entries ?? []) {
      if (entry.content?.entryType === 'TimelineTimelineItem') {
        visit(entry.content.itemContent?.tweet_results?.result)
      } else if (entry.content?.entryType === 'TimelineTimelineModule') {
        for (const item of entry.content?.items ?? []) {
          visit(item?.item?.itemContent?.tweet_results?.result)
        }
      }
    }
  }
  return out
}

describe('stripHomeTimelineMedia', () => {
  it('removes entities.media, extended_entities, and media cards from every tweet', () => {
    const fixture = clone(HomeTimeline)

    const before = collectTweets(fixture)
    expect(before.length).toBeGreaterThan(0)
    expect(
      before.some((t) => t.legacy?.entities?.media || t.legacy?.extended_entities),
    ).toBe(true)
    expect(
      before.some((t) => t.card && !t.card.legacy?.name?.startsWith('poll')),
    ).toBe(true)

    const result = stripHomeTimelineMedia(fixture)
    expect(result).toBe(fixture)

    const after = collectTweets(fixture)
    expect(after.length).toBe(before.length)
    for (const tweet of after) {
      expect(tweet.legacy?.entities?.media).toBeUndefined()
      expect(tweet.legacy?.extended_entities).toBeUndefined()
      if (tweet.card) {
        expect(tweet.card.legacy?.name).toMatch(/^poll/)
      }
      expect(tweet.article).toBeUndefined()
    }
  })

  it('preserves non-media content (text, urls, user mentions)', () => {
    const fixture = clone(HomeTimeline)
    const firstTextTweet = collectTweets(fixture).find(
      (t) => t.legacy?.full_text && !t.legacy?.entities?.media,
    )
    expect(firstTextTweet).toBeDefined()
    const originalText = firstTextTweet!.legacy.full_text
    const originalUrls = firstTextTweet!.legacy.entities?.urls

    stripHomeTimelineMedia(fixture)

    const afterTweets = collectTweets(fixture)
    const sameTweet = afterTweets.find(
      (t) => t.legacy?.full_text === originalText,
    )
    expect(sameTweet).toBeDefined()
    expect(sameTweet!.legacy.entities.urls).toEqual(originalUrls)
    expect(sameTweet!.legacy.entities.hashtags).toBeDefined()
    expect(sameTweet!.legacy.entities.user_mentions).toBeDefined()
  })

  it('strips media from the Following tab (HomeLatestTimeline) too', () => {
    const fixture = clone(HomeLatestTimeline)
    const before = collectTweets(fixture)
    expect(before.length).toBeGreaterThan(0)
    expect(
      before.some((t) => t.legacy?.entities?.media || t.legacy?.extended_entities),
    ).toBe(true)

    stripHomeTimelineMedia(fixture)

    const after = collectTweets(fixture)
    expect(after.length).toBe(before.length)
    for (const tweet of after) {
      expect(tweet.legacy?.entities?.media).toBeUndefined()
      expect(tweet.legacy?.extended_entities).toBeUndefined()
      expect(tweet.article).toBeUndefined()
      if (tweet.card) {
        expect(tweet.card.legacy?.name).toMatch(/^poll/)
      }
    }
  })

  it('is a no-op on unrelated payloads', () => {
    expect(stripHomeTimelineMedia({} as any)).toEqual({})
    expect(stripHomeTimelineMedia({ data: {} } as any)).toEqual({ data: {} })
  })

  it('strips New X Relay media_entities2, card_results, article_results, and quoted_tweet_results', () => {
    const newXPayload: any = {
      data: {
        home_timeline: {
          home_timeline_urt: {
            instructions: [
              {
                __typename: 'TimelineAddEntries',
                entries: [
                  {
                    content: {
                      __typename: 'TimelineTimelineItem',
                      content: {
                        __typename: 'TimelineTweet',
                        tweet_results: {
                          result: {
                            __typename: 'Tweet',
                            details: { full_text: 'New X post with media' },
                            legacy: { entities: { media: [{ expanded_url: 'https://x.com/a/status/1/video/1' }] } },
                            media_entities2: [{ media_key: '3_123' }],
                            card_results: { result: { legacy: { name: 'summary_large_image' } } },
                            article_results: { result: { id: 'a1' } },
                            quoted_tweet_results: {
                              result: {
                                __typename: 'Tweet',
                                media_entities2: [{ media_key: '3_456' }],
                                card_results: { result: { legacy: { name: 'poll2choice_text_only' } } },
                              },
                            },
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
    }

    stripHomeTimelineMedia(newXPayload)
    const tweet =
      newXPayload.data.home_timeline.home_timeline_urt.instructions[0].entries[0].content.content.tweet_results.result
    expect(tweet.media_entities2).toEqual([])
    expect(tweet.legacy.entities.media).toBeUndefined()
    expect(tweet.card_results).toBeNull()
    expect(tweet.article_results).toBeNull()
    expect(tweet.details.full_text).toBe('New X post with media')
    expect(tweet.quoted_tweet_results.result.media_entities2).toEqual([])
    expect(tweet.quoted_tweet_results.result.card_results.result.legacy.name).toBe('poll2choice_text_only')
  })

  it('strips New X Relay reposts (legacy.retweeted_status_results), nested quotes, and TweetResultByRestId', () => {
    const followingPayload: any = {
      data: {
        home: {
          home_timeline_urt: {
            instructions: [
              {
                __typename: 'TimelineAddEntries',
                entries: [
                  {
                    content: {
                      __typename: 'TimelineTimelineItem',
                      content: {
                        __typename: 'TimelineTweet',
                        tweet_results: {
                          result: {
                            __typename: 'Tweet',
                            media_entities2: [{ media_key: '13_1' }],
                            legacy: {
                              retweeted_status_results: {
                                result: {
                                  __typename: 'Tweet',
                                  media_entities2: [{ media_key: '13_1' }],
                                  card: { legacy: { name: 'video_website' } },
                                  quoted_tweet_results: {
                                    result: {
                                      __typename: 'Tweet',
                                      media_entities2: [{ media_key: '3_2' }],
                                      nested_quoted_tweet_results: {
                                        result: {
                                          __typename: 'Tweet',
                                          media_entities2: [{ media_key: '3_3' }],
                                        },
                                      },
                                    },
                                  },
                                },
                              },
                            },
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
    }

    stripHomeTimelineMedia(followingPayload)
    const outer =
      followingPayload.data.home.home_timeline_urt.instructions[0].entries[0].content.content.tweet_results.result
    const repost = outer.legacy.retweeted_status_results.result
    expect(outer.media_entities2).toEqual([])
    expect(repost.media_entities2).toEqual([])
    expect(repost.card).toBeNull()
    expect(repost.quoted_tweet_results.result.media_entities2).toEqual([])
    expect(repost.quoted_tweet_results.result.nested_quoted_tweet_results.result.media_entities2).toEqual([])

    const singleTweetPayload: any = {
      data: {
        tweet_result_by_rest_id: {
          result: {
            __typename: 'Tweet',
            media_entities2: [{ media_key: '3_99' }],
            quoted_tweet_results: {
              result: {
                __typename: 'Tweet',
                media_entities2: [{ media_key: '3_100' }],
              },
            },
          },
        },
      },
    }

    stripHomeTimelineMedia(singleTweetPayload)
    expect(singleTweetPayload.data.tweet_result_by_rest_id.result.media_entities2).toEqual([])
    expect(
      singleTweetPayload.data.tweet_result_by_rest_id.result.quoted_tweet_results.result.media_entities2,
    ).toEqual([])
  })

  it('restores clickable pic.x.com short links in New X Relay tweets including emoji code points, captionless media, and note_tweet', () => {
    const emojiText = 'ai坦克大战\n\n我豆姐怎么开局就被秒了🤣🤣 https://t.co/zD4b3CF17L'
    const emojiChars = Array.from(emojiText)
    const tcoStart = emojiChars.indexOf('h')
    const tcoEnd = emojiChars.length

    const captionlessUrl = 'https://t.co/PureImg01'
    const longDetailsText = 'preview text https://t.co/NoteMedia1'
    const longUrlStart = Array.from('preview text ').length
    const longUrlEnd = Array.from(longDetailsText).length

    const payload: any = {
      data: {
        home: {
          home_timeline_urt: {
            instructions: [
              {
                __typename: 'TimelineAddEntries',
                entries: [
                  {
                    content: {
                      __typename: 'TimelineTimelineItem',
                      itemContent: {
                        tweet_results: {
                          result: {
                            __typename: 'Tweet',
                            rest_id: '1001',
                            details: {
                              full_text: emojiText,
                              display_text_range: [0, tcoStart - 1],
                            },
                            url_entities: [],
                            media_entities2: [
                              {
                                type: 'video',
                                expanded_url: 'https://x.com/u/status/1001/video/1',
                                indices: [tcoStart, tcoEnd],
                              },
                            ],
                          },
                        },
                      },
                    },
                  },
                  {
                    content: {
                      __typename: 'TimelineTimelineItem',
                      itemContent: {
                        tweet_results: {
                          result: {
                            __typename: 'Tweet',
                            rest_id: '1002',
                            details: {
                              full_text: captionlessUrl,
                              display_text_range: [0, 0],
                            },
                            url_entities: [],
                            legacy: {
                              entities: {
                                media: [
                                  {
                                    expanded_url: 'https://x.com/u/status/1002/photo/1',
                                  },
                                ],
                              },
                            },
                            media_entities2: [
                              {
                                type: 'photo',
                                expanded_url: null,
                                indices: [0, captionlessUrl.length],
                              },
                            ],
                          },
                        },
                      },
                    },
                  },
                  {
                    content: {
                      __typename: 'TimelineTimelineItem',
                      itemContent: {
                        tweet_results: {
                          result: {
                            __typename: 'Tweet',
                            rest_id: '1003',
                            details: {
                              full_text: longDetailsText,
                              display_text_range: [0, longUrlStart - 1],
                            },
                            url_entities: [],
                            media_entities2: [
                              {
                                type: 'photo',
                                expanded_url: 'https://x.com/u/status/1003/photo/1',
                                indices: [longUrlStart, longUrlEnd],
                              },
                            ],
                            note_tweet: {
                              note_tweet_results: {
                                result: {
                                  text: 'Full long post body without trailing media link',
                                  entity_set: { urls: [] },
                                },
                              },
                            },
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
    }

    stripHomeTimelineMedia(payload)
    const entries = payload.data.home.home_timeline_urt.instructions[0].entries

    const t1 = entries[0].content.itemContent.tweet_results.result
    expect(t1.media_entities2).toEqual([])
    expect(t1.details.display_text_range).toEqual([0, tcoEnd])
    expect(t1.url_entities).toEqual([
      {
        __typename: 'UrlsEntity',
        display_url: 'pic.x.com/zD4b3CF17L',
        expanded_url: 'https://x.com/u/status/1001/video/1',
        indices: [tcoStart, tcoEnd],
        url: 'https://t.co/zD4b3CF17L',
      },
    ])

    const t2 = entries[1].content.itemContent.tweet_results.result
    expect(t2.media_entities2).toEqual([])
    expect(t2.details.display_text_range).toEqual([0, captionlessUrl.length])
    expect(t2.url_entities).toEqual([
      {
        __typename: 'UrlsEntity',
        display_url: 'pic.x.com/PureImg01',
        expanded_url: 'https://x.com/u/status/1002/photo/1',
        indices: [0, captionlessUrl.length],
        url: captionlessUrl,
      },
    ])

    const t3 = entries[2].content.itemContent.tweet_results.result
    expect(t3.media_entities2).toEqual([])
    const noteRes = t3.note_tweet.note_tweet_results.result
    expect(noteRes.text).toBe(
      'Full long post body without trailing media link https://t.co/NoteMedia1',
    )
    expect(noteRes.entity_set.urls).toEqual([
      {
        __typename: 'UrlsEntity',
        display_url: 'pic.x.com/NoteMedia1',
        expanded_url: 'https://x.com/u/status/1003/photo/1',
        indices: [48, 71],
        url: 'https://t.co/NoteMedia1',
      },
    ])
  })

  it('collects revealed media tweet IDs and preserves them during HomeTimeline/TweetResultByRestId stripping', () => {
    const detailPayload = {
      data: {
        tweet_result_by_rest_id: {
          result: {
            __typename: 'Tweet',
            rest_id: '2001',
            media_entities2: [{ type: 'photo', indices: [5, 28] }],
            quoted_tweet_results: {
              result: {
                __typename: 'Tweet',
                rest_id: '2002',
                media_entities2: [],
                card: { legacy: { name: 'poll2choice_text_only' } },
              },
            },
          },
        },
      },
    }

    const revealed = collectMediaTweetIds(detailPayload)
    expect(revealed.has('2001')).toBe(true)
    expect(revealed.has('2002')).toBe(false)

    // Subsequent TweetResultByRestId prefetch on /home for already-viewed 2001 must keep its media,
    // while an unviewed nested quoted tweet 2003 is still stripped with its short link restored.
    const refetchPayload: any = {
      data: {
        tweet_result_by_rest_id: {
          result: {
            __typename: 'Tweet',
            rest_id: '2001',
            details: { full_text: 'hello https://t.co/KeepMe0001', display_text_range: [0, 5] },
            url_entities: [],
            media_entities2: [
              {
                type: 'photo',
                expanded_url: 'https://x.com/u/status/2001/photo/1',
                indices: [6, 29],
              },
            ],
            quoted_tweet_results: {
              result: {
                __typename: 'Tweet',
                rest_id: '2003',
                details: { full_text: 'quote https://t.co/StripMe001', display_text_range: [0, 5] },
                url_entities: [],
                media_entities2: [
                  {
                    type: 'photo',
                    expanded_url: 'https://x.com/u/status/2003/photo/1',
                    indices: [6, 29],
                  },
                ],
              },
            },
          },
        },
      },
    }

    stripHomeTimelineMedia(refetchPayload, { preservedTweetIds: revealed })
    const outer = refetchPayload.data.tweet_result_by_rest_id.result
    expect(outer.media_entities2).toHaveLength(1)
    expect(outer.details.display_text_range).toEqual([0, 5])
    expect(outer.url_entities).toEqual([])

    const inner = outer.quoted_tweet_results.result
    expect(inner.media_entities2).toEqual([])
    expect(inner.details.display_text_range).toEqual([0, 29])
    expect(inner.url_entities[0].display_url).toBe('pic.x.com/StripMe001')
  })

  it('only treats TweetResultByRestId as matching detail navigation when restId matches current /status/<id>', () => {
    expect(getStatusIdFromPathname('/home')).toBeNull()
    expect(getStatusIdFromPathname('/XiaoMouzOvO')).toBeNull()
    expect(getStatusIdFromPathname('/XiaoMouzOvO/status/2132654253584036023')).toBe(
      '2132654253584036023',
    )
    expect(
      getStatusIdFromPathname('/XiaoMouzOvO/status/2132654253584036023/photo/1'),
    ).toBe('2132654253584036023')

    const reqForB =
      'https://api.x.com/graphql/xBkKE4nKrQakPeV3-kd3Kg/TweetResultByRestId?variables=%7B%22restId%22%3A%22809221418445438976%22%2C%22withFocalTweet%22%3Atrue%7D'
    expect(getTweetRestIdFromRequestUrl(reqForB)).toBe('809221418445438976')

    // Hover preload for tweet B on /home -> not matching
    expect(isMatchingTweetDetailPrefetch(reqForB, '/home')).toBe(false)
    // Hover preload for tweet B finishing AFTER clicking tweet A -> not matching!
    expect(
      isMatchingTweetDetailPrefetch(reqForB, '/XiaoMouzOvO/status/2132654253584036023'),
    ).toBe(false)
    // Clicking tweet B itself -> matching!
    expect(
      isMatchingTweetDetailPrefetch(reqForB, '/maimai_official/status/809221418445438976'),
    ).toBe(true)
    expect(
      isMatchingTweetDetailPrefetch(
        reqForB,
        '/maimai_official/status/809221418445438976/photo/1',
      ),
    ).toBe(true)
  })
})
