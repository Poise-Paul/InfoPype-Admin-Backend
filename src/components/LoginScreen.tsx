import type { PayloadRequest, ServerProps } from 'payload'
import React from 'react'

import { analyticsSummary } from '../endpoints'
import { Wordmark } from './admin/Wordmark'
import { NewsroomLoginForm } from './NewsroomLoginForm'

const compact = new Intl.NumberFormat('en-NG', { notation: 'compact', maximumFractionDigits: 1 })
const longDate = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Africa/Lagos',
})

/**
 * Figma "Admin-Login": dark brand panel on the left, newsroom sign-in form on the right.
 * Rendered through `admin.components.beforeLogin`; custom.scss hides Payload's own logo and form.
 */
export async function LoginScreen({ payload }: ServerProps) {
  let stats: Awaited<ReturnType<typeof analyticsSummary>> | null = null
  if (payload) {
    try {
      stats = await analyticsSummary({ payload } as PayloadRequest, 30)
    } catch {
      stats = null // the panel still renders without numbers
    }
  }

  const items = stats
    ? [
        { value: compact.format(stats.storiesThisMonth), label: 'Reports this month' },
        { value: compact.format(stats.totalViews), label: 'Visits, last 30 days' },
        { value: compact.format(stats.activeWriters), label: 'Reporters writing' },
        { value: compact.format(stats.storiesToday), label: 'Stories uploaded today' },
      ]
    : []

  const routes = payload?.config.routes
  const userSlug = payload?.config.admin.user ?? 'users'

  return (
    <div className="ip-login">
      <aside className="ip-login__panel" aria-label="InfoPype Newsroom">
        <Wordmark size={38} onDark className="ip-login__logo" />

        <div className="ip-login__pitch">
          <p className="ip-login__eyebrow">InfoPype Newsroom</p>
          <h1 className="ip-login__headline">Break the story. Own the conversation.</h1>
          <p className="ip-login__lede">
            Write, schedule, cross-post to six social networks and track every read — all from one newsroom.
          </p>
        </div>

        <div className="ip-login__meta">
          <p className="ip-login__date">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </svg>
            {longDate.format(new Date())}
          </p>
          {items.length > 0 && (
            <dl className="ip-login__stats">
              {items.map((s) => (
                <div key={s.label}>
                  <dt>{s.value}</dt>
                  <dd>{s.label}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        <span className="ip-login__ring" aria-hidden />
      </aside>

      <NewsroomLoginForm
        adminRoute={routes?.admin ?? '/admin'}
        apiRoute={routes?.api ?? '/api'}
        userSlug={userSlug}
      />
    </div>
  )
}

export default LoginScreen
