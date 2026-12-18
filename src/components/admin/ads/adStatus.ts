/**
 * Whether an ad is showing on the news site right now, using the same rules as
 * /api/ads/placement (active, between its start and end dates) plus the content each type needs.
 */
export type AdLike = {
  active?: boolean | null
  startDate?: string | null
  endDate?: string | null
  type?: string | null
  headline?: string | null
  image?: unknown
  code?: string | null
}

export type AdStatus = { key: 'live' | 'scheduled' | 'ended' | 'paused' | 'incomplete'; label: string; tone: string; detail: string }

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })

export function adStatus(ad: AdLike, now = Date.now()): AdStatus {
  const start = ad.startDate ? Date.parse(ad.startDate) : null
  const end = ad.endDate ? Date.parse(ad.endDate) : null

  const missing =
    ad.type === 'text' && !ad.headline?.trim()
      ? 'Add a headline'
      : ad.type === 'banner' && !ad.image
        ? 'Add an image'
        : ad.type === 'javascript' && !ad.code?.trim()
          ? 'Add the ad code'
          : null

  if (ad.active === false) return { key: 'paused', label: 'Paused', tone: 'grey', detail: 'Switched off. Tick Active to run it.' }
  if (end !== null && end < now) return { key: 'ended', label: 'Ended', tone: 'red', detail: `Ended ${when(ad.endDate!)}` }
  if (missing) return { key: 'incomplete', label: 'Not showing', tone: 'red', detail: missing }
  if (start !== null && start > now) return { key: 'scheduled', label: 'Scheduled', tone: 'amber', detail: `Starts ${when(ad.startDate!)}` }
  return { key: 'live', label: 'Live', tone: 'green', detail: end !== null ? `Until ${when(ad.endDate!)}` : 'No end date' }
}
