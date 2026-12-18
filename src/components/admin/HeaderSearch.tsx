'use client'

import React, { useEffect, useRef, useState } from 'react'

import { Icon } from './icons'

/** Searches stories (title, subtitle, slug) through the posts list. ⌘K / Ctrl+K focuses it. */
export function HeaderSearch({ postsUrl }: { postsUrl: string }) {
  const [q, setQ] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <form
      className="ip-search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        const term = q.trim()
        window.location.assign(term ? `${postsUrl}?search=${encodeURIComponent(term)}` : postsUrl)
      }}
    >
      <Icon name="search" size={16} />
      <input
        ref={inputRef}
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search stories…"
        aria-label="Search stories"
      />
      <kbd>⌘K</kbd>
    </form>
  )
}

export default HeaderSearch
