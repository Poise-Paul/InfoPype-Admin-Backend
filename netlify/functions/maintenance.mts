/**
 * Netlify scheduled function — runs every 5 minutes.
 * 1. Publishes stories whose scheduled time has passed.
 * 2. Rebuilds Hot & Trending (at most once an hour; keeps the last list if there are no views).
 *
 * It calls the admin's own API so the work runs inside the normal Payload runtime.
 * Needs the CRON_SECRET and NEXT_PUBLIC_SERVER_URL (or Netlify's URL) env vars.
 */
import type { Config } from '@netlify/functions'

export default async () => {
  const base = process.env.NEXT_PUBLIC_SERVER_URL || process.env.URL
  const secret = process.env.CRON_SECRET
  if (!base || !secret) {
    console.error('maintenance: NEXT_PUBLIC_SERVER_URL/URL or CRON_SECRET is missing')
    return new Response('missing config', { status: 500 })
  }
  const res = await fetch(`${base.replace(/\/$/, '')}/api/jobs/maintenance`, {
    method: 'POST',
    headers: { 'x-cron-secret': secret },
  })
  const body = await res.text()
  console.log(`maintenance: ${res.status} ${body}`)
  return new Response(body, { status: res.status })
}

export const config: Config = {
  schedule: '*/5 * * * *',
}
