'use client'

import { useSearchParams } from 'next/navigation'
import React from 'react'

export type CommentTab = { key: string; label: string; count: number; query: string }

const compact = new Intl.NumberFormat('en-NG', { notation: 'compact', maximumFractionDigits: 1 })

export function CommentTabsClient({ tabs, listUrl }: { tabs: CommentTab[]; listUrl: string }) {
  const params = useSearchParams()
  const status = params?.get('where[status][equals]')
  const reported = params?.get('where[reports][greater_than]') !== null && params?.get('where[reports][greater_than]') !== undefined
  const active = reported ? 'reported' : (status ?? 'all')
  return (
    <nav className="ip-tabs ip-comment-tabs" aria-label="Comment status">
      {tabs.map((t) => (
        // Full page loads on purpose: Payload's list keeps its own copy of the query otherwise.
        <a
          key={t.key}
          href={t.query ? `${listUrl}?${t.query}` : listUrl}
          className={`ip-tabs__tab${active === t.key ? ' is-active' : ''}${t.key === 'pending' && t.count > 0 ? ' has-waiting' : ''}`}
          aria-current={active === t.key ? 'page' : undefined}
        >
          {t.label}
          <span className="ip-tabs__count">{compact.format(t.count)}</span>
        </a>
      ))}
    </nav>
  )
}
