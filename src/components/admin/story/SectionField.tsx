'use client'

import type { RelationshipFieldClientComponent } from 'payload'

import { useConfig, useField } from '@payloadcms/ui'
import React, { useEffect, useState } from 'react'

type Category = { id: number | string; name: string }

/** Figma "Sections" list: every category as a choice. A story belongs to one section. */
export const SectionField: RelationshipFieldClientComponent = ({ path, readOnly }) => {
  const { value, setValue, showError, errorMessage } = useField<number | string | { id: number | string } | null>({ path })
  const { config } = useConfig()
  const [categories, setCategories] = useState<Category[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const api = `${config.serverURL ?? ''}${config.routes.api}`
    fetch(`${api}/categories?limit=200&sort=order&depth=0&select[name]=true`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: { docs: Category[] }) => setCategories(d.docs))
      .catch(() => setFailed(true))
  }, [config.serverURL, config.routes.api])

  const selected = value && typeof value === 'object' ? value.id : value

  return (
    <fieldset className={`ip-sections${showError ? ' ip-sections--error' : ''}`} disabled={readOnly}>
      <legend className="ip-visually-hidden">Section</legend>
      {failed && <p className="ip-muted">Could not load sections. Reload the page to try again.</p>}
      {categories === null && !failed && <p className="ip-muted">Loading sections…</p>}
      {categories?.length === 0 && (
        <p className="ip-muted">
          No sections yet. Add one under <a href={`${config.routes.admin}/collections/categories/create`}>Categories</a>.
        </p>
      )}
      {categories?.map((c) => (
        <label key={c.id} className="ip-sections__item">
          <input
            type="radio"
            name={path}
            checked={String(selected) === String(c.id)}
            onChange={() => setValue(c.id)}
          />
          <span>{c.name}</span>
        </label>
      ))}
      {showError && <p className="ip-sections__error">{errorMessage || 'Pick a section.'}</p>}
    </fieldset>
  )
}

export default SectionField
