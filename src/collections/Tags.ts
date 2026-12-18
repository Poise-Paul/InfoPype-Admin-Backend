import type { CollectionConfig } from 'payload'

import { hasPermission } from '../access/permissions'
import { slugField } from '../fields/slug'

export const Tags: CollectionConfig = {
  slug: 'tags',
  admin: { useAsTitle: 'name', group: 'Content' },
  access: {
    read: () => true,
    create: hasPermission('storiesCreateOwn'),
    update: hasPermission('storiesEditAny'),
    delete: hasPermission('storiesDelete'),
  },
  fields: [{ name: 'name', type: 'text', required: true }, slugField('name')],
}
