import { sql } from '@payloadcms/db-postgres'
import type { Payload, Where } from 'payload'

/** Calendar day in Lagos time (UTC+1, no daylight saving), e.g. "2026-12-17". */
export const lagosDay = (date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)

const db = (payload: Payload) =>
  (payload.db as unknown as { drizzle: { execute: (q: unknown) => Promise<{ rows: Record<string, unknown>[] }> } })
    .drizzle

type AnyDoc = Record<string, any>

const mediaOut = (m: AnyDoc | null | undefined) =>
  m && typeof m === 'object'
    ? {
        url: m.url,
        alt: m.alt,
        width: m.width,
        height: m.height,
        sizes: {
          thumbnail: m.sizes?.thumbnail?.url ?? null,
          card: m.sizes?.card?.url ?? null,
          hero: m.sizes?.hero?.url ?? null,
        },
      }
    : null

/** The small shape the news site needs for cards and lists. */
export const shapePost = (p: AnyDoc) => ({
  id: p.id,
  title: p.title,
  subtitle: p.subtitle ?? null,
  excerpt: p.excerpt || p.subtitle || null,
  slug: p.slug,
  publishedAt: p.publishedAt,
  views: p.views ?? 0,
  category:
    p.category && typeof p.category === 'object'
      ? { id: p.category.id, name: p.category.name, slug: p.category.slug }
      : null,
  // Every section the story appears in (primary first); `category` above is the primary one.
  sections: Array.isArray(p.sections)
    ? p.sections
        .filter((s: AnyDoc) => s && typeof s === 'object')
        .map((s: AnyDoc) => ({ id: s.id, name: s.name, slug: s.slug }))
    : [],
  author: p.author && typeof p.author === 'object' ? { id: p.author.id, name: p.author.name } : null,
  // The story's home country edition; its main address is on that country's domain.
  edition:
    p.homeEdition && typeof p.homeEdition === 'object'
      ? { code: p.homeEdition.code, name: p.homeEdition.name, flag: p.homeEdition.flag ?? null }
      : null,
  featuredImage: mediaOut(p.featuredImage),
  pinned: { breaking: !!p.pinBreaking, trending: !!p.pinTrending, top: !!p.pinTopStories },
})

let editionCache: { at: number; ids: Map<string, number> } | null = null

/** Live country editions by code ("ng" → id). Kept for 30 seconds. */
export async function liveEditions(payload: Payload): Promise<Map<string, number>> {
  if (editionCache && Date.now() - editionCache.at < 30_000) return editionCache.ids
  const res = await payload.find({
    collection: 'editions',
    where: { active: { equals: true } },
    limit: 100,
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  const ids = new Map(res.docs.map((d) => [String(d.code), Number(d.id)]))
  editionCache = { at: Date.now(), ids }
  return ids
}

/**
 * Limits a story query to one country edition ("ng"), or, with no code, to every live
 * country (the infopype.com hub). A country that is unknown or switched off matches nothing.
 */
export async function editionWhere(payload: Payload, code?: string | null): Promise<Where> {
  const live = await liveEditions(payload)
  if (code) {
    const id = live.get(code)
    return id ? { editions: { in: [id] } } : { id: { equals: 0 } }
  }
  return { editions: { in: [...live.values()].length ? [...live.values()] : [0] } }
}

/** The ?edition= value of a request: a two-letter code, or null for the hub. */
export const editionParam = (url: string | undefined) => {
  const v = new URL(url ?? '', 'http://x').searchParams.get('edition') ?? ''
  return /^[a-z]{2}$/.test(v) ? v : null
}

async function settings(payload: Payload) {
  const s = (await payload.findGlobal({ slug: 'site-settings', depth: 0, overrideAccess: true })) as AnyDoc
  return {
    breakingSize: Number(s?.breakingSize) || 20,
    trendingSize: Number(s?.trendingSize) || 25,
    trendingWindowDays: Number(s?.trendingWindowDays) || 7,
  }
}

/**
 * Breaking Stories: every story goes in the moment it is published; the list keeps the
 * newest N (default 20), so each new story pushes the oldest out. Pinned stories sit on top.
 */
export async function getBreaking(payload: Payload, edition?: string | null) {
  const { breakingSize } = await settings(payload)
  const inEdition = await editionWhere(payload, edition)
  const pinned = await payload.find({
    collection: 'posts',
    where: { and: [{ status: { equals: 'published' } }, { pinBreaking: { equals: true } }, inEdition] },
    sort: '-publishedAt',
    limit: breakingSize,
    depth: 1,
    overrideAccess: true,
  })
  const pinnedIds = pinned.docs.map((d) => d.id)
  const latest = await payload.find({
    collection: 'posts',
    where: {
      and: [{ status: { equals: 'published' } }, ...(pinnedIds.length ? [{ id: { not_in: pinnedIds } }] : []), inEdition],
    },
    sort: '-publishedAt',
    limit: Math.max(breakingSize - pinned.docs.length, 0),
    depth: 1,
    overrideAccess: true,
  })
  return [...pinned.docs, ...latest.docs].slice(0, breakingSize).map(shapePost)
}

/** Most Top Stories the news site gets at once. */
export const TOP_STORIES_LIMIT = 10

/** Top Stories: the published stories editors pinned with "Pin to Top Stories", newest first. */
export async function getTopStories(payload: Payload, edition?: string | null) {
  const inEdition = await editionWhere(payload, edition)
  const pinned = await payload.find({
    collection: 'posts',
    where: { and: [{ status: { equals: 'published' } }, { pinTopStories: { equals: true } }, inEdition] },
    sort: '-publishedAt',
    limit: TOP_STORIES_LIMIT,
    depth: 1,
    overrideAccess: true,
  })
  return pinned.docs.map(shapePost)
}

/**
 * Rebuild Hot & Trending: the most-viewed published stories over the last N days (default 7).
 * If nothing was viewed in that window, the previous list is left as it is.
 */
export async function recalculateTrending(payload: Payload) {
  const { trendingSize, trendingWindowDays } = await settings(payload)
  const since = lagosDay(new Date(Date.now() - (trendingWindowDays - 1) * 86_400_000))

  const result = await db(payload).execute(sql`
    SELECT pv.post_id AS id, SUM(pv.count)::int AS views
    FROM post_views pv
    JOIN posts p ON p.id = pv.post_id
    WHERE pv.day >= ${since} AND p.status = 'published'
    GROUP BY pv.post_id
    ORDER BY views DESC, MAX(p.published_at) DESC
    LIMIT ${trendingSize}
  `)
  const ids = result.rows.map((r) => Number(r.id))

  if (ids.length === 0) {
    return { updated: false, reason: `No views since ${since}; kept the previous list.`, count: 0 }
  }
  await payload.updateGlobal({
    slug: 'trending-feed',
    data: {
      posts: ids,
      calculatedAt: new Date().toISOString(),
      note: `Top ${ids.length} by views since ${since}`,
    },
    overrideAccess: true,
  })
  return { updated: true, count: ids.length, since }
}

/** Hot & Trending as served to the news site: pinned stories first, then the saved list. */
export async function getTrending(payload: Payload, edition?: string | null) {
  const { trendingSize } = await settings(payload)
  const inEdition = await editionWhere(payload, edition)
  const feed = (await payload.findGlobal({ slug: 'trending-feed', depth: 0, overrideAccess: true })) as AnyDoc
  const savedIds: number[] = (feed?.posts ?? []).map((p: AnyDoc | number) => (typeof p === 'object' ? p.id : p))

  const pinned = await payload.find({
    collection: 'posts',
    where: { and: [{ status: { equals: 'published' } }, { pinTrending: { equals: true } }, inEdition] },
    sort: '-publishedAt',
    limit: trendingSize,
    depth: 1,
    overrideAccess: true,
  })
  const saved = savedIds.length
    ? await payload.find({
        collection: 'posts',
        where: { and: [{ id: { in: savedIds } }, { status: { equals: 'published' } }, inEdition] },
        limit: savedIds.length,
        depth: 1,
        pagination: false,
        overrideAccess: true,
      })
    : { docs: [] as AnyDoc[] }

  const byId = new Map(saved.docs.map((d) => [d.id, d]))
  const ordered = savedIds.map((id) => byId.get(id)).filter(Boolean) as AnyDoc[]
  const seen = new Set<number | string>()
  const out: AnyDoc[] = []
  for (const p of [...pinned.docs, ...ordered]) {
    if (seen.has(p.id)) continue
    seen.add(p.id)
    out.push(p)
  }
  return {
    calculatedAt: feed?.calculatedAt ?? null,
    posts: out.slice(0, trendingSize).map(shapePost),
  }
}

/** Count one view: today's row for the story (atomic upsert) and its all-time total. */
export async function recordView(payload: Payload, postId: number) {
  const day = lagosDay()
  const now = new Date().toISOString()
  await db(payload).execute(sql`
    INSERT INTO post_views (post_id, day, count, updated_at, created_at)
    VALUES (${postId}, ${day}, 1, ${now}, ${now})
    ON CONFLICT (post_id, day) DO UPDATE SET count = post_views.count + 1, updated_at = ${now}
  `)
  await db(payload).execute(sql`UPDATE posts SET views = COALESCE(views, 0) + 1 WHERE id = ${postId}`)
}

/** Publish stories whose scheduled time has passed. */
export async function publishDueStories(payload: Payload) {
  const due = await payload.find({
    collection: 'posts',
    where: { status: { equals: 'scheduled' }, publishedAt: { less_than_equal: new Date().toISOString() } },
    limit: 50,
    depth: 0,
    overrideAccess: true,
  })
  for (const post of due.docs) {
    await payload.update({
      collection: 'posts',
      id: post.id,
      data: { status: 'published' },
      overrideAccess: true,
    })
  }
  return due.docs.length
}

export async function bumpAdCounter(payload: Payload, id: number, column: 'impressions' | 'clicks') {
  if (column === 'impressions') {
    await db(payload).execute(sql`UPDATE ads SET impressions = COALESCE(impressions, 0) + 1 WHERE id = ${id}`)
  } else {
    await db(payload).execute(sql`UPDATE ads SET clicks = COALESCE(clicks, 0) + 1 WHERE id = ${id}`)
  }
}

export { db as rawDb }
