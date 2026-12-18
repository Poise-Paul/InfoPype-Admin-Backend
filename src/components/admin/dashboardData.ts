import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { lagosDay, rawDb } from '../../lib/feeds'

const DAY = 86_400_000
const n = (v: unknown) => Number(v ?? 0)

export type Kpis = {
  viewsToday: number
  viewsYesterday: number
  publishedToday: number
  publishedYesterday: number
  inReview: number
  liveAds: number
}

/** Headline numbers for today vs yesterday (Lagos calendar days). */
export async function getKpis(payload: Payload): Promise<Kpis> {
  const db = rawDb(payload)
  const today = lagosDay()
  const yesterday = lagosDay(new Date(Date.now() - DAY))
  const day = (col: ReturnType<typeof sql.raw>) => sql`to_char(${col} AT TIME ZONE 'Africa/Lagos', 'YYYY-MM-DD')`

  const [views, published, review, ads] = await Promise.all([
    db.execute(sql`
      SELECT
        COALESCE(SUM(count) FILTER (WHERE day = ${today}), 0)::int AS today,
        COALESCE(SUM(count) FILTER (WHERE day = ${yesterday}), 0)::int AS yesterday
      FROM post_views WHERE day IN (${today}, ${yesterday})`),
    db.execute(sql`
      SELECT
        COUNT(*) FILTER (WHERE ${day(sql.raw('published_at'))} = ${today})::int AS today,
        COUNT(*) FILTER (WHERE ${day(sql.raw('published_at'))} = ${yesterday})::int AS yesterday
      FROM posts WHERE status = 'published' AND published_at >= now() - interval '3 days'`),
    db.execute(sql`SELECT COUNT(*)::int AS n FROM posts WHERE status = 'review'`),
    db.execute(sql`
      SELECT COUNT(*)::int AS n FROM ads
      WHERE active = true AND (start_date IS NULL OR start_date <= now()) AND (end_date IS NULL OR end_date >= now())`),
  ])

  return {
    viewsToday: n(views.rows[0]?.today),
    viewsYesterday: n(views.rows[0]?.yesterday),
    publishedToday: n(published.rows[0]?.today),
    publishedYesterday: n(published.rows[0]?.yesterday),
    inReview: n(review.rows[0]?.n),
    liveAds: n(ads.rows[0]?.n),
  }
}

export type TrafficPoint = { day: string; views: number; previous: number }

/** Daily pageviews for the last `days` days, each paired with the same day of the period before. */
export async function getTraffic(payload: Payload, days = 14): Promise<TrafficPoint[]> {
  const since = lagosDay(new Date(Date.now() - (days * 2 - 1) * DAY))
  const { rows } = await rawDb(payload).execute(sql`
    SELECT day, SUM(count)::int AS views FROM post_views WHERE day >= ${since} GROUP BY day`)
  const byDay = new Map(rows.map((r) => [String(r.day), n(r.views)]))
  return Array.from({ length: days }, (_, i) => {
    const offset = days - 1 - i
    const day = lagosDay(new Date(Date.now() - offset * DAY))
    const prev = lagosDay(new Date(Date.now() - (offset + days) * DAY))
    return { day, views: byDay.get(day) ?? 0, previous: byDay.get(prev) ?? 0 }
  })
}

/** Most-read stories today, with yesterday's views for the change column. */
export async function getTopToday(payload: Payload, limit = 5) {
  const today = lagosDay()
  const yesterday = lagosDay(new Date(Date.now() - DAY))
  const { rows } = await rawDb(payload).execute(sql`
    SELECT post_id AS id,
      COALESCE(SUM(count) FILTER (WHERE day = ${today}), 0)::int AS today,
      COALESCE(SUM(count) FILTER (WHERE day = ${yesterday}), 0)::int AS yesterday
    FROM post_views WHERE day IN (${today}, ${yesterday})
    GROUP BY post_id HAVING SUM(count) FILTER (WHERE day = ${today}) > 0
    ORDER BY today DESC LIMIT ${limit}`)
  if (rows.length === 0) return []

  const ids = rows.map((r) => n(r.id))
  const { docs } = await payload.find({
    collection: 'posts',
    where: { id: { in: ids } },
    depth: 1,
    limit,
    overrideAccess: true,
    select: { title: true, category: true, featuredImage: true },
  })
  const byId = new Map(docs.map((d) => [d.id, d]))
  return rows
    .map((r) => {
      const doc = byId.get(n(r.id))
      if (!doc) return null
      const cat = doc.category && typeof doc.category === 'object' ? doc.category : null
      const img = doc.featuredImage && typeof doc.featuredImage === 'object' ? doc.featuredImage : null
      return {
        id: doc.id,
        title: doc.title,
        category: cat?.name ?? null,
        thumb: img?.sizes?.thumbnail?.url ?? img?.url ?? null,
        views: n(r.today),
        change: n(r.yesterday) > 0 ? Math.round(((n(r.today) - n(r.yesterday)) / n(r.yesterday)) * 100) : null,
      }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
}
