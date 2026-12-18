import type { CollectionConfig } from 'payload'

import { hasPermission } from '../access/permissions'
import { pingNewsSite } from '../hooks/revalidate'

/**
 * Country editions of the news site (infopype.ng, infopype.co.za, …). One news site serves
 * them all: it reads the end of the domain a reader typed ("ng", "za") and shows that country's
 * stories. infopype.com is the Africa-wide hub and needs no entry here.
 */
export const Editions: CollectionConfig = {
  slug: 'editions',
  labels: { singular: 'Country', plural: 'Countries' },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'flag', 'domain', 'active', 'language'],
    group: 'System',
    description:
      'Each country edition of the site. Switch a country on once its domain is bought and pointed at the site. infopype.com (the Africa hub) shows stories from every switched-on country.',
  },
  defaultSort: 'order',
  access: {
    read: () => true,
    create: hasPermission('settingsManage'),
    update: hasPermission('settingsManage'),
    delete: hasPermission('settingsManage'),
  },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'flag', type: 'text', admin: { width: '80px', description: 'Emoji, e.g. 🇳🇬' } },
        { name: 'name', type: 'text', required: true, admin: { description: 'e.g. Nigeria' } },
      ],
    },
    {
      name: 'code',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: {
        description:
          'The last part of the domain: "ng" for infopype.ng, "za" for infopype.co.za, "gh" for infopype.com.gh. The site uses this to know which country a visitor is on.',
      },
      validate: (v: unknown) =>
        typeof v === 'string' && /^[a-z]{2}$/.test(v) ? true : 'Use the two-letter country ending in lowercase, e.g. ng',
      hooks: { beforeValidate: [({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value)] },
    },
    {
      name: 'domain',
      type: 'text',
      admin: { description: 'The live address without https://, e.g. infopype.ng. Leave empty until the domain is bought.' },
      validate: (v: unknown) =>
        !v || (typeof v === 'string' && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(v)) ? true : 'Just the domain, e.g. infopype.ng',
      hooks: {
        beforeValidate: [
          ({ value }) =>
            typeof value === 'string'
              ? value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')
              : value,
        ],
      },
    },
    {
      name: 'active',
      label: 'Live',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: 'Switched off: the country is hidden from readers and its domain sends people to infopype.com.',
        components: { Cell: { path: '/components/admin/cells/BoolCell#BoolCell', clientProps: { on: 'Live', off: 'Off' } } },
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'language',
          type: 'select',
          required: true,
          defaultValue: 'en',
          options: [
            { label: 'English', value: 'en' },
            { label: 'French', value: 'fr' },
            { label: 'Swahili', value: 'sw' },
            { label: 'Amharic', value: 'am' },
          ],
        },
        {
          name: 'timeZone',
          type: 'text',
          required: true,
          defaultValue: 'Africa/Lagos',
          admin: { description: 'Used for dates on the site, e.g. Africa/Nairobi' },
        },
        { name: 'order', type: 'number', defaultValue: 0 },
      ],
    },
    { name: 'tagline', type: 'text', admin: { description: 'Optional. Replaces the site tagline on this country’s edition.' } },
  ],
  hooks: {
    afterChange: [
      async ({ doc }) => {
        await pingNewsSite(['editions', 'layout', 'posts', 'breaking', 'trending', 'top-stories'])
        return doc
      },
    ],
    afterDelete: [
      async ({ doc }) => {
        await pingNewsSite(['editions', 'layout', 'posts', 'breaking', 'trending', 'top-stories'])
        return doc
      },
    ],
  },
}
