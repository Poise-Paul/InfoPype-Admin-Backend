import type { PayloadRequest, ServerProps } from 'payload'
import React from 'react'

import { getPermissions } from '../../../access/permissions'
import { StoryActionsClient } from './StoryActionsClient'

/** Replaces the story Save button. Works out on the server whether this person may publish. */
export async function StoryActions({ payload, user }: ServerProps) {
  let canPublish = false
  if (payload && user) {
    const perms = await getPermissions({ payload, user, context: {} } as unknown as PayloadRequest)
    canPublish = perms.has('storiesPublish')
  }
  return <StoryActionsClient canPublish={canPublish} />
}

export default StoryActions
