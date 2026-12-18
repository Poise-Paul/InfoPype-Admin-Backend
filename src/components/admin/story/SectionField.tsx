'use client'

import type { RelationshipFieldClientComponent } from 'payload'

import { useAuth, useConfig, useDocumentDrawer, useField } from '@payloadcms/ui'
import React, { useCallback, useEffect, useState } from 'react'

type Category = { id: number | string; name: string }
type Rel = number | string | { id: number | string } | null | undefined

const idOf = (v: Rel) => (v && typeof v === 'object' ? v.id : (v ?? null))
const same = (a: unknown, b: unknown) => a !== null && a !== undefined && String(a) === String(b)

/**
 * Figma "Sections" card: tick every section the story belongs in; one of them is PRIMARY
 * (the story's home section). Rendered for the `category` field (primary) and also drives the
 * hidden `sections` field. "New section" opens the category form in a drawer, so nothing is lost.
 */
export const SectionField: RelationshipFieldClientComponent = ({ path, readOnly }) => {
  const sectionsPath = path.replace(/category$/, 'sections')
  const primaryField = useField<Rel>({ path })
  const listField = useField<Rel[] | null>({ path: sectionsPath })
  const { config } = useConfig()
  const { permissions } = useAuth()
  const canCreate = Boolean(permissions?.collections?.categories?.create)
  const [categories, setCategories] = useState<Category[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [SectionDrawer, , { openDrawer, closeDrawer }] = useDocumentDrawer({ collectionSlug: 'categories' })

  const primary = idOf(primaryField.value)
  const ticked = (listField.value ?? []).map(idOf).filter((v) => v !== null) as (number | string)[]
  if (primary !== null && !ticked.some((t) => same(t, primary))) ticked.unshift(primary)

  const load = useCallback(() => {
    const api = `${config.serverURL ?? ''}${config.routes.api}`
    return fetch(`${api}/categories?limit=200&sort=order&depth=0&select[name]=true`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: { docs: Category[] }) => {
        setCategories(d.docs)
        setFailed(false)
      })
      .catch(() => setFailed(true))
  }, [config.serverURL, config.routes.api])

  useEffect(() => {
    void load()
  }, [load])

  /** Write both fields: the ticked list (primary first) and the primary section. */
  const save = (list: (number | string)[], nextPrimary: number | string | null) => {
    const ordered = nextPrimary === null ? list : [nextPrimary, ...list.filter((id) => !same(id, nextPrimary))]
    listField.setValue(ordered)
    if (!same(nextPrimary, primary)) primaryField.setValue(nextPrimary)
  }

  const toggle = (id: number | string) => {
    if (ticked.some((t) => same(t, id))) {
      const rest = ticked.filter((t) => !same(t, id))
      save(rest, same(id, primary) ? (rest[0] ?? null) : primary)
    } else {
      save([...ticked, id], primary ?? id)
    }
  }

  const showError = primaryField.showError

  return (
    <fieldset className={`ip-sections${showError ? ' ip-sections--error' : ''}`} disabled={readOnly}>
      <legend className="ip-visually-hidden">Sections</legend>
      {failed && <p className="ip-muted">Could not load sections. Reload the page to try again.</p>}
      {categories === null && !failed && <p className="ip-muted">Loading sections…</p>}
      {categories?.length === 0 && (
        <p className="ip-muted">No sections yet.{canCreate ? ' Add the first one below.' : ''}</p>
      )}
      {categories?.map((c) => {
        const isTicked = ticked.some((t) => same(t, c.id))
        const isPrimary = same(c.id, primary)
        return (
          <div key={c.id} className={`ip-sections__item${isTicked ? ' is-ticked' : ''}`}>
            <label className="ip-sections__label">
              <input type="checkbox" checked={isTicked} onChange={() => toggle(c.id)} />
              <span>{c.name}</span>
            </label>
            {isPrimary ? (
              <span className="ip-sections__primary">Primary</span>
            ) : (
              isTicked &&
              !readOnly && (
                <button
                  type="button"
                  className="ip-sections__make"
                  onClick={() => save(ticked, c.id)}
                  aria-label={`Make ${c.name} the primary section`}
                >
                  Make primary
                </button>
              )
            )}
          </div>
        )
      })}
      {showError && <p className="ip-sections__error">{primaryField.errorMessage || 'Pick a section.'}</p>}
      <p className="ip-sections__hint">
        Tick every section the story should appear in. The primary one is its home on the site. Needed before review or
        publishing.
      </p>

      {canCreate && !readOnly && (
        <>
          <button type="button" className="ip-sections__add" onClick={openDrawer}>
            + New section
          </button>
          <SectionDrawer
            onSave={({ doc, operation }) => {
              if (operation !== 'create') return
              const created = doc as unknown as Category
              setCategories((prev) => [...(prev ?? []), created])
              save([...ticked, created.id], primary ?? created.id)
              closeDrawer()
              void load() // re-sync order with the server
            }}
          />
        </>
      )}
    </fieldset>
  )
}

export default SectionField
