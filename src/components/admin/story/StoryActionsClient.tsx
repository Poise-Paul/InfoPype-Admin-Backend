'use client'

import { useDocumentInfo, useEditDepth, useField, useForm, useFormProcessing, useHotkey } from '@payloadcms/ui'
import React from 'react'

type Status = 'draft' | 'review' | 'scheduled' | 'published'

/**
 * Figma header buttons. Each one saves the form with a status:
 * Save draft → draft, Submit for review → review, Publish now → published (or Schedule → scheduled
 * when the publish date is in the future). The server still sends anyone without
 * "Publish without review" to review, so these buttons cannot bypass permissions.
 */
export function StoryActionsClient({ canPublish }: { canPublish: boolean }) {
  const { submit } = useForm()
  const processing = useFormProcessing()
  const editDepth = useEditDepth()
  const { savedDocumentData } = useDocumentInfo()
  const { value: publishedAt } = useField<string | null>({ path: 'publishedAt' })

  const savedStatus = (savedDocumentData?.status as Status | undefined) ?? 'draft'
  const isLive = savedStatus === 'published' || savedStatus === 'scheduled'
  const future = Boolean(publishedAt && new Date(publishedAt).getTime() > Date.now())

  const save = (status?: Status) => void submit(status ? { overrides: { status } } : undefined)

  // ⌘S / Ctrl+S saves without changing the status, like Payload's own Save button.
  useHotkey({ cmdCtrlKey: true, editDepth, keyCodes: ['s'] }, (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (!processing) save()
  })

  if (isLive) {
    return (
      <div className="ip-story-actions">
        <button type="button" className="ip-button" disabled={processing} onClick={() => save('draft')}>
          Unpublish to draft
        </button>
        <button type="button" className="ip-button ip-button--primary" disabled={processing} onClick={() => save()}>
          {processing ? 'Saving…' : savedStatus === 'scheduled' ? 'Update schedule' : 'Update story'}
        </button>
      </div>
    )
  }

  return (
    <div className="ip-story-actions">
      <button type="button" className="ip-button" disabled={processing} onClick={() => save('draft')}>
        Save draft
      </button>
      {(!canPublish || savedStatus !== 'review') && (
        <button
          type="button"
          className={`ip-button${canPublish ? '' : ' ip-button--primary'}`}
          disabled={processing}
          onClick={() => save('review')}
        >
          {savedStatus === 'review' ? 'Update review copy' : 'Submit for review'}
        </button>
      )}
      {canPublish && (
        <button
          type="button"
          className="ip-button ip-button--primary"
          disabled={processing}
          onClick={() => save(future ? 'scheduled' : 'published')}
        >
          {processing ? 'Saving…' : future ? 'Schedule' : 'Publish now'}
        </button>
      )}
    </div>
  )
}

export default StoryActionsClient
