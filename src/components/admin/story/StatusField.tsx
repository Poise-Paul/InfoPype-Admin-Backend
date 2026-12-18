'use client'

import type { SelectFieldClientComponent } from 'payload'

import { useField } from '@payloadcms/ui'
import React from 'react'

const LABELS: Record<string, { label: string; tone: string }> = {
  draft: { label: 'Draft', tone: '' },
  review: { label: 'In review', tone: 'ip-pill--amber' },
  scheduled: { label: 'Scheduled', tone: 'ip-pill--blue' },
  published: { label: 'Published', tone: 'ip-pill--green' },
}

/** Read-only status row for the Publish card. The header buttons change the status. */
export const StatusField: SelectFieldClientComponent = ({ path }) => {
  const { value } = useField<string>({ path })
  const s = LABELS[value ?? 'draft'] ?? LABELS.draft
  return (
    <div className="ip-story-row">
      <span className="ip-story-row__label">Status</span>
      <span className={`ip-pill ${s.tone}`}>{s.label}</span>
    </div>
  )
}

export default StatusField
