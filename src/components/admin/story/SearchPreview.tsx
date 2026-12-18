'use client'

import { useFormFields } from '@payloadcms/ui'
import React from 'react'

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

/** Google-style preview built from the SEO fields, falling back to the headline and standfirst. */
export const SearchPreview: React.FC<{ siteUrl?: string }> = ({ siteUrl }) => {
  const v = useFormFields(([f]) => ({
    title: str(f.title?.value),
    metaTitle: str(f.metaTitle?.value),
    metaDescription: str(f.metaDescription?.value),
    excerpt: str(f.excerpt?.value),
    subtitle: str(f.subtitle?.value),
    slug: str(f.slug?.value),
  }))

  let host = siteUrl || 'infopype.ng'
  try {
    host = new URL(host.startsWith('http') ? host : `https://${host}`).host
  } catch {
    /* keep as typed */
  }
  const title = v.metaTitle || v.title
  const description = v.metaDescription || v.excerpt || v.subtitle
  const titleLength = title.length

  return (
    <div className="ip-serp">
      <p className="ip-serp__url">
        {host}
        {v.slug ? ` › ${v.slug}` : ' › …'}
      </p>
      <p className="ip-serp__title">{title ? `${clip(title, 60)} | InfoPype` : 'Your headline will appear here'}</p>
      <p className="ip-serp__desc">{description ? clip(description, 160) : 'Add an excerpt or meta description to control this text.'}</p>
      {titleLength > 60 && (
        <p className="ip-serp__warn">Search engines cut titles after about 60 characters ({titleLength} now).</p>
      )}
    </div>
  )
}

export default SearchPreview
