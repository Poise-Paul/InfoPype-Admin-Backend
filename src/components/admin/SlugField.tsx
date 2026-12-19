'use client'

import type { TextFieldClientComponent } from 'payload'

import { TextInput, useDocumentInfo, useField, useFormFields } from '@payloadcms/ui'
import React, { useEffect, useState } from 'react'

import { slugify } from '../../lib/slugify'

/** While typing: lower case, hyphens for spaces and symbols, but keep a trailing hyphen so "lagos " can become "lagos-news". */
const tidy = (v: string) =>
  v
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, '-and-')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 96)

/**
 * Slug box that fills itself in from the name (or headline) as you type, e.g. "Lagos News" → "lagos-news".
 * - New items follow the name until you type in the slug yourself; empty it to follow the name again.
 * - Saved items keep their slug (changing it breaks links people have shared); "Match the name" updates it on request.
 */
export const SlugField: TextFieldClientComponent = (props) => {
  const { path, field } = props
  const from = (props as { from?: string }).from ?? 'name'
  const { id } = useDocumentInfo()
  const { value, setValue, showError } = useField<string>({ path })
  const source = useFormFields(([fields]) => fields[from]?.value) as string | undefined
  const [follow, setFollow] = useState(() => !id && !value)

  const fromSource = slugify(source ?? '')

  useEffect(() => {
    if (follow && fromSource !== (value ?? '')) setValue(fromSource)
  }, [follow, fromSource, value, setValue])

  const what = from === 'title' ? 'headline' : 'name'
  const differs = !!fromSource && fromSource !== value

  return (
    <div className="ip-slug-field">
      <TextInput
        path={path}
        label={typeof field?.label === 'string' ? field.label : 'Slug'}
        value={value ?? ''}
        showError={showError}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
          const next = tidy(e.target.value)
          setValue(next)
          // Typing your own slug stops it following the name; clearing it starts again.
          setFollow(!next && !id)
        }}
        description={
          follow
            ? `Web address. Fills in from the ${what} as you type; you can change it.`
            : id
              ? 'Web address. Changing it on a published page breaks links people have already shared.'
              : `Web address. Clear it to fill it in from the ${what} again.`
        }
      />
      {!follow && differs && (
        <button type="button" className="ip-slug-field__match" onClick={() => setValue(fromSource)}>
          Match the {what}: <code>{fromSource}</code>
        </button>
      )}
    </div>
  )
}

export default SlugField
