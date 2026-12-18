import type { DefaultCellComponentProps } from 'payload'

import React from 'react'

/** Yes/no column shown as a pill ("● Live" / "● Off") instead of Payload's raw true/false. */
export function BoolCell({ cellData, on = 'Yes', off = 'No' }: DefaultCellComponentProps & { on?: string; off?: string }) {
  return cellData ? <span className="ip-pill ip-pill--green">{on}</span> : <span className="ip-pill ip-pill--grey">{off}</span>
}

export default BoolCell

/** A select column (status) shown as a coloured pill. `tones` maps each value to a pill colour. */
export function StatusCell({
  cellData,
  tones = {},
  labels = {},
}: DefaultCellComponentProps & { tones?: Record<string, string>; labels?: Record<string, string> }) {
  const value = String(cellData ?? '')
  if (!value) return null
  return <span className={`ip-pill ip-pill--${tones[value] ?? 'grey'}`}>{labels[value] ?? value}</span>
}
