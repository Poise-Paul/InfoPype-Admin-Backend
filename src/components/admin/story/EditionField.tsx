'use client'

import type { RelationshipFieldClientComponent } from 'payload'

import { useConfig, useField } from '@payloadcms/ui'
import React, { useEffect, useState } from 'react'

type Edition = { id: number | string; name: string; flag?: string | null; active?: boolean | null }
type Rel = number | string | { id: number | string } | null | undefined

const idOf = (v: Rel) => (v && typeof v === 'object' ? v.id : (v ?? null))
const same = (a: unknown, b: unknown) => a !== null && a !== undefined && String(a) === String(b)

/**
 * "Countries" card on the story: tick every country edition the story runs in; one is HOME
 * (its main address, which Google is pointed to). Rendered for `homeEdition`, and also drives
 * the hidden `editions` field. Works like the Sections card.
 */
export const EditionField: RelationshipFieldClientComponent = ({ path, readOnly }) => {
  const listPath = path.replace(/homeEdition$/, 'editions')
  const homeField = useField<Rel>({ path })
  const listField = useField<Rel[] | null>({ path: listPath })
  const { config } = useConfig()
  const [editions, setEditions] = useState<Edition[] | null>(null)
  const [failed, setFailed] = useState(false)

  const home = idOf(homeField.value)
  const ticked = (listField.value ?? []).map(idOf).filter((v) => v !== null) as (number | string)[]
  if (home !== null && !ticked.some((t) => same(t, home))) ticked.unshift(home)

  useEffect(() => {
    const api = `${config.serverURL ?? ''}${config.routes.api}`
    fetch(`${api}/editions?limit=100&sort=order&depth=0`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: { docs: Edition[] }) => setEditions(d.docs))
      .catch(() => setFailed(true))
  }, [config.serverURL, config.routes.api])

  const save = (list: (number | string)[], nextHome: number | string | null) => {
    listField.setValue(nextHome === null ? list : [nextHome, ...list.filter((id) => !same(id, nextHome))])
    if (!same(nextHome, home)) homeField.setValue(nextHome)
  }

  const toggle = (id: number | string) => {
    if (ticked.some((t) => same(t, id))) {
      const rest = ticked.filter((t) => !same(t, id))
      save(rest, same(id, home) ? (rest[0] ?? null) : home)
    } else {
      save([...ticked, id], home ?? id)
    }
  }

  return (
    <fieldset className={`ip-sections${homeField.showError ? ' ip-sections--error' : ''}`} disabled={readOnly}>
      <legend className="ip-visually-hidden">Countries</legend>
      {failed && <p className="ip-muted">Could not load countries. Reload the page to try again.</p>}
      {editions === null && !failed && <p className="ip-muted">Loading countries…</p>}
      {editions?.map((e) => {
        const isTicked = ticked.some((t) => same(t, e.id))
        const isHome = same(e.id, home)
        return (
          <div key={e.id} className={`ip-sections__item${isTicked ? ' is-ticked' : ''}`}>
            <label className="ip-sections__label">
              <input type="checkbox" checked={isTicked} onChange={() => toggle(e.id)} />
              <span>
                {e.flag ? `${e.flag} ` : ''}
                {e.name}
                {!e.active && <span className="ip-muted"> · not live yet</span>}
              </span>
            </label>
            {isHome ? (
              <span className="ip-sections__primary">Home</span>
            ) : (
              isTicked &&
              !readOnly && (
                <button type="button" className="ip-sections__make" onClick={() => save(ticked, e.id)} aria-label={`Make ${e.name} the home country`}>
                  Make home
                </button>
              )
            )}
          </div>
        )
      })}
      {homeField.showError && <p className="ip-sections__error">{homeField.errorMessage || 'Pick a country.'}</p>}
      <p className="ip-sections__hint">
        Tick every country edition this story should appear in. Home is its main address. Every live story also shows on
        infopype.com.
      </p>
    </fieldset>
  )
}

export default EditionField
