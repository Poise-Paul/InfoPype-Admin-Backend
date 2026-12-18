import type { Payload } from 'payload'
import React from 'react'

import { CommentTabsClient, type CommentTab } from './CommentTabsClient'

/** Waiting / Live / Reported / Hidden / All tabs with counts, above the Comments table. */
export async function CommentTabs({ payload }: { payload?: Payload }) {
  if (!payload) return null
  const count = (where: Record<string, unknown> | undefined) =>
    payload
      .count({ collection: 'comments', where: where as never, overrideAccess: true })
      .then((r) => r.totalDocs)
      .catch(() => 0)
  const [waiting, live, reported, hidden, all] = await Promise.all([
    count({ status: { equals: 'pending' } }),
    count({ status: { equals: 'live' } }),
    count({ reports: { greater_than: 0 } }),
    count({ status: { equals: 'hidden' } }),
    count(undefined),
  ])
  const tabs: CommentTab[] = [
    { key: 'pending', label: 'Waiting', count: waiting, query: 'where[status][equals]=pending' },
    { key: 'live', label: 'Live', count: live, query: 'where[status][equals]=live' },
    { key: 'reported', label: 'Reported', count: reported, query: 'where[reports][greater_than]=0' },
    { key: 'hidden', label: 'Hidden', count: hidden, query: 'where[status][equals]=hidden' },
    { key: 'all', label: 'All', count: all, query: '' },
  ]
  return <CommentTabsClient tabs={tabs} listUrl={`${payload.config.routes.admin}/collections/comments`} />
}

export default CommentTabs
