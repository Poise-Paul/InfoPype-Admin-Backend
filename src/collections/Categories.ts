import type { CollectionConfig } from 'payload'

import { hasPermission } from '../access/permissions'
import { slugField } from '../fields/slug'
import { auditAfterChange, auditAfterDelete } from '../hooks/audit'
import { revalidateNewsSite } from '../hooks/revalidate'

export const Categories: CollectionConfig = {
  slug: 'categories',
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'slug', 'menu', 'order'],
    group: 'Content',
  },
  defaultSort: 'order',
  access: {
    read: () => true,
    create: hasPermission('settingsManage'),
    update: hasPermission('settingsManage'),
    delete: hasPermission('settingsManage'),
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    slugField('name'),
    {
      name: 'menu',
      type: 'select',
      required: true,
      defaultValue: 'main',
      options: [
        { label: 'Main navigation', value: 'main' },
        { label: '"More Categories" dropdown', value: 'more' },
      ],
      admin: { position: 'sidebar' },
    },
    { name: 'order', type: 'number', defaultValue: 0, admin: { position: 'sidebar' } },
    { name: 'description', type: 'textarea', admin: { description: 'Used for the category page and SEO.' } },
  ],
  hooks: {
    afterChange: [auditAfterChange('categories'), revalidateNewsSite(['layout'])],
    afterDelete: [auditAfterDelete('categories')],
  },
}
