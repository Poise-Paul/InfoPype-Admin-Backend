import type { CollectionConfig } from 'payload'

import { hasPermission } from '../access/permissions'

/**
 * One row per story per day. Filled in by POST /api/track/view (an atomic SQL upsert),
 * read by the Hot & Trending calculation and the analytics reports.
 */
export const PostViews: CollectionConfig = {
  slug: 'post-views',
  labels: { singular: 'Daily views', plural: 'Daily views' },
  admin: {
    group: 'Analytics',
    defaultColumns: ['day', 'post', 'count'],
    hidden: ({ user }) => !user,
  },
  defaultSort: '-day',
  access: {
    read: hasPermission('analyticsView'),
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  indexes: [{ fields: ['post', 'day'], unique: true }],
  fields: [
    { name: 'post', type: 'relationship', relationTo: 'posts', required: true, index: true },
    { name: 'day', type: 'text', required: true, index: true, admin: { description: 'YYYY-MM-DD (Africa/Lagos)' } },
    { name: 'count', type: 'number', required: true, defaultValue: 0 },
  ],
}
