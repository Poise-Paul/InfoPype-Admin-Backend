import type { SanitizedPermissions, ServerProps } from 'payload'
import React from 'react'

import { HeaderSearch } from './HeaderSearch'
import { Icon } from './icons'

/** Figma top bar: story search, "View site" and the orange "New post" button. */
export function HeaderActions({ payload, permissions }: ServerProps & { permissions?: SanitizedPermissions }) {
  if (!payload) return null
  const admin = payload.config.routes.admin
  const siteUrl = (process.env.NEWS_SITE_URL ?? '').split(',')[0]?.trim()
  const canCreatePost = Boolean(permissions?.collections?.posts?.create)

  return (
    <div className="ip-topbar">
      {permissions?.collections?.posts?.read && <HeaderSearch postsUrl={`${admin}/collections/posts`} />}
      {siteUrl && (
        <a href={siteUrl} target="_blank" rel="noreferrer" className="ip-topbar__site">
          View site <Icon name="external" size={13} />
        </a>
      )}
      {canCreatePost && (
        <a href={`${admin}/collections/posts/create`} className="ip-topbar__new">
          <Icon name="plus" size={16} /> New post
        </a>
      )}
    </div>
  )
}

export default HeaderActions
