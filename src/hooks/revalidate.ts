import type { CollectionAfterChangeHook } from 'payload'

/**
 * Tell the news site (a separate Next.js app) to refresh its cached pages.
 * The news site exposes POST /api/revalidate and checks the shared secret.
 * Does nothing until NEWS_SITE_URL and REVALIDATE_SECRET are set.
 */
export async function pingNewsSite(tags: string[], paths: string[] = []) {
  const url = process.env.NEWS_SITE_URL
  const secret = process.env.REVALIDATE_SECRET
  if (!url || !secret) return
  try {
    await fetch(`${url.replace(/\/$/, '')}/api/revalidate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-revalidate-secret': secret },
      body: JSON.stringify({ tags, paths }),
      signal: AbortSignal.timeout(3000),
    })
  } catch {
    // The news site may be down or deploying; its cache will expire on its own.
  }
}

export const revalidateNewsSite =
  (tags: string[]): CollectionAfterChangeHook =>
  async ({ doc }) => {
    const extra: string[] = []
    if (doc?.slug) extra.push(`post:${doc.slug}`)
    await pingNewsSite([...tags, ...extra])
    return doc
  }
