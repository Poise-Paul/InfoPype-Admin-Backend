import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { Payload } from 'payload'

import { brandedEmail } from './email'

/**
 * The Daily Pype sign-ups with double opt-in:
 *   1. subscribe(email)  → saved as "pending", confirmation email sent
 *   2. confirm(token)    → "subscribed"
 *   3. unsubscribe(token) → "unsubscribed". Unsubscribe links are signed with PAYLOAD_SECRET
 *      (no expiry, nothing stored), so a link in any old newsletter keeps working.
 * Responses never reveal whether an address is already on the list.
 */

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/
const RESEND_AFTER_MS = 10 * 60 * 1000 // don't send another confirmation within 10 minutes

const hash = (token: string) => createHash('sha256').update(token).digest('hex')
const newToken = () => randomBytes(24).toString('base64url')

/** Public news site address (first entry if NEWS_SITE_URL lists several). */
const siteURL = () => (process.env.NEWS_SITE_URL ?? 'http://localhost:3001').split(',')[0]!.trim().replace(/\/$/, '')

export const normaliseEmail = (raw: unknown) => {
  const email = String(raw ?? '').trim().toLowerCase()
  return email.length <= 254 && EMAIL_RE.test(email) ? email : null
}

async function sendConfirmation(payload: Payload, email: string, token: string) {
  const url = `${siteURL()}/newsletter/confirm?token=${encodeURIComponent(token)}`
  await payload.sendEmail({
    to: email,
    subject: 'Confirm your Daily Pype subscription',
    html: brandedEmail({
      heading: 'One click and you’re in',
      paragraphs: [
        'Thanks for signing up for The Daily Pype — the 10 stories Nigeria is talking about, in your inbox every morning by 7am.',
        'Please confirm this is your email address:',
      ],
      button: { label: 'Yes, subscribe me', url },
      footnote: "If you didn't sign up, ignore this email and you won't hear from us.",
      footer: 'InfoPype · You received this because someone entered this address on infopype.ng.',
    }),
  })
}

export async function subscribe(payload: Payload, email: string, source: string) {
  const existing = await payload.find({
    collection: 'subscribers',
    where: { email: { equals: email } },
    limit: 1,
    overrideAccess: true,
  })
  const doc = existing.docs[0]

  // Already confirmed: nothing to do (and nothing revealed to the visitor).
  if (doc?.status === 'subscribed') return

  // Waiting for confirmation and we emailed them very recently: don't flood their inbox.
  if (doc?.status === 'pending' && doc.lastEmailAt && Date.now() - new Date(doc.lastEmailAt).getTime() < RESEND_AFTER_MS) return

  const token = newToken()
  const data = { status: 'pending' as const, source, tokenHash: hash(token), lastEmailAt: new Date().toISOString() }
  if (doc) {
    await payload.update({ collection: 'subscribers', id: doc.id, data, overrideAccess: true })
  } else {
    await payload.create({ collection: 'subscribers', data: { email, ...data }, overrideAccess: true })
  }
  await sendConfirmation(payload, email, token)
}

async function byToken(payload: Payload, token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null
  const res = await payload.find({
    collection: 'subscribers',
    where: { tokenHash: { equals: hash(token) } },
    limit: 1,
    overrideAccess: true,
  })
  return res.docs[0] ?? null
}

export async function confirm(payload: Payload, token: string) {
  const doc = await byToken(payload, token)
  if (!doc) return false
  if (doc.status !== 'subscribed') {
    await payload.update({
      collection: 'subscribers',
      id: doc.id,
      data: { status: 'subscribed', confirmedAt: new Date().toISOString(), unsubscribedAt: null },
      overrideAccess: true,
    })
  }
  return true
}

const sign = (id: string) =>
  createHmac('sha256', process.env.PAYLOAD_SECRET || '')
    .update(`unsubscribe:${id}`)
    .digest('base64url')
    .slice(0, 32)

/** Signed unsubscribe code for a subscriber: "<id>.<signature>". */
export const unsubscribeToken = (id: string | number) => `${id}.${sign(String(id))}`

/** Link to put at the bottom of every newsletter. */
export const unsubscribeURL = (id: string | number) =>
  `${siteURL()}/newsletter/unsubscribe?token=${encodeURIComponent(unsubscribeToken(id))}`

export async function unsubscribe(payload: Payload, token: string) {
  const m = /^(\d{1,12})\.([A-Za-z0-9_-]{32})$/.exec(token)
  if (!m || !process.env.PAYLOAD_SECRET) return false
  const expected = Buffer.from(sign(m[1]!))
  const given = Buffer.from(m[2]!)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false
  const doc = await payload.findByID({ collection: 'subscribers', id: Number(m[1]), overrideAccess: true, disableErrors: true })
  if (!doc) return false
  if (doc.status !== 'unsubscribed') {
    await payload.update({
      collection: 'subscribers',
      id: doc.id,
      data: { status: 'unsubscribed', unsubscribedAt: new Date().toISOString() },
      overrideAccess: true,
    })
  }
  return true
}
