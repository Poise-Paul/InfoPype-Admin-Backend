'use client'

import type { UIFieldClientComponent } from 'payload'

import { useConfig, useDocumentInfo, useFormFields } from '@payloadcms/ui'
import React, { useEffect, useMemo, useState } from 'react'

type Node = { text?: string; children?: Node[] }

function collectText(node: Node | undefined, out: string[]) {
  if (!node) return
  if (typeof node.text === 'string') out.push(node.text)
  node.children?.forEach((c) => collectText(c, out))
  if (node.children?.length) out.push(' ')
}

const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })
const compact = new Intl.NumberFormat('en-NG', { notation: 'compact', maximumFractionDigits: 1 })
const n = (v: number) => compact.format(v).toLowerCase()

const REACTIONS = [
  { key: 'fire', emoji: '🔥', label: 'Fire' },
  { key: 'laugh', emoji: '😂', label: 'Funny' },
  { key: 'wow', emoji: '😮', label: 'Wow' },
  { key: 'angry', emoji: '😡', label: 'Angry' },
  { key: 'pray', emoji: '🙏', label: 'Praying' },
] as const

type Engagement = {
  reactions: Record<(typeof REACTIONS)[number]['key'], number>
  comments: { live: number; waiting: number }
  commentsOpen: boolean
  canModerate: boolean
}

/** Reader reactions and comments for a saved story, from /api/stats/story/:id. */
function Engagement({ id }: { id: string | number }) {
  const { config } = useConfig()
  const [data, setData] = useState<Engagement | null>(null)

  useEffect(() => {
    let alive = true
    fetch(`${config.serverURL}${config.routes.api}/stats/story/${id}`, { credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && d && setData(d))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [id, config.serverURL, config.routes.api])

  if (!data) return null
  const total = REACTIONS.reduce((sum, r) => sum + (data.reactions[r.key] ?? 0), 0)
  const commentsUrl = `${config.routes.admin}/collections/comments?where[post][equals]=${id}`

  return (
    <div className="ip-story-engagement">
      <div className="ip-story-engagement__row" aria-label="Reader reactions">
        <span className="ip-story-engagement__label">Reactions</span>
        {REACTIONS.map((r) => (
          <span key={r.key} className="ip-story-engagement__chip" title={`${r.label}: ${(data.reactions[r.key] ?? 0).toLocaleString('en-NG')}`}>
            <span aria-hidden>{r.emoji}</span> {n(data.reactions[r.key] ?? 0)}
            <span className="ip-visually-hidden"> {r.label}</span>
          </span>
        ))}
        <span className="ip-story-engagement__total">{total.toLocaleString('en-NG')} total</span>
      </div>
      <div className="ip-story-engagement__row">
        <span className="ip-story-engagement__label">Comments</span>
        {data.commentsOpen ? (
          <span>
            {data.comments.live.toLocaleString('en-NG')} live
            {data.comments.waiting > 0 && (
              <>
                {' · '}
                <strong className="ip-story-engagement__waiting">{data.comments.waiting.toLocaleString('en-NG')} waiting</strong>
              </>
            )}
          </span>
        ) : (
          <span>Switched off for this story</span>
        )}
        {data.canModerate && data.comments.live + data.comments.waiting > 0 && (
          <a href={commentsUrl} className="ip-story-engagement__link">
            Moderate →
          </a>
        )}
      </div>
    </div>
  )
}

/** "612 words · 4 min read" under the story body, when it was last saved, and (once saved) reader reactions and comments. */
export const StoryStats: UIFieldClientComponent = () => {
  const content = useFormFields(([fields]) => fields.content?.value) as { root?: Node } | undefined
  const { savedDocumentData, id } = useDocumentInfo()

  const words = useMemo(() => {
    const parts: string[] = []
    collectText(content?.root, parts)
    return parts.join('').split(/\s+/).filter(Boolean).length
  }, [content])

  const updatedAt = savedDocumentData?.updatedAt as string | undefined

  return (
    <>
      <div className="ip-story-stats">
        <span>
          {words.toLocaleString('en-NG')} {words === 1 ? 'word' : 'words'} · {Math.max(1, Math.ceil(words / 220))} min read
        </span>
        {updatedAt && <span>Last saved {timeFmt.format(new Date(updatedAt))}</span>}
      </div>
      {id && <Engagement id={id} />}
    </>
  )
}

export default StoryStats
