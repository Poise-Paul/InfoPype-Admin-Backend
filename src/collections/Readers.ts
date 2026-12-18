import type { CollectionConfig } from 'payload'

import { hasPermission } from '../access/permissions'
import { auditAfterChange } from '../hooks/audit'

/**
 * Readers who comment on the news site. They sign in with a 6-digit code sent to their email
 * (no passwords), so every commenter has a real, verified address.
 * Created only by the sign-in endpoint. Banning someone hides all their live comments.
 */
export const Readers: CollectionConfig = {
  slug: 'readers',
  labels: { singular: 'Commenter', plural: 'Commenters' },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'email', 'status', 'trusted', 'createdAt'],
    group: 'Community',
    description: 'Readers who signed in to comment. Ban someone to hide all their comments and stop them posting.',
  },
  defaultSort: '-createdAt',
  access: {
    read: hasPermission('commentsModerate'),
    create: () => false,
    update: hasPermission('commentsModerate'),
    delete: hasPermission('commentsModerate'),
  },
  fields: [
    { name: 'name', type: 'text', required: true, maxLength: 40, admin: { description: 'Shown on the site as first name + initial, e.g. "Tunde O."' } },
    { name: 'email', type: 'email', required: true, unique: true, index: true, admin: { readOnly: true } },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'active',
      index: true,
      options: [
        { label: 'Active', value: 'active' },
        { label: 'Banned', value: 'banned' },
      ],
      admin: {
        position: 'sidebar',
        components: { Cell: { path: '/components/admin/cells/BoolCell#StatusCell', clientProps: { tones: { active: 'green', banned: 'red' }, labels: { active: 'Active', banned: 'Banned' } } } },
      },
    },
    {
      name: 'trusted',
      type: 'checkbox',
      defaultValue: false,
      label: 'Trusted',
      admin: {
        position: 'sidebar',
        description: 'Set automatically once a moderator approves one of their comments. Trusted readers’ comments go live straight away.',
        components: { Cell: { path: '/components/admin/cells/BoolCell#BoolCell', clientProps: { on: 'Trusted', off: 'New' } } },
      },
    },
  ],
  hooks: {
    afterChange: [
      auditAfterChange('readers'),
      async ({ doc, previousDoc, req }) => {
        // Banned: hide everything they wrote.
        if (doc.status === 'banned' && previousDoc?.status !== 'banned') {
          const { hideCommentsBy } = await import('../lib/comments')
          await hideCommentsBy(req.payload, doc.id)
        }
        return doc
      },
    ],
  },
}
