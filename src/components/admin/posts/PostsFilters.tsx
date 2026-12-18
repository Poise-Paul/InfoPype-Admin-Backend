'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import React, { useEffect, useState } from 'react'

import { Icon } from '../icons'

type Option = { id: string; name: string }

type Props = {
  search: string
  section: string
  author: string
  range: string
  sections: Option[]
  authors: Option[]
  showAuthors: boolean
}

/** Search box and the three dropdowns above the stories table. Every change goes into the address bar. */
export function PostsFilters({ search, section, author, range, sections, authors, showAuthors }: Props) {
  const pathname = usePathname()
  const params = useSearchParams()
  const [term, setTerm] = useState(search)
  const [pending, setPending] = useState(false)

  useEffect(() => setTerm(search), [search])

  const apply = (changes: Record<string, string>) => {
    // Only our own filters are carried over. A full page load is used on purpose: Payload's list
    // wrapper keeps its own copy of the query and would put the old address back after a soft navigation.
    const q = new URLSearchParams()
    for (const k of ['status', 'search', 'section', 'author', 'range']) {
      const v = k in changes ? changes[k] : params?.get(k)
      if (v && v !== 'all') q.set(k, v)
    }
    const s = q.toString()
    setPending(true)
    window.location.assign(s ? `${pathname}?${s}` : pathname)
  }

  return (
    <div className={`ip-filters${pending ? ' is-loading' : ''}`} role="search">
      <label className="ip-filters__search">
        <Icon name="search" size={16} />
        <span className="ip-visually-hidden">Search stories</span>
        <input
          type="search"
          value={term}
          placeholder={showAuthors ? 'Search by headline or author, then Enter' : 'Search by headline, then Enter'}
          enterKeyHint="search"
          onChange={(e) => {
            setTerm(e.target.value)
            // The browser's clear (×) button empties the box: show everything again.
            if (!e.target.value && search) apply({ search: '' })
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && term.trim() !== search) apply({ search: term.trim() })
          }}
        />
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
