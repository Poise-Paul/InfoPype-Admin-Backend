'use client'

import type { UIFieldClientComponent } from 'payload'

import { useDocumentInfo, useFormFields } from '@payloadcms/ui'
import React from 'react'

import { adStatus } from './adStatus'

const EXPLAIN: Record<string, string> = {
  live: 'Showing on the news site now.',
  scheduled: 'Saved, but not showing yet. Change the start date to run it sooner.',
  ended: 'No longer showing. Move the end date to run it again.',
  paused: 'Not showing.',
  incomplete: 'Not showing until this is filled in.',
}

/** Edit page sidebar: the same status as the list, updating as you change the dates. */
export const AdStatusField: UIFieldClientComponent = () => {
  const { id } = useDocumentInfo()
  const ad = useFormFields(([f]) => ({
    active: f.active?.value as boolean | undefined,
    startDate: f.startDate?.value as string | undefined,
    endDate: f.endDate?.value as string | undefined,
    type: f.type?.value as string | undefined,
    headline: f.headline?.value as string | undefined,
    image: f.image?.value,
    code: f.code?.value as string | undefined,
  }))
  const s = adStatus(ad)
  return (
    <div className="ip-ad-status-field">
      <span className="ip-ad-status-field__label">Status{id ? '' : ' after saving'}</span>
      <span className={`ip-pill ip-pill--${s.tone}`}>{s.label}</span>
      <p className="ip-ad-status-field__detail">
        {s.detail}. {EXPLAIN[s.key]}
      </p>
    </div>
  )
}

export default AdStatusField
