import { APIError, type CollectionConfig, type Where } from 'payload'

import {
  getUser,
  isSuperAdmin,
  manageableRoles,
  PERMISSIONS,
  ROLE_LABELS,
  ROLES,
  type Role,
} from '../access/permissions'
import { auditAfterChange, auditAfterDelete } from '../hooks/audit'
import { adminURL, brandedEmail } from '../lib/email'

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'Staff member', plural: 'Users & Roles' },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'email', 'role', 'status', 'updatedAt'],
    group: 'Team',
    description:
      'Staff accounts. Only the Super-Admin can change the permission matrix or give a single user extra or fewer functions.',
  },
  auth: {
    tokenExpiration: 60 * 60 * 8, // 8 hour sessions
    maxLoginAttempts: 5,
    lockTime: 15 * 60 * 1000,
    forgotPassword: {
      expiration: 1000 * 60 * 60 * 24, // reset & invite links work for 24 hours
      generateEmailSubject: () => 'Reset your InfoPype password',
      generateEmailHTML: (args) => {
        const token = args?.token ?? ''
        const name = (args?.user as { name?: string } | undefined)?.name?.split(' ')[0] ?? 'there'
        return brandedEmail({
          heading: 'Reset your password',
          paragraphs: [
            `Hi ${name},`,
            'Someone asked to reset the password for your InfoPype admin account. Click the button to choose a new one.',
          ],
          button: { label: 'Choose a new password', url: `${adminURL()}/admin/reset/${token}` },
          footnote: "The link works for 24 hours. If you didn't ask for this, ignore this email and your password stays the same.",
        })
      },
    },
  },
  access: {
    // Anyone may log in to the admin; only active accounts get through.
    admin: ({ req }) => !!req.user && (req.user as { status?: string }).status !== 'suspended',
    read: async ({ req }) => {
      const user = getUser(req)
      if (!user) return false
      const roles = await manageableRoles(req)
      if (roles.length === 0) return { id: { equals: user.id } }
      return { or: [{ id: { equals: user.id } }, { role: { in: roles } }] } as Where
    },
    create: async ({ req }) => (await manageableRoles(req)).length > 0,
    update: async ({ req }) => {
      const user = getUser(req)
      if (!user) return false
      if (isSuperAdmin(user)) return true
      const roles = await manageableRoles(req)
      return { or: [{ id: { equals: user.id } }, { role: { in: roles } }] } as Where
    },
    delete: async ({ req }) => {
      const user = getUser(req)
      if (!user) return false
      const roles = await manageableRoles(req)
      if (roles.length === 0) return false
      return { and: [{ role: { in: roles } }, { id: { not_equals: user.id } }] } as Where
    },
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    {
      name: 'role',
      type: 'select',
      required: true,
      defaultValue: 'editor',
      options: ROLES.map((r) => ({ label: ROLE_LABELS[r], value: r })),
      saveToJWT: true,
      access: {
        // Nobody changes their own role (except the Super-Admin); you can only set roles you manage.
        update: async ({ req, id }) => {
          const user = getUser(req)
          if (!user) return false
          if (isSuperAdmin(user)) return true
          if (String(id) === String(user.id)) return false
          return (await manageableRoles(req)).length > 0
        },
      },
      admin: { position: 'sidebar' },
    },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'active',
      options: [
        { label: 'Active', value: 'active' },
        { label: 'Suspended', value: 'suspended' },
      ],
      saveToJWT: true,
      access: {
        update: async ({ req, id }) => {
          const user = getUser(req)
          if (!user || String(id) === String(user.id)) return isSuperAdmin(user)
          return (await manageableRoles(req)).length > 0
        },
      },
      admin: { position: 'sidebar' },
    },
    {
      name: 'avatar',
      type: 'upload',
      relationTo: 'media',
    },
    { name: 'jobTitle', type: 'text', admin: { description: 'e.g. Senior Reporter, Lagos desk' } },
    { name: 'bio', type: 'textarea', admin: { description: 'Shown on the author page of the news site.' } },
    {
      name: 'permissionOverrides',
      label: 'Per-user permission overrides',
      type: 'array',
      saveToJWT: true,
      admin: {
        description:
          'Super-Admin only. "Grant" gives this person a function their role does not have; "Remove" strips one their role normally has.',
        condition: (data) => data?.role !== 'super-admin',
        initCollapsed: false,
      },
      access: {
        create: ({ req }) => isSuperAdmin(getUser(req)),
        update: ({ req }) => isSuperAdmin(getUser(req)),
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'permission',
              type: 'select',
              required: true,
              options: Object.entries(PERMISSIONS).map(([value, label]) => ({ value, label })),
              admin: { width: '65%' },
            },
            {
              name: 'effect',
              type: 'select',
              required: true,
              defaultValue: 'grant',
              options: [
                { label: 'Granted', value: 'grant' },
                { label: 'Removed', value: 'remove' },
              ],
              admin: { width: '35%' },
            },
          ],
        },
      ],
    },
  ],
  hooks: {
    beforeChange: [
      async ({ data, req, operation, originalDoc }) => {
        // The very first account becomes the Super-Admin.
        if (operation === 'create') {
          const existing = await req.payload.count({ collection: 'users', overrideAccess: true, req })
          if (existing.totalDocs === 0) {
            data.role = 'super-admin'
            data.status = 'active'
            return data
          }
        }
        const actor = getUser(req)
        if (!actor) return data // local API / seed scripts

        const allowed = await manageableRoles(req)
        const targetRole = (data.role ?? originalDoc?.role) as Role | undefined

        if (operation === 'create' && targetRole && !allowed.includes(targetRole)) {
          throw new APIError(`You are not allowed to create ${ROLE_LABELS[targetRole]} accounts.`, 403)
        }
        if (
          operation === 'update' &&
          data.role &&
          originalDoc &&
          data.role !== originalDoc.role &&
          !isSuperAdmin(actor) &&
          (!allowed.includes(data.role as Role) || !allowed.includes(originalDoc.role as Role))
        ) {
          throw new APIError('You are not allowed to give or take away that role.', 403)
        }
        // Keep at least one Super-Admin.
        if (
          operation === 'update' &&
          originalDoc?.role === 'super-admin' &&
          ((data.role && data.role !== 'super-admin') || data.status === 'suspended')
        ) {
          const supers = await req.payload.count({
            collection: 'users',
            where: { role: { equals: 'super-admin' }, status: { not_equals: 'suspended' } },
            overrideAccess: true,
            req,
          })
          if (supers.totalDocs <= 1) {
            throw new APIError('There must always be at least one active Super-Admin.', 400)
          }
        }
        return data
      },
    ],
    beforeDelete: [
      async ({ req, id }) => {
        const doc = await req.payload.findByID({ collection: 'users', id, overrideAccess: true, req })
        if (doc?.role === 'super-admin' && !isSuperAdmin(getUser(req))) {
          throw new APIError('Only a Super-Admin can remove a Super-Admin.', 403)
        }
      },
    ],
    afterChange: [
      auditAfterChange('users'),
      // Welcome email: a new staff member gets a link to set their own password.
      async ({ doc, operation, req }) => {
        if (operation !== 'create' || !req.user || req.context?.skipInviteEmail) return doc
        try {
          const token = await req.payload.forgotPassword({
            collection: 'users',
            data: { email: doc.email },
            disableEmail: true,
            req,
          })
          const inviter = (req.user as { name?: string }).name ?? 'An InfoPype admin'
          await req.payload.sendEmail({
            to: doc.email,
            subject: "You've been added to the InfoPype newsroom",
            html: brandedEmail({
              heading: `Welcome to InfoPype, ${String(doc.name ?? '').split(' ')[0] || 'there'}`,
              paragraphs: [
                `${inviter} has added you to the InfoPype admin as ${ROLE_LABELS[doc.role as Role] ?? doc.role}.`,
                'Click the button to set your password and sign in.',
              ],
              button: { label: 'Set my password', url: `${adminURL()}/admin/reset/${token}` },
              footnote: `The link works for 24 hours. After that, use "Forgot password?" on ${adminURL()}/admin.`,
            }),
          })
        } catch (err) {
          req.payload.logger.error({ err }, `Could not send the welcome email to ${doc.email}`)
        }
        return doc
      },
    ],
    afterDelete: [auditAfterDelete('users')],
  },
}
