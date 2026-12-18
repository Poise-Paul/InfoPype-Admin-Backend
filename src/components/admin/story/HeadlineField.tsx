'use client'

import type { TextFieldClientComponent } from 'payload'

import { useField } from '@payloadcms/ui'
import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react'

/**
 * Figma headline: large display type that wraps onto as many lines as it needs
 * (Payload's text input is a single line, so long headlines were cut off).
 * Line breaks are not allowed: Enter is ignored and pasted newlines become spaces.
 */
export const HeadlineField: TextFieldClientComponent = ({ path, field, readOnly }) => {
  const { value, setValue, showError, errorMessage } = useField<string>({ path })
  const ref = useRef<HTMLTextAreaElement>(null)
  const max = (field as { maxLength?: number }).maxLength

  const fit = useCallback(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [])

  useLayoutEffect(fit, [value, fit])

  // Measure again once the display font has loaded and whenever the column changes width.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    void document.fonts?.ready.then(fit)
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [fit])

  return (
    <div className={`field-type text ip-story-title${showError ? ' error' : ''}`}>
      <label className="ip-visually-hidden" htmlFor={`field-${path}`}>
        Headline
      </label>
      <textarea
        ref={ref}
        id={`field-${path}`}
        name={path}
        rows={1}
        value={value ?? ''}
        readOnly={readOnly}
        maxLength={max}
        placeholder="Write a headline…"
        onChange={(e) => setValue(e.target.value.replace(/\s*\n\s*/g, ' '))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.preventDefault()
        }}
      />
      {showError && <p className="ip-story-title__error">{errorMessage || 'A headline is required.'}</p>}
    </div>
  )
}

export default HeadlineField
