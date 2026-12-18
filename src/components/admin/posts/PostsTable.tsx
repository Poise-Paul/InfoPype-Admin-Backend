'use client'

import { toast } from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import React, { useEffect, useState } from 'react'

import { Icon } from '../icons'

export type PostRow = {
  id: string
  title: string
  status: string
  section: string | null
  moreSections: number
  author: string | null
  views: string | null
  date: string
  dateTitle: string
  thumb: string | null
  trending: boolean
  breaking: boolean
  top: boolean
}

type Props = {
  rows: PostRow[]
  adminRoute: string
  apiRoute: string
  sections: { id: string; name: string }[]
  canDelete: boolean
  canPin: boolean
  emptyText: string
  footer: React.ReactNode
}

const STATUS: Record<string, { label: string; tone: string }> = {
  published: { label: 'Published', tone: 'green' },
  scheduled: { label: 'Scheduled', tone: 'blue' },
  review: { label: 'In review', tone: 'amber' },
  draft: { label: 'Draft', tone: 'grey' },
}

/** The stories table: selection, the black bulk-action bar, and edit / delete on each row. */
export function PostsTable({ rows, adminRoute, apiRoute, sections, canDelete, canPin, emptyText, footer }: Props) {
  const router = useRouter()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)

  // A new page of results clears the selection.
  useEffect(() => setSelected(new Set()), [rows])

  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id))
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const toggleAll = () => setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.id)))

  const run = async (ids: string[], method: 'PATCH' | 'DELETE', body: Record<string, unknown> | null, done: string) => {
    if (!ids.length || busy) return
    setBusy(true)
    try {
      const q = new URLSearchParams()
      ids.forEach((id, i) => q.set(`where[id][in][${i}]`, id))
      const res = await fetch(`${apiRoute}/posts?${q.toString()}`, {
        method,
        credentials: 'include',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      })
      const json = (await res.json().catch(() => ({}))) as { docs?: unknown[]; errors?: { message?: string }[]; message?: string }
      const ok = json.docs?.length ?? 0
      const failed = json.errors?.length ?? 0
      if (!res.ok && !ok) throw new Error(json.errors?.[0]?.message || json.message || `Request failed (${res.status})`)
      if (failed) toast.warning(`${done} ${ok} of ${ids.length}. ${json.errors?.[0]?.message ?? 'Some stories were not changed.'}`)
      else toast.success(`${done} ${ok} ${ok === 1 ? 'story' : 'stories'}.`)
      setSelected(new Set())
      router.refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  const ids = [...selected]
  const remove = (targets: string[], label: string) => {
    if (window.confirm(`Delete ${label}? This cannot be undone.`)) void run(targets, 'DELETE', null, 'Deleted')
  }

  return (
    <div className="ip-card ip-posts__card">
      {selected.size > 0 && (
        <div className="ip-bulk" role="toolbar" aria-label="Bulk actions">
          <strong className="ip-bulk__count">{selected.size} selected</strong>
          {canPin && (
            <button type="button" disabled={busy} onClick={() => run(ids, 'PATCH', { pinTrending: true }, 'Marked as trending:')}>
              Mark as trending
            </button>
          )}
          {canPin && (
            <button type="button" disabled={busy} onClick={() => run(ids, 'PATCH', { pinTopStories: true }, 'Pinned to Top Stories:')}>
              Pin to Top Stories
            </button>
          )}
          <label className="ip-bulk__section">
            <span className="ip-visually-hidden">Change section</span>
            <select
              disabled={busy}
              value=""
              onChange={(e) => e.target.value && run(ids, 'PATCH', { category: Number(e.target.value) || e.target.value, sections: [Number(e.target.value) || e.target.value] }, 'Moved')}
            >
              <option value="">Change section…</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="ip-bulk__clear" onClick={() => setSelected(new Set())}>
            Clear
          </button>
          {canDelete && (
            <button
              type="button"
              className="ip-bulk__delete"
              disabled={busy}
              onClick={() => remove(ids, `${ids.length} ${ids.length === 1 ? 'story' : 'stories'}`)}
            >
              <Icon name="trash" size={16} /> Delete
            </button>
          )}
        </div>
      )}

      <div className="ip-posts__scroll">
        <table className="ip-posts__table">
          <thead>
            <tr>
              <th className="ip-posts__check">
                <input type="checkbox" aria-label="Select all on this page" checked={allChecked} onChange={toggleAll} disabled={!rows.length} />
              </th>
              <th>Headline</th>
              <th>Section</th>
              <th>Author</th>
              <th>Status</th>
              <th className="ip-posts__num">Views</th>
              <th>Date</th>
              <th>
                <span className="ip-visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="ip-posts__empty">
                  {emptyText}
                </td>
              </tr>
            )}
            {rows.map((r) => {
              const edit = `${adminRoute}/collections/posts/${r.id}`
              const st = STATUS[r.status] ?? STATUS.draft
              return (
                <tr key={r.id} className={selected.has(r.id) ? 'is-selected' : undefined}>
                  <td className="ip-posts__check">
                    <input type="checkbox" aria-label={`Select “${r.title}”`} checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
                  </td>
                  <td>
                    <a href={edit} className="ip-posts__headline">
                      {r.thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={r.thumb} alt="" className="ip-posts__thumb" loading="lazy" />
                      ) : (
                        <span className="ip-posts__thumb ip-posts__thumb--empty">
                          <Icon name="image" size={18} />
                        </span>
                      )}
                      <span>
                        <span className="ip-posts__title">{r.title}</span>
                        {(r.trending || r.breaking || r.top) && (
                          <span className="ip-posts__flags">
                            {r.breaking && (
                              <span className="ip-posts__flag">
                                <Icon name="zap" size={12} /> Breaking
                              </span>
                            )}
                            {r.top && (
                              <span className="ip-posts__flag ip-posts__flag--top">
                                <Icon name="pin" size={12} /> Top story
                              </span>
                            )}
                            {r.trending && (
                              <span className="ip-posts__flag">
                                <Icon name="flame" size={12} /> Trending
                              </span>
                            )}
                          </span>
                        )}
                      </span>
                    </a>
                  </td>
                  <td>
                    {r.section ? (
                      <span className="ip-posts__sections">
                        <span className="ip-posts__section">{r.section}</span>
                        {r.moreSections > 0 && (
                          <span className="ip-posts__more" title={`Also in ${r.moreSections} more ${r.moreSections === 1 ? 'section' : 'sections'}`}>
                            +{r.moreSections}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="ip-muted">No section</span>
                    )}
                  </td>
                  <td>{r.author ?? <span className="ip-muted">—</span>}</td>
                  <td>
                    <span className={`ip-pill ip-pill--${st.tone}`}>{st.label}</span>
                  </td>
                  <td className="ip-posts__num">{r.views ?? <span className="ip-muted">—</span>}</td>
                  <td className="ip-posts__date" title={r.dateTitle}>
                    {r.date}
                  </td>
                  <td>
                    <div className="ip-posts__actions">
                      <a href={edit} aria-label={`Edit “${r.title}”`} title="Edit">
                        <Icon name="pencil" size={17} />
                      </a>
                      {canDelete && (
                        <button type="button" aria-label={`Delete “${r.title}”`} title="Delete" disabled={busy} onClick={() => remove([r.id], `“${r.title}”`)}>
                          <Icon name="trash" size={17} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="ip-posts__foot">{footer}</div>
    </div>
  )
}
