import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import { sql } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest, Where } from 'payload'

import { brandedEmail } from './email'
import { rawDb } from './feeds'
import { normaliseEmail } from './newsletter'

/**
 * Reader comments.
 *
 * Sign-in: the reader gives a name and email, gets a 6-digit code by email (10 minutes, 5 guesses),
 * and swaps it for a session token signed with PAYLOAD_SECRET ("<readerId>.<expiry>.<signature>").
 * Nothing is stored for sessions; a banned reader is refused on every request anyway.
 * The news site keeps the token in an httpOnly cookie and passes it here as "Authorization: Bearer".
 *
 * Moderation: a comment goes live straight away only when its writer is trusted (a moderator has
 * approved one of their comments before) and it has no link and no blocked word. Otherwise it waits.
 * A live comment reported by REPORTS_TO_HOLD different readers goes back to waiting.
 */

export const CODE_TTL_MS = 10 * 60 * 1000
const MAX_GUESSES = 5
const CODE_EVERY_MS = 60 * 1000 // one code per address per minute
const CODES_PER_HOUR = 5
const SESSION_DAYS = 180
const COMMENT_EVERY_MS = 20 * 1000
const COMMENTS_PER_DAY = 50
export const REPORTS_TO_HOLD = 3
export const MAX_COMMENT = 1000

/** Always held for a moderator, whatever the Settings list says. Kept short and unambiguous. */
const BUILT_IN_BLOCKED = ['fuck', 'motherfucker', 'nigger', 'ashawo', 'bastard', 'whore']
const LINK_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|ng|net|org|io|co|xyz|info|biz|me|ly|gh|ke|za)\b)/i

export class CommentError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}

const secret = () => {
  const s = process.env.PAYLOAD_SECRET
  if (!s) throw new CommentError('Comments are not set up yet.', 503)
  return s
}
const codeHash = (email: string, code: string) => createHash('sha256').update(`${secret()}:${email}:${code}`).digest('hex')
const siteURL = () => (process.env.NEWS_SITE_URL ?? 'http://localhost:3001').split(',')[0]!.trim().replace(/\/$/, '')

export const cleanName = (raw: unknown) =>
  String(raw ?? '')
    .replace(/[<>\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40)

/** "Tunde Olawale" → "Tunde O." (what other readers see). */
export const publicName = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length < 2) return parts[0] ?? 'Reader'
  return `${parts[0]} ${parts[parts.length - 1]![0]!.toUpperCase()}.`
}

// ---------- Sign-in ----------

/** Step 1: email a 6-digit code. Same answer whether or not the address has commented before. */
export async function startLogin(payload: Payload, rawEmail: unknown, rawName: unknown) {
  const email = normaliseEmail(rawEmail)
  if (!email) throw new CommentError('Please enter a valid email address.')
  const name = cleanName(rawName)

  const recent = await payload.find({
    collection: 'comment-logins',
    where: { email: { equals: email }, createdAt: { greater_than: new Date(Date.now() - 60 * 60 * 1000).toISOString() } },
    sort: '-createdAt',
    limit: CODES_PER_HOUR,
    depth: 0,
    overrideAccess: true,
  })
  const last = recent.docs[0]
  if (last && Date.now() - new Date(last.createdAt).getTime() < CODE_EVERY_MS) {
    throw new CommentError('We just sent you a code. Please wait a minute before asking for another.', 429)
  }
  if (recent.totalDocs >= CODES_PER_HOUR) throw new CommentError('Too many codes requested. Please try again in an hour.', 429)

  const existing = await payload.find({ collection: 'readers', where: { email: { equals: email } }, limit: 1, depth: 0, overrideAccess: true })
  const reader = existing.docs[0]
  if (!reader && name.length < 2) throw new CommentError('Please enter your name.')
  // Banned readers get the same answer but no code.
  if (reader?.status === 'banned') return

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  await payload.create({
    collection: 'comment-logins',
    data: { email, codeHash: codeHash(email, code), expiresAt: new Date(Date.now() + CODE_TTL_MS).toISOString(), attempts: 0 },
    overrideAccess: true,
  })

  if (!process.env.RESEND_API_KEY && process.env.NODE_ENV !== 'production') {
    // Local development only: no email service yet, so print the code for testing.
    payload.logger.info(`[comments] Sign-in code for ${email}: ${code}`)
  }
  await payload.sendEmail({
    to: email,
    subject: `${code} is your InfoPype sign-in code`,
    html: brandedEmail({
      heading: `Your code is ${code}`,
      paragraphs: [
        'Enter this code on InfoPype to finish signing in and join the conversation.',
        'It works for 10 minutes.',
      ],
      footnote: "If you didn't ask for this, ignore this email. Nobody can sign in without the code.",
      footer: `InfoPype · You received this because someone entered this address on ${siteURL().replace(/^https?:\/\//, '')}.`,
    }),
  })
}

/** Step 2: check the code and return a session token. */
export async function verifyLogin(payload: Payload, rawEmail: unknown, rawCode: unknown, rawName: unknown) {
  const email = normaliseEmail(rawEmail)
  const code = String(rawCode ?? '').replace(/\D/g, '')
  if (!email || code.length !== 6) throw new CommentError('Please enter the 6-digit code from the email.')

  const res = await payload.find({
    collection: 'comment-logins',
    where: { email: { equals: email }, expiresAt: { greater_than: new Date().toISOString() } },
    sort: '-createdAt',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const login = res.docs[0]
  if (!login || (login.attempts ?? 0) >= MAX_GUESSES) throw new CommentError('That code has expired. Please ask for a new one.', 400)

  const expected = Buffer.from(login.codeHash)
  const given = Buffer.from(codeHash(email, code))
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    await payload.update({ collection: 'comment-logins', id: login.id, data: { attempts: (login.attempts ?? 0) + 1 }, overrideAccess: true })
    throw new CommentError('That code isn’t right. Please check the email and try again.')
  }
  await payload.delete({ collection: 'comment-logins', where: { email: { equals: email } }, overrideAccess: true })

  const existing = await payload.find({ collection: 'readers', where: { email: { equals: email } }, limit: 1, depth: 0, overrideAccess: true })
  let reader = existing.docs[0]
  if (reader?.status === 'banned') throw new CommentError('This account can’t comment on InfoPype.', 403)
  const name = cleanName(rawName)
  if (!reader) {
    reader = await payload.create({
      collection: 'readers',
      data: { email, name: name.length >= 2 ? name : email.split('@')[0]!.slice(0, 40), status: 'active', trusted: false },
      overrideAccess: true,
    })
  } else if (name.length >= 2 && name !== reader.name) {
    reader = await payload.update({ collection: 'readers', id: reader.id, data: { name }, overrideAccess: true })
  }
  return { token: sessionToken(reader.id), reader: { id: reader.id, name: publicName(reader.name) } }
}

const sign = (body: string) => createHmac('sha256', secret()).update(`reader:${body}`).digest('base64url').slice(0, 32)

export function sessionToken(readerId: number) {
  const body = `${readerId}.${Date.now() + SESSION_DAYS * 86_400_000}`
  return `${body}.${sign(body)}`
}

/** The signed-in reader from "Authorization: Bearer <token>", or null. Banned readers count as signed out. */
export async function readerFrom(payload: Payload, authHeader: string | null) {
  const m = /^Bearer (\d{1,12})\.(\d{13})\.([A-Za-z0-9_-]{32})$/.exec(authHeader ?? '')
  if (!m || !process.env.PAYLOAD_SECRET) return null
  const expected = Buffer.from(sign(`${m[1]}.${m[2]}`))
  const given = Buffer.from(m[3]!)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  if (Number(m[2]) < Date.now()) return null
  const reader = await payload.findByID({ collection: 'readers', id: Number(m[1]), depth: 0, overrideAccess: true, disableErrors: true })
  if (!reader || reader.status === 'banned') return null
  return reader
}

// ---------- Reading ----------

type AnyDoc = Record<string, any>

async function storyBySlug(payload: Payload, slug: unknown) {
  const s = String(slug ?? '')
  if (!/^[a-z0-9-]{1,200}$/.test(s)) return null
  const res = await payload.find({
    collection: 'posts',
    where: { slug: { equals: s }, status: { equals: 'published' } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    select: { slug: true, commentsOpen: true, commentCount: true },
  })
  return (res.docs[0] as AnyDoc | undefined) ?? null
}

const shape = (c: AnyDoc, readerId: number | null, liked: Set<number>) => {
  const r = c.reader && typeof c.reader === 'object' ? c.reader : null
  return {
    id: c.id as number,
    name: publicName(r?.name ?? 'Reader'),
    body: c.body as string,
    createdAt: c.createdAt as string,
    likes: (c.likes as number) ?? 0,
    liked: liked.has(c.id),
    mine: readerId !== null && r?.id === readerId,
    pending: c.status === 'pending',
  }
}

/** Live comments on a story (top level, paged), each with its live replies, plus the reader's own waiting ones. */
export async function listComments(
  payload: Payload,
  opts: { slug: unknown; sort?: unknown; page?: unknown; limit?: unknown; readerId: number | null },
) {
  const story = await storyBySlug(payload, opts.slug)
  if (!story) throw new CommentError('Story not found.', 404)
  // Closed (sensitive stories): nothing is shown, not even earlier comments.
  if (story.commentsOpen === false) return { open: false, count: 0, page: 1, hasMore: false, comments: [] }
  const limit = Math.min(50, Math.max(1, Number(opts.limit) || 20))
  const page = Math.max(1, Number(opts.page) || 1)
  const visible = (extra: Where[]): Where => ({
    and: [
      { post: { equals: story.id } },
      ...extra,
      opts.readerId
        ? { or: [{ status: { equals: 'live' } }, { and: [{ status: { equals: 'pending' } }, { reader: { equals: opts.readerId } }] }] }
        : { status: { equals: 'live' } },
    ],
  })

  const top = await payload.find({
    collection: 'comments',
    where: visible([{ parent: { exists: false } }]),
    sort: opts.sort === 'top' ? ['-likes', '-createdAt'] : '-createdAt',
    page,
    limit,
    depth: 1,
    overrideAccess: true,
    select: { body: true, createdAt: true, likes: true, status: true, reader: true },
    populate: { readers: { name: true } },
  })
  const ids = top.docs.map((d) => d.id)
  const likedIn = async (commentIds: number[]) => {
    if (!opts.readerId || !commentIds.length) return [] as number[]
    const mine = await payload.find({
      collection: 'comment-reactions',
      where: { reader: { equals: opts.readerId }, kind: { equals: 'like' }, comment: { in: commentIds } },
      limit: commentIds.length,
      depth: 0,
      overrideAccess: true,
    })
    return mine.docs.map((r) => Number(typeof r.comment === 'object' ? r.comment.id : r.comment))
  }
  // Replies and the reader's likes on the top-level comments load together.
  const [replies, likedTop] = await Promise.all([
    ids.length
      ? payload.find({
          collection: 'comments',
          where: visible([{ parent: { in: ids } }]),
          sort: 'createdAt',
          limit: 500,
          depth: 1,
          overrideAccess: true,
          select: { body: true, createdAt: true, likes: true, status: true, reader: true, parent: true },
          populate: { readers: { name: true } },
        })
      : Promise.resolve({ docs: [] as AnyDoc[] }),
    likedIn(ids),
  ])
  const liked = new Set<number>([...likedTop, ...(await likedIn(replies.docs.map((d) => d.id)))])

  return {
    open: story.commentsOpen !== false,
    count: (story.commentCount as number) ?? 0,
    page,
    hasMore: Boolean(top.hasNextPage),
    comments: top.docs.map((c) => ({
      ...shape(c, opts.readerId, liked),
      replies: replies.docs
        .filter((r) => Number(typeof r.parent === 'object' ? r.parent?.id : r.parent) === c.id)
        .map((r) => shape(r, opts.readerId, liked)),
    })),
  }
}

// ---------- Posting ----------

async function blockedWords(payload: Payload) {
  try {
    const s = (await payload.findGlobal({ slug: 'site-settings', depth: 0, overrideAccess: true })) as AnyDoc
    const extra = String(s?.commentBlockedWords ?? '')
      .split(/[\n,]/)
      .map((w) => w.trim().toLowerCase())
      .filter((w) => w.length >= 2)
    return [...BUILT_IN_BLOCKED, ...extra]
  } catch {
    return BUILT_IN_BLOCKED
  }
}

export async function postComment(payload: Payload, reader: AnyDoc, input: { slug: unknown; body: unknown; parent: unknown }) {
  const body = String(input.body ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000b-\u001f]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (body.length < 2) throw new CommentError('Please write a comment first.')
  if (body.length > MAX_COMMENT) throw new CommentError(`Comments can be up to ${MAX_COMMENT} characters.`)

  // Independent lookups run together: each is a round trip to the database.
  const [story, recent, blocked] = await Promise.all([
    storyBySlug(payload, input.slug),
    payload.find({
      collection: 'comments',
      where: { reader: { equals: reader.id }, createdAt: { greater_than: new Date(Date.now() - 86_400_000).toISOString() } },
      sort: '-createdAt',
      limit: 1,
      depth: 0,
      overrideAccess: true,
    }),
    blockedWords(payload),
  ])
  if (!story) throw new CommentError('Story not found.', 404)
  if (story.commentsOpen === false) throw new CommentError('Comments are closed on this story.', 403)

  let parent: number | undefined
  if (input.parent !== undefined && input.parent !== null && input.parent !== '') {
    const p = await payload.findByID({ collection: 'comments', id: Number(input.parent), depth: 0, overrideAccess: true, disableErrors: true })
    const pPost = p && (typeof p.post === 'object' ? p.post.id : p.post)
    if (!p || pPost !== story.id || p.status !== 'live') throw new CommentError('That comment is no longer available.', 404)
    // Replies stay one level deep: a reply to a reply joins the same thread.
    parent = p.parent ? Number(typeof p.parent === 'object' ? p.parent.id : p.parent) : p.id
  }

  // Speed limits.
  const lastAt = recent.docs[0] ? new Date(recent.docs[0].createdAt).getTime() : 0
  if (Date.now() - lastAt < COMMENT_EVERY_MS) throw new CommentError('You’re commenting very fast. Please wait a few seconds.', 429)
  if (recent.totalDocs >= COMMENTS_PER_DAY) throw new CommentError('You’ve reached today’s comment limit. Please come back tomorrow.', 429)

  let heldReason = ''
  const lower = body.toLowerCase()
  const word = blocked.find((w) => new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'iu').test(lower))
  if (word) heldReason = 'Contains a blocked word'
  else if (LINK_RE.test(body)) heldReason = 'Contains a link'
  else if (!reader.trusted) heldReason = 'First comment from a new reader'

  const doc = await payload.create({
    collection: 'comments',
    data: { body, post: story.id, reader: reader.id, parent, status: heldReason ? 'pending' : 'live', heldReason: heldReason || null },
    overrideAccess: true,
  })
  return {
    status: doc.status as 'live' | 'pending',
    comment: { ...shape({ ...doc, reader: { id: reader.id, name: reader.name } }, reader.id, new Set()), replies: [] as unknown[] },
    parent: parent ?? null,
  }
}

// ---------- Likes & reports ----------

async function liveComment(payload: Payload, id: unknown) {
  const c = await payload.findByID({ collection: 'comments', id: Number(id), depth: 0, overrideAccess: true, disableErrors: true })
  if (!c || c.status !== 'live') throw new CommentError('That comment is no longer available.', 404)
  return c
}

async function countReactions(payload: Payload, commentId: number, kind: 'like' | 'report') {
  const r = await payload.count({ collection: 'comment-reactions', where: { comment: { equals: commentId }, kind: { equals: kind } }, overrideAccess: true })
  return r.totalDocs
}

/** Writes a counter straight to the table: no hooks, no audit entry, no change to "updated at". */
async function setCounter(payload: Payload, commentId: number, column: 'likes' | 'reports', value: number) {
  if (column === 'likes') await rawDb(payload).execute(sql`update comments set likes = ${value} where id = ${commentId}`)
  else await rawDb(payload).execute(sql`update comments set reports = ${value} where id = ${commentId}`)
}

export async function toggleLike(payload: Payload, readerId: number, commentId: unknown) {
  const c = await liveComment(payload, commentId)
  const existing = await payload.find({
    collection: 'comment-reactions',
    where: { comment: { equals: c.id }, reader: { equals: readerId }, kind: { equals: 'like' } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  let liked: boolean
  if (existing.docs[0]) {
    await payload.delete({ collection: 'comment-reactions', id: existing.docs[0].id, overrideAccess: true })
    liked = false
  } else {
    try {
      await payload.create({ collection: 'comment-reactions', data: { comment: c.id, reader: readerId, kind: 'like' }, overrideAccess: true })
    } catch {
      // Double click: the like is already there.
    }
    liked = true
  }
  const likes = await countReactions(payload, c.id, 'like')
  await setCounter(payload, c.id, 'likes', likes)
  return { liked, likes }
}

export async function reportComment(payload: Payload, readerId: number, commentId: unknown) {
  const c = await liveComment(payload, commentId)
  const r = typeof c.reader === 'object' ? c.reader.id : c.reader
  if (r === readerId) return
  try {
    await payload.create({ collection: 'comment-reactions', data: { comment: c.id, reader: readerId, kind: 'report' }, overrideAccess: true })
  } catch {
    return // already reported by this reader
  }
  const reports = await countReactions(payload, c.id, 'report')
  await setCounter(payload, c.id, 'reports', reports)
  if (reports >= REPORTS_TO_HOLD) {
    await payload.update({
      collection: 'comments',
      id: c.id,
      data: { status: 'pending', heldReason: `Reported by ${reports} readers` },
      overrideAccess: true,
    })
  }
}

// ---------- Hooks ----------

/**
 * Live comment count on the story. Counted inside the caller's transaction (so a comment being
 * saved right now is included), then written straight to the table so story hooks don't run.
 */
export async function recountPost(payload: Payload, post: unknown, req?: PayloadRequest) {
  const id = Number(typeof post === 'object' && post ? (post as AnyDoc).id : post)
  if (!id) return
  const { totalDocs } = await payload.count({
    collection: 'comments',
    where: { post: { equals: id }, status: { equals: 'live' } },
    overrideAccess: true,
    req,
  })
  await rawDb(payload).execute(sql`update posts set comment_count = ${totalDocs} where id = ${id}`)
}

export async function afterCommentChange(
  payload: Payload,
  doc: AnyDoc,
  previous: AnyDoc | undefined,
  byStaff: boolean,
  req?: PayloadRequest,
) {
  if (!previous || previous.status !== doc.status) await recountPost(payload, doc.post, req)
  // A moderator approved it: the writer is trusted from now on.
  if (byStaff && doc.status === 'live' && previous?.status !== 'live') {
    const readerId = Number(typeof doc.reader === 'object' ? doc.reader.id : doc.reader)
    if (readerId) await rawDb(payload).execute(sql`update readers set trusted = true where id = ${readerId}`)
  }
}

export async function hideCommentsBy(payload: Payload, readerId: number) {
  const res = await payload.find({
    collection: 'comments',
    where: { reader: { equals: readerId }, status: { not_equals: 'hidden' } },
    limit: 1000,
    depth: 0,
    overrideAccess: true,
    select: { post: true },
  })
  if (!res.docs.length) return
  await rawDb(payload).execute(sql`update comments set status = 'hidden', held_reason = 'Writer banned' where reader_id = ${readerId}`)
  for (const post of new Set(res.docs.map((d) => (typeof d.post === 'object' ? d.post.id : d.post)))) await recountPost(payload, post)
}

/** Maintenance job: drop expired sign-in codes. */
export async function cleanUpLogins(payload: Payload) {
  await payload.delete({
    collection: 'comment-logins',
    where: { expiresAt: { less_than: new Date(Date.now() - CODE_TTL_MS).toISOString() } },
    overrideAccess: true,
  })
}
