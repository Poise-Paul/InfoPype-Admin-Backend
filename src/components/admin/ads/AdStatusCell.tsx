'use client'

import type { DefaultCellComponentProps } from 'payload'

import React from 'react'

import { adStatus, type AdLike } from './adStatus'

/** Ad Manager "Status" column: Live / Scheduled / Ended / Paused / Not showing, with when. */
export function AdStatusCell({ rowData }: DefaultCellComponentProps) {
  const s = adStatus(rowData as AdLike)
  return (
    <span className="ip-ad-status">
      <span className={`ip-pill ip-pill--${s.tone}`}>{s.label}</span>
      {/* Times are shown in the viewer's own time zone, like the date picker. */}
      <span className="ip-ad-status__detail" suppressHydrationWarning>
        {s.detail}
      </span>
    </span>
  )
}

export default AdStatusCell
