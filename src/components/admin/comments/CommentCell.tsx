'use client'

import { useConfig } from '@payloadcms/ui'
import type { DefaultCellComponentProps } from 'payload'
import React from 'react'

/** The comment text (two lines), linking to the comment, with the reason it was held underneath. */
export function CommentCell({ cellData, rowData }: DefaultCellComponentProps) {
  const { config } = useConfig()
  const row = rowData as { id?: number | string; heldReason?: string | null; status?: string; parent?: unknown }
  return (
    <a className="ip-comment-cell" href={`${config.routes.admin}/collections/comments/${row.id}`}>
      <span className="ip-comment-cell__body">
        {row.parent ? <span className="ip-comment-cell__reply">Reply · </span> : null}
        {String(cellData ?? '')}
      </span>
      {row.status === 'pending' && row.heldReason && <span className="ip-comment-cell__held">{row.heldReason}</span>}
    </a>
  )
}

export default CommentCell
