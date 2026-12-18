import type { Field, GlobalConfig } from 'payload'

import {
  CONFIGURABLE_ROLES,
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSIONS,
  PERMISSION_KEYS,
  ROLE_LABELS,
  superAdminOnly,
} from '../access/permissions'
import { auditGlobal } from '../hooks/audit'

const roleGroup = (role: (typeof CONFIGURABLE_ROLES)[number]): Field => ({
  name: role,
  label: ROLE_LABELS[role],
  type: 'group',
  admin: { description: `Functions every ${ROLE_LABELS[role]} has. Tick to grant, untick to strip.` },
  fields: PERMISSION_KEYS.map(
    (key): Field => ({
      name: key,
      label: PERMISSIONS[key],
      type: 'checkbox',
      defaultValue: DEFAULT_ROLE_PERMISSIONS[role][key],
    }),
  ),
})

export const RolePermissions: GlobalConfig = {
  slug: 'role-permissions',
  label: 'Roles & Permissions',
  admin: {
    group: 'Team',
    description:
      'Super-Admin only. The Super-Admin always has every function. To change one person only, open their account under Users & Roles and add a per-user override.',
  },
  access: {
    read: ({ req }) => !!req.user,
    update: superAdminOnly,
  },
  fields: [
    {
      type: 'tabs',
      tabs: CONFIGURABLE_ROLES.map((role) => ({ label: ROLE_LABELS[role], fields: [roleGroup(role)] })),
    },
  ],
  hooks: { afterChange: [auditGlobal('role-permissions')] },
}
