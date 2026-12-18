'use client'

import { usePathname, useRouter } from 'next/navigation'
import React, { useEffect, useRef, useState, useTransition } from 'react'

import { Icon } from '../icons'

type Option = { id: string; name: string }

type Props = {
  status: string
  page: number
  search: string
  section: string
  author: string
  range: string
  sections: Option[]
  authors: Option[]
  showAuthors: boolean
}

/** How long typing must pause before the list updates. */
const TYPING_PAUSE_MS = 450

/**
 * Search box and the three dropdowns above the stories table. Every change goes into the address bar.
 *
 * The search box filters as you type: after a short pause the list is re-rendered in place
 * (no page reload), so the cursor and anything typed meanwhile are kept. The dropdowns do a
 * full page load, as before.
 *
 * Payload's list wrapper keeps its own copy of the address and writes it back after an in-place
 * update, which can drop or revive our filters. So the current filters always come from the
 * server (these props), never from the address bar, and the address is put right after each update.
 */
export function PostsFilters({ status, page, search, section, author, range, sections, authors, showAuthors }: Props) {
  const pathname = usePathname()
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [term, setTerm] = useState(search)
  const [reloading, setReloading] = useState(false)
  const [searching, startSearch] = useTransition()

  const urlFor = (changes: Record<string, string>) => {
    const current: Record<string, string> = { status, search, section, author, range, p: String(page) }
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries({ ...current, ...changes })) {
      if (!v || v === 'all' || (k === 'p' && v === '1')) continue
      q.set(k, v)
    }
    const s = q.toString()
    return s ? `${pathname}?${s}` : pathname
  }

  /** Dropdowns and "Clear filters": a full page load. */
  const apply = (changes: Record<string, string>) => {
    setReloading(true)
    window.location.assign(urlFor({ ...changes, p: '1' }))
  }

  /** Search: update the list in place. */
  const runSearch = (value: string) => {
    if (value === search) return
    startSearch(() => router.replace(urlFor({ search: value, p: '1' }), { scroll: false }))
  }

  // Search after a pause in typing.
  useEffect(() => {
    const value = term.trim()
    if (value === search) return
    const timer = setTimeout(() => runSearch(value), TYPING_PAUSE_MS)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, search])

  // When the filters change from outside the box (e.g. Clear filters), show the new search,
  // but never overwrite what someone is still typing.
  useEffect(() => {
    if (document.activeElement !== inputRef.current) setTerm(search)
  }, [search])

  // Put the address right once the new list has arrived (after Payload's own address sync).
  useEffect(() => {
    const url = urlFor({})
    const timer = setTimeout(() => {
      if (window.location.pathname + window.location.search !== url) window.history.replaceState(null, '', url)
    }, 0)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, page, search, section, author, range])

  return (
    <div className={`ip-filters${reloading ? ' is-loading' : ''}`} role="search">
      <label className="ip-filters__search">
        <Icon name="search" size={16} />
        <span className="ip-visually-hidden">Search stories</span>
        <input
          ref={inputRef}
          type="search"
          value={term}
          placeholder={showAuthors ? 'Search by headline or author' : 'Search by headline'}
          enterKeyHint="search"
          aria-busy={searching || undefined}
          onChange={(e) => setTerm(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') runSearch(term.trim())
          }}
        />
        {searching && <span className="ip-filters__spinner" aria-hidden />}
      </label>

      <label className="ip-filters__select">
        <span className="ip-visually-hidden">Section</span>
        <select value={section} onChange={(e) => apply({ section: e.target.value })}>
          <option value="">All sections</option>
          {sections.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>

      {showAuthors && (
        <label className="ip-filters__select">
          <span className="ip-visually-hidden">Author</span>
          <select value={author} onChange={(e) => apply({ author: e.target.value })}>
            <option value="">All authors</option>
            {authors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="ip-filters__select">
        <span className="ip-visually-hidden">Date</span>
        <select value={range} onChange={(e) => apply({ range: e.target.value })}>
          <option value="all">Any time</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="90d">Last 90 days</option>
        </select>
      </label>

      {(search || section || author || range !== 'all') && (
        <button type="button" className="ip-filters__clear" onClick={() => apply({ search: '', section: '', author: '', range: '' })}>
          Clear filters
        </button>
      )}
    </div>
  )
}
