import { lexicalEditor } from '@payloadcms/richtext-lexical'
import type { CollectionConfig } from 'payload'

import { hasPermission, publishedOrStaff } from '../access/permissions'
import { slugField } from '../fields/slug'
import { auditAfterChange, auditAfterDelete } from '../hooks/audit'
import { pingNewsSite } from '../hooks/revalidate'

/** Where a page is linked in the site footer. */
export const FOOTER_COLUMNS = [
  { label: 'InfoPype column (About us, Careers…)', value: 'infopype' },
  { label: 'Legal column (Privacy, Terms…)', value: 'legal' },
  { label: 'Not in the footer', value: 'none' },
] as const

/**
 * Fixed pages such as About us, Careers, Privacy and Terms. Shown on the news site at /info/<slug>;
 * published pages are linked in the footer column chosen here.
 */
export const Pages: CollectionConfig = {
  slug: 'pages',
  labels: { singular: 'Page', plural: 'Pages' },
  admin: {
    useAsTitle: 'title',
    group: 'Content',
    defaultColumns: ['title', 'footer', 'status', 'updatedAt'],
    description: 'About us, Careers, Privacy and other fixed pages. Published pages are linked in the site footer.',
  },
  defaultSort: 'order',
  access: {
    read: publishedOrStaff,
    create: hasPermission('settingsManage'),
    update: hasPermission('settingsManage'),
    delete: hasPermission('settingsManage'),
  },
  fields: [
    { name: 'title', type: 'text', required: true, maxLength: 120 },
    {
      name: 'intro',
      type: 'textarea',
      maxLength: 300,
      admin: { description: 'One or two lines under the title. Also used when the page is shared.' },
    },
    { name: 'content', type: 'richText', required: true, editor: lexicalEditor() },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Published', value: 'published' },
      ],
      admin: { position: 'sidebar', description: 'Only published pages can be seen on the site.' },
    },
    slugField('title'),
    {
      name: 'footer',
      label: 'Footer link',
      type: 'select',
      required: true,
      defaultValue: 'none',
      options: [...FOOTER_COLUMNS],
      admin: { position: 'sidebar' },
    },
    {
      name: 'order',
      type: 'number',
      defaultValue: 10,
      admin: { position: 'sidebar', description: 'Position in its footer column. Lower numbers come first.' },
    },
  ],
  hooks: {
    afterChange: [
      auditAfterChange('pages'),
      async ({ doc, previousDoc }) => {
        const tags = ['pages', `page:${doc.slug}`]
        if (previousDoc?.slug && previousDoc.slug !== doc.slug) tags.push(`page:${previousDoc.slug}`)
        await pingNewsSite(tags)
        return doc
      },
    ],
    afterDelete: [
      auditAfterDelete('pages'),
      async ({ doc }) => {
        await pingNewsSite(['pages', `page:${doc.slug}`])
        return doc
      },
    ],
  },
}
