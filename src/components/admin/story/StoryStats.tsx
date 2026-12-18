'use client'

import type { UIFieldClientComponent } from 'payload'

import { useDocumentInfo, useFormFields } from '@payloadcms/ui'
import React, { useMemo } from 'react'

type Node = { text?: string; children?: Node[] }

function collectText(node: Node | undefined, out: string[]) {
  if (!node) return
  if (typeof node.text === 'string') out.push(node.text)
  node.children?.forEach((c) => collectText(c, out))
  if (node.children?.length) out.push(' ')
}

const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })

/** "612 words · 4 min read" under the story body, plus when it was last saved. */
export const StoryStats: UIFieldClientComponent = () => {
  const content = useFormFields(([fields]) => fields.content?.value) as { root?: Node } | undefined
  const { savedDocumentData } = useDocumentInfo()

  const words = useMemo(() => {
    const parts: string[] = []
    collectText(content?.root, parts)
    return parts.join('').split(/\s+/).filter(Boolean).length
  }, [content])

  const updatedAt = savedDocumentData?.updatedAt as string | undefined

  return (
    <div className="ip-story-stats">
      <span>
        {words.toLocaleString('en-NG')} {words === 1 ? 'word' : 'words'} · {Math.max(1, Math.ceil(words / 220))} min read
      </span>
      {updatedAt && <span>Last saved {timeFmt.format(new Date(updatedAt))}</span>}
    </div>
  )
}

export default StoryStats
