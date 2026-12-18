import type { Access, PayloadRequest, Where } from 'payload'

/**
 * InfoPype role & permission model.
 *
 * - Four roles. The Super-Admin always has every permission and cannot be restricted.
 * - Admin, Editor and Analytics get their permissions from the "Roles & Permissions"
 *   global, which only the Super-Admin can edit (grant or strip functions per role).
 * - Any single user can additionally be given per-user overrides (grant / remove),
 *   also editable by the Super-Admin only.
 */

export const ROLES = ['super-admin', 'admin', 'editor', 'analytics'] as const
export type Role = (typeof ROLES)[number]

export const ROLE_LABELS: Record<Role, string> = {
  'super-admin': 'Super-Admin',
  admin: 'Admin',
  editor: 'Editor',
  analytics: 'Analytics',
}

/** Roles that can be configured in the matrix (the Super-Admin is always all-on). */
export const CONFIGURABLE_ROLES = ['admin', 'editor', 'analytics'] as const
export type ConfigurableRole = (typeof CONFIGURABLE_ROLES)[number]

export const PERMISSIONS = {
  storiesCreateOwn: 'Create & edit own stories',
  storiesEditAny: "Edit anyone's stories",
  storiesPublish: 'Publish without review',
  storiesDelete: 'Delete stories',
  feedsPin: 'Pin / remove in Breaking and Hot & Trending',
  commentsModerate: 'Moderate reader comments',
  socialPost: 'Post to social media',
  adsManage: 'Manage Ad Manager',
  analyticsView: 'View analytics & reports',
  analyticsExport: 'Export reports',
  usersManageStaff: 'Invite / remove Editors and Analytics users',
  usersManageAdmins: 'Manage Admins',
  settingsManage: 'Site settings & integrations',
  auditView: 'View audit log',
} as const

export type Permission = keyof typeof PERMISSIONS
export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as Permission[]

/** Defaults from the approved design. The Super-Admin can change all of these in the admin. */
export const DEFAULT_ROLE_PERMISSIONS: Record<ConfigurableRole, Record<Permission, boolean>> = {
  admin: {
    storiesCreateOwn: true,
    storiesEditAny: true,
    storiesPublish: true,
    storiesDelete: true,
    feedsPin: true,
    commentsModerate: true,
    socialPost: true,
    adsManage: true,
    analyticsView: true,
    analyticsExport: true,
    usersManageStaff: true,
    usersManageAdmins: false,
    settingsManage: false,
    auditView: true,
  },
  editor: {
    storiesCreateOwn: true,
    storiesEditAny: false,
    storiesPublish: false,
    storiesDelete: false,
    feedsPin: false,
    commentsModerate: false,
    socialPost: true,
    adsManage: false,
    analyticsView: true,
    analyticsExport: false,
    usersManageStaff: false,
    usersManageAdmins: false,
    settingsManage: false,
    auditView: false,
  },
  analytics: {
    storiesCreateOwn: false,
    storiesEditAny: false,
    storiesPublish: false,
    storiesDelete: false,
    feedsPin: false,
    commentsModerate: false,
    socialPost: false,
    adsManage: false,
    analyticsView: true,
    analyticsExport: true,
    usersManageStaff: false,
    usersManageAdmins: false,
    settingsManage: false,
    auditView: false,
  },
}

type UserLike = {
  id: number | string
  role?: Role | null
  status?: string | null
  permissionOverrides?: { permission?: string | null; effect?: 'grant' | 'remove' | null }[] | null
}

export const getUser = (req: PayloadRequest): UserLike | null =>
  (req.user as unknown as UserLike) ?? null

export const isSuperAdmin = (user: UserLike | null | undefined): boolean =>
  !!user && user.role === 'super-admin'

/**
 * Work out the effective permissions of the logged-in user, cached on the request.
 */
export async function getPermissions(req: PayloadRequest): Promise<Set<Permission>> {
  const user = getUser(req)
  const cacheKey = '__infopypePermissions'
  const ctx = req.context as Record<string, unknown>
  if (ctx[cacheKey]) return ctx[cacheKey] as Set<Permission>

  const result = new Set<Permission>()
  if (!user || user.status === 'suspended') {
    ctx[cacheKey] = result
    return result
  }
  if (user.role === 'super-admin') {
    PERMISSION_KEYS.forEach((p) => result.add(p))
    ctx[cacheKey] = result
    return result
  }

  const role = (user.role ?? 'editor') as ConfigurableRole
  let matrix: Record<string, unknown> | undefined
  try {
    const global = (await req.payload.findGlobal({
      slug: 'role-permissions',
      depth: 0,
      overrideAccess: true,
      req,
    })) as unknown as Record<string, Record<string, unknown> | undefined>
    matrix = global?.[role]
  } catch {
    matrix = undefined
  }
  const defaults = DEFAULT_ROLE_PERMISSIONS[role] ?? DEFAULT_ROLE_PERMISSIONS.editor

  for (const key of PERMISSION_KEYS) {
    const value = matrix?.[key]
    const allowed = typeof value === 'boolean' ? value : defaults[key]
    if (allowed) result.add(key)
  }

  for (const o of user.permissionOverrides ?? []) {
    if (!o?.permission || !(o.permission in PERMISSIONS)) continue
    if (o.effect === 'grant') result.add(o.permission as Permission)
    if (o.effect === 'remove') result.delete(o.permission as Permission)
  }

  ctx[cacheKey] = result
  return result
}

export async function can(req: PayloadRequest, permission: Permission): Promise<boolean> {
  return (await getPermissions(req)).has(permission)
}

/** Collection access helper: logged-in user holding a permission. */
export const hasPermission =
  (permission: Permission): Access =>
  async ({ req }) =>
    !!req.user && (await can(req, permission))

export const isLoggedIn: Access = ({ req }) => !!req.user

export const superAdminOnly: Access = ({ req }) => isSuperAdmin(getUser(req))

/** Published content is public; staff see everything. */
export const publishedOrStaff: Access = ({ req }) => {
  if (req.user) return true
  return { status: { equals: 'published' } } as Where
}

/** Which roles a user is allowed to create / edit / delete. */
export async function manageableRoles(req: PayloadRequest): Promise<Role[]> {
  const user = getUser(req)
  if (!user) return []
  if (isSuperAdmin(user)) return [...ROLES]
  const perms = await getPermissions(req)
  const roles: Role[] = []
  if (perms.has('usersManageStaff')) roles.push('editor', 'analytics')
  if (perms.has('usersManageAdmins')) roles.push('admin')
  return roles
}
