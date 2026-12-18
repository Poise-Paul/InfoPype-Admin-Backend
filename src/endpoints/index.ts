import { sql } from '@payloadcms/db-postgres'
import type { Endpoint, PayloadRequest } from 'payload'

import { can, getPermissions } from '../access/permissions'
import { pingNewsSite } from '../hooks/revalidate'
import {
  bumpAdCounter,
  editionParam,
  getBreaking,
  getTopStories,
  getTrending,
  lagosDay,
  publishDueStories,
  rawDb,
  recalculateTrending,
  recordView,
} from '../lib/feeds'
import {
  CommentError,
  cleanUpLogins,
  listComments,
  postComment,
  publicName,
  readerFrom,
  reportComment,
  startLogin,
  toggleLike,
  verifyLogin,
} from '../lib/comments'
import { confirm as confirmSubscriber, normaliseEmail, subscribe, unsubscribe } from '../lib/newsletter'
import { getPublicStory, listPublicStories } from '../lib/publicStories'
import { getReactions, react, reactionTotals, ReactionError } from '../lib/reactions'

const BOT_UA = /bot|crawl|spider|slurp|facebookexternalhit|preview|monitor|headless|lighthouse/i

const json = (data: unknown, init: ResponseInit & { cache?: string } = {}) => {
  const headers = new Headers(init.headers)
  if (init.cache) headers.set('Cache-Control', init.cache)
  return Response.json(data, { ...init, headers })
}

async function readBody(req: PayloadRequest): Promise<Record<string, any>> {
  try {
    return req.json ? await req.json() : {}
  } catch {
    return {}
  }
}

const isCron = (req: PayloadRequest) => {
  const secret = process.env.CRON_SECRET
  return !!secret && req.headers.get('x-cron-secret') === secret
}

/** Runs a comments handler: expected problems become a friendly message, anything else a 500. */
async function commentsRoute(run: () => Promise<Response>, req: PayloadRequest) {
  try {
    return await run()
  } catch (err) {
    if (err instanceof CommentError) return json({ ok: false, message: err.message }, { status: err.status })
    req.payload.logger.error({ err }, 'Comments request failed')
    return json({ ok: false, message: 'Something went wrong. Please try again.' }, { status: 500 })
  }
}

async function signedIn(req: PayloadRequest) {
  const reader = await readerFrom(req.payload, req.headers.get('authorization'))
  if (!reader) throw new CommentError('Please sign in to comment.', 401)
  return reader
}

/**
 * Cloudflare Turnstile ("I'm human" check) on the sign-in form. Only enforced once
 * TURNSTILE_SECRET_KEY is set; the news site then needs NEXT_PUBLIC_TURNSTILE_SITE_KEY too.
 */
async function turnstileOK(token: unknown, req: PayloadRequest) {
  const secret = process.env.TURNSTILE_SECRET_KEY
  if (!secret) return true
  if (typeof token !== 'string' || !token || token.length > 2048) return false
  try {
    const form = new URLSearchParams({ secret, response: token })
    const ip = req.headers.get('x-reader-ip')
    if (ip) form.set('remoteip', ip)
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(8000),
    })
    const data = (await res.json()) as { success?: boolean }
    return data.success === true
  } catch (err) {
    req.payload.logger.error({ err }, 'Turnstile check failed')
    return false
  }
}

export const endpoints: Endpoint[] = [
  // ---------- Public feeds for the news site ----------
  {
    path: '/feeds/breaking',
    method: 'get',
    handler: async (req) =>
      json({ posts: await getBreaking(req.payload, editionParam(req.url)) }, { cache: 'public, s-maxage=30, stale-while-revalidate=120' }),
  },
  {
    path: '/feeds/top-stories',
    method: 'get',
    handler: async (req) =>
      json({ posts: await getTopStories(req.payload, editionParam(req.url)) }, { cache: 'public, s-maxage=30, stale-while-revalidate=120' }),
  },
  {
    path: '/feeds/trending',
    method: 'get',
    handler: async (req) =>
      json(await getTrending(req.payload, editionParam(req.url)), { cache: 'public, s-maxage=120, stale-while-revalidate=600' }),
  },
  {
    path: '/navigation',
    method: 'get',
    handler: async (req) => {
      const cats = await req.payload.find({
        collection: 'categories',
        sort: 'order',
        limit: 100,
        depth: 0,
        overrideAccess: true,
      })
      const pick = (menu: string) =>
        cats.docs.filter((c) => c.menu === menu).map((c) => ({ id: c.id, name: c.name, slug: c.slug }))
      return json({ main: pick('main'), more: pick('more') }, { cache: 'public, s-maxage=300' })
    },
  },

  // ---------- Public story reads for the news site (published stories only, author name only) ----------
  {
    path: '/public/story/:slug',
    method: 'get',
    handler: async (req) => {
      const slug = String(req.routeParams?.slug ?? '')
      if (!/^[a-z0-9-]{1,200}$/.test(slug)) return json({ error: 'Not found' }, { status: 404 })
      const story = await getPublicStory(req.payload, slug)
      if (!story) return json({ error: 'Not found' }, { status: 404 })
      return json({ story }, { cache: 'public, s-maxage=30, stale-while-revalidate=120' })
    },
  },
  {
    path: '/public/stories',
    method: 'get',
    handler: async (req) => {
      const sp = new URL(req.url ?? '', 'http://x').searchParams
      const num = (k: string) => {
        const n = Number.parseInt(sp.get(k) ?? '', 10)
        return Number.isFinite(n) && n > 0 ? n : undefined
      }
      const list = await listPublicStories(req.payload, {
        section: num('section'),
        tag: num('tag'),
        exclude: num('exclude'),
        q: (sp.get('q') ?? '').trim() || undefined,
        page: num('page'),
        limit: num('limit'),
        sort: sp.get('sort') === 'popular' ? 'popular' : 'latest',
        edition: editionParam(req.url),
      })
      return json(list, { cache: 'public, s-maxage=30, stale-while-revalidate=120' })
    },
  },

  // ---------- The Daily Pype newsletter (called by the news site) ----------
  {
    path: '/newsletter/subscribe',
    method: 'post',
    handler: async (req) => {
      const body = await readBody(req)
      // Hidden "website" field: people never fill it in, form-filling bots do. Pretend it worked.
      if (body.website) return json({ ok: true })
      const email = normaliseEmail(body.email)
      if (!email) return json({ ok: false, message: 'Please enter a valid email address.' }, { status: 400 })
      const source = String(body.source ?? 'site').replace(/[^a-z0-9-]/gi, '').slice(0, 30) || 'site'
      try {
        await subscribe(req.payload, email, source)
      } catch (err) {
        req.payload.logger.error({ err }, 'Newsletter sign-up failed')
        return json({ ok: false, message: 'Something went wrong. Please try again.' }, { status: 500 })
      }
      // Same answer whether or not the address was already on the list.
      return json({ ok: true, message: 'Almost done — check your inbox and tap the link to confirm.' })
    },
  },
  {
    path: '/newsletter/confirm',
    method: 'post',
    handler: async (req) => {
      const body = await readBody(req)
      const ok = await confirmSubscriber(req.payload, String(body.token ?? ''))
      return json({ ok }, { status: ok ? 200 : 400 })
    },
  },
  {
    path: '/newsletter/unsubscribe',
    method: 'post',
    handler: async (req) => {
      const body = await readBody(req)
      const ok = await unsubscribe(req.payload, String(body.token ?? ''))
      return json({ ok }, { status: ok ? 200 : 400 })
    },
  },

  // ---------- Story reactions (called by the news site, which sends the reader's device id from its cookie) ----------
  {
    path: '/public/reactions',
    method: 'get',
    handler: async (req) => {
      try {
        const url = new URL(req.url ?? 'http://x')
        const data = await getReactions(req.payload, url.searchParams.get('story'), req.headers.get('x-device-id'))
        return json(data, { cache: 'private, no-store' })
      } catch (err) {
        if (err instanceof ReactionError) return json({ ok: false, message: err.message }, { status: err.status })
        req.payload.logger.error({ err }, 'Reactions read failed')
        return json({ ok: false, message: 'Something went wrong.' }, { status: 500 })
      }
    },
  },
  {
    path: '/public/reactions',
    method: 'post',
    handler: async (req) => {
      if (BOT_UA.test(req.headers.get('user-agent') ?? '')) return json({ ok: false, message: 'Not allowed' }, { status: 403 })
      try {
        const body = await readBody(req)
        const data = await react(req.payload, body.story, req.headers.get('x-device-id'), body.reaction ?? null, req.headers.get('x-reader-ip'))
        return json({ ok: true, ...data })
      } catch (err) {
        if (err instanceof ReactionError) return json({ ok: false, message: err.message }, { status: err.status })
        req.payload.logger.error({ err }, 'Reaction failed')
        return json({ ok: false, message: 'Something went wrong. Please try again.' }, { status: 500 })
      }
    },
  },

  // ---------- Reader comments (called by the news site, which holds the reader's token in a cookie) ----------
  {
    path: '/public/comments/login/start',
    method: 'post',
    handler: (req) =>
      commentsRoute(async () => {
        const body = await readBody(req)
        if (body.website) return json({ ok: true }) // bots fill the hidden field
        if (!(await turnstileOK(body.turnstileToken, req))) {
          throw new CommentError('Please complete the “I’m human” check and try again.')
        }
        await startLogin(req.payload, body.email, body.name)
        return json({ ok: true, message: 'We’ve emailed you a 6-digit code. It works for 10 minutes.' })
      }, req),
  },
  {
    path: '/public/comments/login/verify',
    method: 'post',
    handler: (req) =>
      commentsRoute(async () => {
        const body = await readBody(req)
        return json({ ok: true, ...(await verifyLogin(req.payload, body.email, body.code, body.name)) })
      }, req),
  },
  {
    path: '/public/comments/me',
    method: 'get',
    handler: (req) =>
      commentsRoute(async () => {
        const reader = await readerFrom(req.payload, req.headers.get('authorization'))
        return json({ reader: reader ? { id: reader.id, name: publicName(reader.name) } : null }, { cache: 'private, no-store' })
      }, req),
  },
  {
    path: '/public/comments',
    method: 'get',
    handler: (req) =>
      commentsRoute(async () => {
        const url = new URL(req.url ?? 'http://x')
        const reader = await readerFrom(req.payload, req.headers.get('authorization'))
        const list = await listComments(req.payload, {
          slug: url.searchParams.get('story'),
          sort: url.searchParams.get('sort'),
          page: url.searchParams.get('page'),
          limit: url.searchParams.get('limit'),
          readerId: reader ? Number(reader.id) : null,
        })
        return json({ ...list, me: reader ? { id: reader.id, name: publicName(reader.name) } : null }, { cache: 'private, no-store' })
      }, req),
  },
  {
    path: '/public/comments',
    method: 'post',
    handler: (req) =>
      commentsRoute(async () => {
        const reader = await signedIn(req)
        const body = await readBody(req)
        return json({ ok: true, ...(await postComment(req.payload, reader, { slug: body.story, body: body.body, parent: body.parent })) })
      }, req),
  },
  {
    path: '/public/comments/:id/like',
    method: 'post',
    handler: (req) =>
      commentsRoute(async () => {
        const reader = await signedIn(req)
        return json({ ok: true, ...(await toggleLike(req.payload, Number(reader.id), req.routeParams?.id)) })
      }, req),
  },
  {
    path: '/public/comments/:id/report',
    method: 'post',
    handler: (req) =>
      commentsRoute(async () => {
        const reader = await signedIn(req)
        await reportComment(req.payload, Number(reader.id), req.routeParams?.id)
        return json({ ok: true, message: 'Thanks — our moderators will take a look.' })
      }, req),
  },

  // ---------- View tracking (called by the news site, once per article view) ----------
  {
    path: '/track/view',
    method: 'post',
    handler: async (req) => {
      if (BOT_UA.test(req.headers.get('user-agent') ?? '')) return json({ ok: true, counted: false })
      const body = await readBody(req)
      let postId = Number(body.postId)
      if (!postId && typeof body.slug === 'string') {
        const found = await req.payload.find({
          collection: 'posts',
          where: { slug: { equals: body.slug }, status: { equals: 'published' } },
          limit: 1,
          depth: 0,
          overrideAccess: true,
        })
        postId = Number(found.docs[0]?.id)
      }
      if (!postId) return json({ error: 'postId or slug is required' }, { status: 400 })
      const post = await req.payload.find({
        collection: 'posts',
        where: { id: { equals: postId }, status: { equals: 'published' } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      if (!post.docs.length) return json({ error: 'Story not found' }, { status: 404 })
      await recordView(req.payload, postId)
      return json({ ok: true, counted: true })
    },
  },

  // ---------- Staff actions ----------
  {
    path: '/feeds/pin',
    method: 'post',
    handler: async (req) => {
      if (!req.user || !(await can(req, 'feedsPin'))) return json({ error: 'Not allowed' }, { status: 403 })
      const { postId, feed, pinned } = await readBody(req)
      const FIELDS = { breaking: 'pinBreaking', trending: 'pinTrending', 'top-stories': 'pinTopStories' } as const
      if (!postId || !(feed in FIELDS)) {
        return json({ error: 'postId and feed ("breaking", "trending" or "top-stories") are required' }, { status: 400 })
      }
      const field = FIELDS[feed as keyof typeof FIELDS]
      const doc = await req.payload.update({
        collection: 'posts',
        id: Number(postId),
        data: { [field]: !!pinned },
        overrideAccess: true,
        req,
      })
      await pingNewsSite([feed])
      return json({ ok: true, id: doc.id, [field]: doc[field as 'pinBreaking'] })
    },
  },
  {
    path: '/feeds/trending/recalculate',
    method: 'post',
    handler: async (req) => {
      if (!isCron(req) && !(req.user && (await can(req, 'feedsPin')))) {
        return json({ error: 'Not allowed' }, { status: 403 })
      }
      const result = await recalculateTrending(req.payload)
      if (result.updated) await pingNewsSite(['trending'])
      return json(result)
    },
  },
  {
    // Called every few minutes by the Netlify scheduled function.
    path: '/jobs/maintenance',
    method: 'post',
    handler: async (req) => {
      if (!isCron(req)) return json({ error: 'Not allowed' }, { status: 403 })
      const published = await publishDueStories(req.payload)
      await cleanUpLogins(req.payload)
      const feed = (await req.payload.findGlobal({ slug: 'trending-feed', depth: 0, overrideAccess: true })) as {
        calculatedAt?: string
      }
      const last = feed?.calculatedAt ? new Date(feed.calculatedAt).getTime() : 0
      const force = new URL(req.url ?? 'http://x').searchParams.get('force') === '1'
      let trending: unknown = 'skipped (updated within the hour)'
      if (force || Date.now() - last > 55 * 60 * 1000) {
        trending = await recalculateTrending(req.payload)
        if ((trending as { updated: boolean }).updated) await pingNewsSite(['trending'])
      }
      return json({ ok: true, scheduledPublished: published, trending })
    },
  },
  {
    // Reader engagement for the story editor's stats panel: reactions and comments.
    path: '/stats/story/:id',
    method: 'get',
    handler: async (req) => {
      if (!req.user) return json({ error: 'Not logged in' }, { status: 401 })
      const id = Number(req.routeParams?.id)
      if (!Number.isInteger(id) || id <= 0) return json({ error: 'Bad id' }, { status: 400 })
      // Only for stories this person is allowed to open.
      const post = await req.payload.findByID({ collection: 'posts', id, depth: 0, overrideAccess: false, user: req.user, disableErrors: true })
      if (!post) return json({ error: 'Not found' }, { status: 404 })
      const canModerate = await can(req, 'commentsModerate')
      const count = (status: string) =>
        req.payload
          .count({ collection: 'comments', where: { post: { equals: id }, status: { equals: status } }, overrideAccess: true })
          .then((r) => r.totalDocs)
      const [reactions, live, waiting] = await Promise.all([reactionTotals(req.payload, id), count('live'), count('pending')])
      return json(
        { reactions, comments: { live, waiting }, commentsOpen: post.commentsOpen !== false, canModerate },
        { cache: 'private, no-store' },
      )
    },
  },
  {
    path: '/me/permissions',
    method: 'get',
    handler: async (req) => {
      if (!req.user) return json({ error: 'Not logged in' }, { status: 401 })
      return json({ role: (req.user as { role?: string }).role, permissions: [...(await getPermissions(req))] })
    },
  },

  // ---------- Analytics ----------
  {
    path: '/analytics/summary',
    method: 'get',
    handler: async (req) => {
      if (!req.user || !(await can(req, 'analyticsView'))) return json({ error: 'Not allowed' }, { status: 403 })
      const days = Math.min(Math.max(Number(new URL(req.url ?? 'http://x').searchParams.get('days')) || 30, 1), 365)
      return json(await analyticsSummary(req, days))
    },
  },
  {
    path: '/analytics/export',
    method: 'get',
    handler: async (req) => {
      if (!req.user || !(await can(req, 'analyticsExport'))) return json({ error: 'Not allowed' }, { status: 403 })
      const days = Math.min(Math.max(Number(new URL(req.url ?? 'http://x').searchParams.get('days')) || 30, 1), 365)
      const since = lagosDay(new Date(Date.now() - (days - 1) * 86_400_000))
      const { rows } = await rawDb(req.payload).execute(sql`
        SELECT p.id, p.title, p.slug, c.name AS category, u.name AS author, p.published_at,
               COALESCE(SUM(pv.count), 0)::int AS views_in_period, p.views AS views_all_time
        FROM posts p
        LEFT JOIN categories c ON c.id = p.category_id
        LEFT JOIN users u ON u.id = p.author_id
        LEFT JOIN post_views pv ON pv.post_id = p.id AND pv.day >= ${since}
        WHERE p.status = 'published'
        GROUP BY p.id, c.name, u.name
        ORDER BY views_in_period DESC
      `)
      const cols = ['id', 'title', 'slug', 'category', 'author', 'published_at', 'views_in_period', 'views_all_time']
      const esc = (v: unknown) => {
        const s = v instanceof Date ? v.toISOString() : String(v ?? '')
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
      }
      const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n')
      return new Response(csv, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="infopype-report-${lagosDay()}-${days}d.csv"`,
        },
      })
    },
  },
]

/** Mounted on the Ads collection: /api/ads/placement/:placement and /api/ads/click/:id */
export const adEndpoints: Endpoint[] = [
  {
    path: '/placement/:placement',
    method: 'get',
    handler: async (req) => {
      const placement = String(req.routeParams?.placement ?? '')
      const now = new Date().toISOString()
      const res = await req.payload.find({
        collection: 'ads',
        where: {
          and: [
            { placement: { equals: placement } },
            { active: { equals: true } },
            { or: [{ startDate: { exists: false } }, { startDate: { less_than_equal: now } }] },
            { or: [{ endDate: { exists: false } }, { endDate: { greater_than_equal: now } }] },
          ],
        },
        limit: 50,
        depth: 1,
        overrideAccess: true,
      })
      if (!res.docs.length) return json({ ad: null }, { cache: 'no-store' })
      // Weighted random pick.
      const total = res.docs.reduce((n, a) => n + (Number(a.weight) || 1), 0)
      let r = Math.random() * total
      let ad = res.docs[0]
      for (const a of res.docs) {
        r -= Number(a.weight) || 1
        if (r <= 0) {
          ad = a
          break
        }
      }
      await bumpAdCounter(req.payload, Number(ad.id), 'impressions')
      const image = ad.image && typeof ad.image === 'object' ? ad.image : null
      return json(
        {
          ad: {
            id: ad.id,
            type: ad.type,
            placement: ad.placement,
            image: image ? { url: image.url, alt: image.alt, width: image.width, height: image.height } : null,
            code: ad.type === 'javascript' ? ad.code : null,
            headline: ad.headline ?? null,
            body: ad.body ?? null,
            clickUrl: ad.type === 'javascript' ? null : `${process.env.NEXT_PUBLIC_SERVER_URL ?? ''}/api/ads/click/${ad.id}`,
          },
        },
        { cache: 'no-store' },
      )
    },
  },
  {
    path: '/click/:id',
    method: 'get',
    handler: async (req) => {
      const id = Number(req.routeParams?.id)
      const ad = id
        ? await req.payload.findByID({ collection: 'ads', id, depth: 0, overrideAccess: true, disableErrors: true })
        : null
      if (!ad?.link) return json({ error: 'Ad not found' }, { status: 404 })
      await bumpAdCounter(req.payload, id, 'clicks')
      return Response.redirect(ad.link, 302)
    },
  },

]

export async function analyticsSummary(req: PayloadRequest, days: number) {
  const db = rawDb(req.payload)
  const since = lagosDay(new Date(Date.now() - (days - 1) * 86_400_000))
  const today = lagosDay()
  const monthStart = today.slice(0, 8) + '01'

  const [totals, daily, top, byCategory, today_, month, writers] = await Promise.all([
    db.execute(sql`SELECT COALESCE(SUM(count),0)::int AS views FROM post_views WHERE day >= ${since}`),
    db.execute(sql`SELECT day, SUM(count)::int AS views FROM post_views WHERE day >= ${since} GROUP BY day ORDER BY day`),
    db.execute(sql`
      SELECT p.id, p.title, p.slug, SUM(pv.count)::int AS views
      FROM post_views pv JOIN posts p ON p.id = pv.post_id
      WHERE pv.day >= ${since} GROUP BY p.id ORDER BY views DESC LIMIT 10`),
    db.execute(sql`
      SELECT c.name, c.slug, SUM(pv.count)::int AS views
      FROM post_views pv JOIN posts p ON p.id = pv.post_id JOIN categories c ON c.id = p.category_id
      WHERE pv.day >= ${since} GROUP BY c.id ORDER BY views DESC`),
    db.execute(sql`
      SELECT COUNT(*)::int AS n FROM posts
      WHERE status = 'published' AND to_char(published_at AT TIME ZONE 'Africa/Lagos', 'YYYY-MM-DD') = ${today}`),
    db.execute(sql`
      SELECT COUNT(*)::int AS n FROM posts
      WHERE status = 'published' AND to_char(published_at AT TIME ZONE 'Africa/Lagos', 'YYYY-MM-DD') >= ${monthStart}`),
    db.execute(sql`
      SELECT COUNT(DISTINCT author_id)::int AS n FROM posts
      WHERE published_at >= now() - (${days} || ' days')::interval`),
  ])

  return {
    days,
    since,
    totalViews: Number(totals.rows[0]?.views ?? 0),
    storiesToday: Number(today_.rows[0]?.n ?? 0),
    storiesThisMonth: Number(month.rows[0]?.n ?? 0),
    activeWriters: Number(writers.rows[0]?.n ?? 0),
    daily: daily.rows,
    topStories: top.rows,
    byCategory: byCategory.rows,
  }
}
