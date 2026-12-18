import { createHmac } from 'node:crypto'
import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { REACTIONS, type ReactionKey } from '../collections/StoryReactions'
import { rawDb } from './feeds'

/**
 * Story reactions (🔥 😂 😮 😡 🙏). Reads and writes go straight to the story_reactions table
 * in as few round trips as possible: this runs on every story view.
 */

const KEYS = REACTIONS.map((r) => r.value) as string[]
const PER_IP_PER_HOUR = 120

export class ReactionError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}

const keyed = (kind: string, value: string) =>
  createHmac('sha256', process.env.PAYLOAD_SECRET || 'dev').update(`${kind}:${value}`).digest('hex').slice(0, 40)

const deviceHash = (raw: unknown) => {
  const d = String(raw ?? '')
  return /^[A-Za-z0-9_-]{16,64}$/.test(d) ? keyed('device', d) : null
}

type Row = Record<string, unknown>

async function storyId(payload: Payload, slug: unknown) {
  const s = String(slug ?? '')
  if (!/^[a-z0-9-]{1,200}$/.test(s)) return null
  const r = await rawDb(payload).execute(sql`select id from posts where slug = ${s} and status = 'published' limit 1`)
  return r.rows[0] ? Number((r.rows[0] as Row).id) : null
}

async function summary(payload: Payload, postId: number, device: string | null) {
  const r = await rawDb(payload).execute(sql`
    select reaction::text as reaction, count(*)::int as n,
           bool_or(device = ${device ?? ''}) as mine
    from story_reactions where post_id = ${postId} group by reaction`)
  const counts = Object.fromEntries(KEYS.map((k) => [k, 0])) as Record<ReactionKey, number>
  let mine: ReactionKey | null = null
  for (const row of r.rows as Row[]) {
    const k = String(row.reaction) as ReactionKey
    if (!(k in counts)) continue
    counts[k] = Number(row.n)
    if (row.mine) mine = k
  }
  return { counts, mine }
}

export async function getReactions(payload: Payload, slug: unknown, rawDevice: unknown) {
  const id = await storyId(payload, slug)
  if (!id) throw new ReactionError('Story not found.', 404)
  return summary(payload, id, deviceHash(rawDevice))
}

/** Set, change or (same reaction again / null) remove this device's reaction. */
export async function react(payload: Payload, slug: unknown, rawDevice: unknown, rawReaction: unknown, ip: string | null) {
  const device = deviceHash(rawDevice)
  if (!device) throw new ReactionError('Please allow cookies to react to stories.')
  const reaction = rawReaction === null || rawReaction === '' ? null : String(rawReaction)
  if (reaction !== null && !KEYS.includes(reaction)) throw new ReactionError('Unknown reaction.')
  const id = await storyId(payload, slug)
  if (!id) throw new ReactionError('Story not found.', 404)
  const db = rawDb(payload)

  const existing = await db.execute(sql`select reaction::text as reaction from story_reactions where post_id = ${id} and device = ${device} limit 1`)
  const current = existing.rows[0] ? String((existing.rows[0] as Row).reaction) : null

  if (reaction === null || reaction === current) {
    await db.execute(sql`delete from story_reactions where post_id = ${id} and device = ${device}`)
  } else if (current) {
    await db.execute(sql`update story_reactions set reaction = ${reaction}, updated_at = now() where post_id = ${id} and device = ${device}`)
  } else {
    const ipHash = ip ? keyed('ip', ip) : null
    if (ipHash) {
      const recent = await db.execute(
        sql`select count(*)::int as n from story_reactions where ip_hash = ${ipHash} and created_at > now() - interval '1 hour'`,
      )
      if (Number((recent.rows[0] as Row)?.n ?? 0) >= PER_IP_PER_HOUR) {
        throw new ReactionError('Too many reactions from your network. Please try again later.', 429)
      }
    }
    await db.execute(sql`
      insert into story_reactions (post_id, device, reaction, ip_hash) values (${id}, ${device}, ${reaction}, ${ipHash})
      on conflict (post_id, device) do update set reaction = excluded.reaction, updated_at = now()`)
  }
  return summary(payload, id, device)
}

/** Staff view: reaction totals for one story (by id), whatever its status. */
export async function reactionTotals(payload: Payload, postId: number) {
  const { counts } = await summary(payload, postId, null)
  return counts
}
