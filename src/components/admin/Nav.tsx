import type { PayloadRequest, SanitizedPermissions, ServerProps, VisibleEntities } from 'payload'
import React from 'react'

import { getPermissions, ROLE_LABELS, type Role } from '../../access/permissions'
import { NavClient, type NavGroup } from './NavClient'

type Props = ServerProps & { permissions?: SanitizedPermissions; visibleEntities?: VisibleEntities }

const compact = new Intl.NumberFormat('en-NG', { notation: 'compact', maximumFractionDigits: 1 })

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || '?'

/** Figma sidebar: dark, grouped Main / Growth / System, counts, and the signed-in user at the bottom. */
export async function Nav(props: Props) {
  const { payload, user, permissions, visibleEntities } = props
  if (!payload || !user) return null

  const admin = payload.config.routes.admin
  const req = { payload, user, context: {} } as unknown as PayloadRequest
  const perms = await getPermissions(req)
  const sees = (slug: string) => visibleEntities?.collections.includes(slug as never) ?? false
  const seesGlobal = (slug: string) => visibleEntities?.globals.includes(slug as never) ?? false
  const canCreatePost = Boolean(permissions?.collections?.posts?.create)
  const editsAny = perms.has('storiesEditAny')

  const [postCount, reviewCount, waitingComments] = await Promise.all([
    sees('posts')
      ? payload
          .count({
            collection: 'posts',
            overrideAccess: false,
            user,
            where: editsAny ? undefined : { author: { equals: user.id } },
          })
          .then((r) => r.totalDocs)
          .catch(() => null)
      : null,
    perms.has('storiesPublish')
      ? payload
          .count({ collection: 'posts', where: { status: { equals: 'review' } }, overrideAccess: true })
          .then((r) => r.totalDocs)
          .catch(() => null)
      : null,
    perms.has('commentsModerate')
      ? payload
          .count({ collection: 'comments', where: { status: { equals: 'pending' } }, overrideAccess: true })
          .then((r) => r.totalDocs)
          .catch(() => null)
      : null,
  ])

  const groups: NavGroup[] = [
    {
      label: 'Main',
      items: [
        { href: admin, label: 'Dashboard', icon: 'home', exact: true },
        sees('posts') && {
          href: `${admin}/collections/posts`,
          label: editsAny ? 'All posts' : 'My posts',
          icon: 'file',
          count: postCount ? compact.format(postCount) : undefined,
        },
        canCreatePost && { href: `${admin}/collections/posts/create`, label: 'New post', icon: 'plus', exact: true },
        perms.has('storiesPublish') && {
          href: `${admin}/collections/posts?status=review`,
          label: 'Review queue',
          icon: 'clock',
          badge: reviewCount ? String(reviewCount) : undefined,
          query: 'review',
        },
        seesGlobal('trending-feed') && { href: `${admin}/globals/trending-feed`, label: 'Breaking & Trending', icon: 'zap' },
        sees('categories') && { href: `${admin}/collections/categories`, label: 'Categories', icon: 'folder' },
        sees('tags') && { href: `${admin}/collections/tags`, label: 'Tags', icon: 'tag' },
        sees('media') && { href: `${admin}/collections/media`, label: 'Media library', icon: 'image' },
      ],
    },
    {
      label: 'Growth',
      items: [
        sees('comments') &&
          perms.has('commentsModerate') && {
            href: `${admin}/collections/comments`,
            label: 'Comments',
            icon: 'comment',
            badge: waitingComments ? String(waitingComments) : undefined,
          },
        sees('readers') && perms.has('commentsModerate') && { href: `${admin}/collections/readers`, label: 'Commenters', icon: 'users' },
        sees('ads') && { href: `${admin}/collections/ads`, label: 'Ad Manager', icon: 'megaphone' },
        sees('subscribers') &&
          permissions?.collections?.subscribers?.read && {
            href: `${admin}/collections/subscribers`,
            label: 'Subscribers',
            icon: 'mail',
          },
      ],
    },
    {
      label: 'System',
      items: [
        sees('users') && { href: `${admin}/collections/users`, label: 'Users & roles', icon: 'users' },
        seesGlobal('role-permissions') && { href: `${admin}/globals/role-permissions`, label: 'Role permissions', icon: 'shield' },
        sees('editions') &&
          permissions?.collections?.editions?.update && { href: `${admin}/collections/editions`, label: 'Countries', icon: 'globe' },
        seesGlobal('site-settings') && { href: `${admin}/globals/site-settings`, label: 'Settings', icon: 'settings' },
        sees('audit-logs') && { href: `${admin}/collections/audit-logs`, label: 'Audit log', icon: 'history' },
      ],
    },
  ]
    .map((g) => ({ ...g, items: g.items.filter(Boolean) as NavGroup['items'] }))
    .filter((g) => g.items.length > 0)

  const u = user as { name?: string; email?: string; role?: Role }
  const name = u.name || u.email || 'Signed in'

  return (
    <NavClient
      groups={groups}
      adminRoute={admin}
      user={{ name, initials: initials(name), role: u.role ? ROLE_LABELS[u.role] : '' }}
    />
  )
}

export default Nav
