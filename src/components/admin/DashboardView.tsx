import type { PayloadRequest, ServerProps } from 'payload'
import React from 'react'

import { getPermissions } from '../../access/permissions'
import { getKpis, getTopToday, getTraffic, type TrafficPoint } from './dashboardData'
import { Icon } from './icons'

const int = new Intl.NumberFormat('en-NG')
const TZ = 'Africa/Lagos'
const shortDate = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ })
const chartDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const clock = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TZ })

function greeting() {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: TZ }).format(new Date()))
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}

function ago(date: string | Date) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 60_000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs} hr ago`
  return shortDate.format(new Date(date))
}

const initials = (name?: string | null) =>
  (name ?? '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')

function Delta({ now, before, unit = '%' }: { now: number; before: number; unit?: '%' | 'count' }) {
  if (unit === 'count') {
    const diff = now - before
    if (diff === 0) return <p className="ip-kpi__delta">No change vs yesterday</p>
    return (
      <p className="ip-kpi__delta">
        <b className={diff > 0 ? 'ip-up' : 'ip-down'}>
          {diff > 0 ? '▲' : '▼'} {Math.abs(diff)}
        </b>{' '}
        vs yesterday
      </p>
    )
  }
  if (before === 0) return <p className="ip-kpi__delta">No data for yesterday</p>
  const pct = ((now - before) / before) * 100
  return (
    <p className="ip-kpi__delta">
      <b className={pct >= 0 ? 'ip-up' : 'ip-down'}>
        {pct >= 0 ? '▲' : '▼'} {Math.abs(pct).toFixed(1)}%
      </b>{' '}
      vs yesterday
    </p>
  )
}

/** Server-rendered area chart: this period (orange area) vs the period before (grey dashed). */
function TrafficChart({ points }: { points: TrafficPoint[] }) {
  const W = 760
  const H = 240
  const pad = { l: 8, r: 8, t: 12, b: 28 }
  const max = Math.max(1, ...points.flatMap((p) => [p.views, p.previous]))
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(1, points.length - 1)
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b)
  const line = (key: 'views' | 'previous') => points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p[key])}`).join(' ')
  const area = `${line('views')} L${x(points.length - 1)},${H - pad.b} L${x(0)},${H - pad.b} Z`
  const labelEvery = Math.ceil(points.length / 7)

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="ip-chart" role="img" aria-label="Daily pageviews, last 14 days">
      <defs>
        <linearGradient id="ip-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f26a1b" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#f26a1b" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <line key={f} x1={pad.l} x2={W - pad.r} y1={pad.t + f * (H - pad.t - pad.b)} y2={pad.t + f * (H - pad.t - pad.b)} className="ip-chart__grid" />
      ))}
      <path d={area} fill="url(#ip-area)" />
      <path d={line('previous')} className="ip-chart__prev" />
      <path d={line('views')} className="ip-chart__line" />
      {points.map((p, i) =>
        // Count from the newest day so today's label is always shown and labels never collide.
        (points.length - 1 - i) % labelEvery === 0 ? (
          <text key={p.day} x={x(i)} y={H - 8} className="ip-chart__label" textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}>
            {chartDate.format(new Date(`${p.day}T00:00:00Z`))}
          </text>
        ) : null,
      )}
    </svg>
  )
}

/** How audit-log entries name what was changed. */
const NOUNS: Record<string, string> = {
  posts: 'story',
  ads: 'ad campaign',
  users: 'user',
  categories: 'category',
  tags: 'tag',
  media: 'image',
  'global:site-settings': 'site settings',
  'global:role-permissions': 'role permissions',
  'global:trending-feed': 'Breaking & Trending',
}

const SOCIALS = [
  { key: 'facebook', label: 'Facebook', mark: 'f', color: '#1877f2' },
  { key: 'x', label: 'X (Twitter)', mark: 'X', color: '#111' },
  { key: 'instagram', label: 'Instagram', mark: 'IG', color: '#d62976' },
  { key: 'linkedin', label: 'LinkedIn', mark: 'in', color: '#0a66c2' },
  { key: 'tiktok', label: 'TikTok', mark: 'TT', color: '#111' },
  { key: 'medium', label: 'Medium', mark: 'M', color: '#333' },
] as const

/** Replaces Payload's default dashboard (Figma "Admin-Dashboard"). Each card only shows if the role may see it. */
export async function DashboardView({ payload, user }: ServerProps) {
  if (!payload || !user) return null
  const admin = payload.config.routes.admin
  const req = { payload, user, context: {} } as unknown as PayloadRequest
  const perms = await getPermissions(req)
  const showStats = perms.has('analyticsView')
  const showReview = perms.has('storiesPublish')
  const showActivity = perms.has('auditView')
  const showSocial = perms.has('settingsManage') || perms.has('socialPost')

  const safe = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback)
  const [kpis, traffic, top, review, activity, settings] = await Promise.all([
    showStats ? safe(getKpis(payload), null) : null,
    showStats ? safe(getTraffic(payload, 14), []) : [],
    showStats ? safe(getTopToday(payload, 5), []) : [],
    showReview
      ? safe(
          payload.find({ collection: 'posts', where: { status: { equals: 'review' } }, sort: '-updatedAt', limit: 3, depth: 1, overrideAccess: true }),
          null,
        )
      : null,
    showActivity
      ? safe(payload.find({ collection: 'audit-logs', sort: '-createdAt', limit: 6, depth: 1, overrideAccess: true }), null)
      : null,
    showSocial ? safe(payload.findGlobal({ slug: 'site-settings', overrideAccess: true }), null) : null,
  ])

  const firstName = ((user as { name?: string }).name ?? '').split(' ')[0] || 'there'
  const periodViews = traffic.reduce((s, p) => s + p.views, 0)

  return (
    <div className="ip-page ip-dashboard">
      <header className="ip-page__head">
        <div>
          <h1 className="ip-page__title">
            {greeting()}, {firstName} <span aria-hidden>👋</span>
          </h1>
          <p className="ip-page__sub">Here&apos;s what&apos;s happening across InfoPype today, {shortDate.format(new Date())}.</p>
        </div>
        {perms.has('analyticsExport') && (
          <div className="ip-page__actions">
            <a className="ip-button" href="/api/analytics/export?days=30">
              <Icon name="download" size={16} /> Export 30 days
            </a>
          </div>
        )}
      </header>

      {kpis && (
        <section className="ip-kpis">
          <div className="ip-card ip-kpi">
            <p className="ip-kpi__label">Pageviews today</p>
            <p className="ip-kpi__value">{int.format(kpis.viewsToday)}</p>
            <Delta now={kpis.viewsToday} before={kpis.viewsYesterday} />
          </div>
          <div className="ip-card ip-kpi">
            <p className="ip-kpi__label">Stories published</p>
            <p className="ip-kpi__value">{int.format(kpis.publishedToday)}</p>
            <Delta now={kpis.publishedToday} before={kpis.publishedYesterday} unit="count" />
          </div>
          <div className="ip-card ip-kpi">
            <p className="ip-kpi__label">Waiting for review</p>
            <p className="ip-kpi__value">{int.format(kpis.inReview)}</p>
            <p className="ip-kpi__delta">Stories submitted by reporters</p>
          </div>
          <div className="ip-card ip-kpi">
            <p className="ip-kpi__label">Live ad campaigns</p>
            <p className="ip-kpi__value">{int.format(kpis.liveAds)}</p>
            <p className="ip-kpi__delta">Active and within their dates</p>
          </div>
        </section>
      )}

      <div className="ip-grid">
        {showStats && (
          <section className="ip-card ip-grid__wide">
            <header className="ip-card__head">
              <h2>Pageviews · last 14 days</h2>
              <p className="ip-legend">
                <span className="ip-legend__now">This period</span>
                <span className="ip-legend__prev">Previous 14 days</span>
                <span className="ip-legend__total">{int.format(periodViews)} total</span>
              </p>
            </header>
            <div className="ip-card__body">
              <TrafficChart points={traffic} />
            </div>
          </section>
        )}

        {review && (
          <section className="ip-card ip-grid__side">
            <header className="ip-card__head">
              <h2>Review queue</h2>
              <span className="ip-pill ip-pill--amber">{review.totalDocs} waiting</span>
            </header>
            {review.docs.length === 0 ? (
              <p className="ip-empty">Nothing waiting. Stories that reporters submit for review show up here.</p>
            ) : (
              <ul className="ip-queue">
                {review.docs.map((p) => {
                  const author = p.author && typeof p.author === 'object' ? p.author : null
                  const cat = p.category && typeof p.category === 'object' ? p.category : null
                  return (
                    <li key={p.id}>
                      <span className="ip-avatar">{initials(author?.name)}</span>
                      <div className="ip-queue__text">
                        <p className="ip-queue__title">{p.title}</p>
                        <p className="ip-muted">
                          {[author?.name, cat?.name, ago(p.updatedAt)].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <a className="ip-button ip-button--sm" href={`${admin}/collections/posts/${p.id}`}>
                        Review
                      </a>
                    </li>
                  )
                })}
              </ul>
            )}
            <a className="ip-card__foot" href={`${admin}/collections/posts?where[status][equals]=review`}>
              Open review queue <Icon name="arrowRight" size={14} />
            </a>
          </section>
        )}

        {showStats && (
          <section className="ip-card ip-grid__wide">
            <header className="ip-card__head">
              <h2>Top stories today</h2>
            </header>
            {top.length === 0 ? (
              <p className="ip-empty">No story has been read yet today.</p>
            ) : (
              <table className="ip-table">
                <thead>
                  <tr>
                    <th>Story</th>
                    <th>Section</th>
                    <th className="ip-num">Views</th>
                    <th className="ip-num">Change</th>
                  </tr>
                </thead>
                <tbody>
                  {top.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <a className="ip-story" href={`${admin}/collections/posts/${s.id}`}>
                          {s.thumb ? <img src={s.thumb} alt="" /> : <span className="ip-story__ph" />}
                          <span>{s.title}</span>
                        </a>
                      </td>
                      <td>{s.category && <span className="ip-section">{s.category}</span>}</td>
                      <td className="ip-num">{int.format(s.views)}</td>
                      <td className="ip-num">
                        {s.change === null ? (
                          <span className="ip-muted">new</span>
                        ) : (
                          <b className={s.change >= 0 ? 'ip-up' : 'ip-down'}>
                            {s.change >= 0 ? '▲' : '▼'} {Math.abs(s.change)}%
                          </b>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        {settings && (
          <section className="ip-card ip-grid__side">
            <header className="ip-card__head">
              <h2>Social accounts</h2>
              {perms.has('settingsManage') && (
                <a className="ip-link" href={`${admin}/globals/site-settings`}>
                  Settings
                </a>
              )}
            </header>
            <ul className="ip-socials">
              {SOCIALS.map((s) => {
                const handle = settings[s.key]
                return (
                  <li key={s.key}>
                    <span className="ip-social-mark" style={{ background: s.color }}>
                      {s.mark}
                    </span>
                    <span className="ip-socials__name">{s.label}</span>
                    {handle ? (
                      <span className="ip-pill ip-pill--green">Profile linked</span>
                    ) : (
                      <span className="ip-pill">Not set</span>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {activity && (
          <section className="ip-card ip-grid__wide">
            <header className="ip-card__head">
              <h2>Activity</h2>
              <a className="ip-link" href={`${admin}/collections/audit-logs`}>
                Audit log <Icon name="arrowRight" size={14} />
              </a>
            </header>
            {activity.docs.length === 0 ? (
              <p className="ip-empty">No activity yet. Changes your team makes will be listed here.</p>
            ) : (
              <ul className="ip-activity">
                {activity.docs.map((a) => {
                  const who = a.user && typeof a.user === 'object' ? a.user.name : 'Someone'
                  const tone = a.action === 'deleted' ? 'red' : a.action === 'published' ? 'green' : 'orange'
                  return (
                    <li key={a.id}>
                      <span className={`ip-dot ip-dot--${tone}`} />
                      <div>
                        <p>
                          <b>{who}</b> {a.action}
                          {a.action === 'published' ? '' : ` ${NOUNS[a.collection] ?? a.collection.replace(/^global:/, '').replace(/-/g, ' ')}`}
                          {a.docTitle && !a.collection.startsWith('global:') ? <> “{a.docTitle}”</> : null}
                        </p>
                        <p className="ip-muted">
                          {Date.now() - new Date(a.createdAt).getTime() < 86_400_000 ? clock.format(new Date(a.createdAt)) : ago(a.createdAt)}
                        </p>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  )
}

export default DashboardView
