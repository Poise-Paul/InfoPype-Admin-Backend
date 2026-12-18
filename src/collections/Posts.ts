import { sql } from '@payloadcms/db-postgres'
import type { CollectionConfig } from 'payload'

import { can, getUser, hasPermission, publishedOrStaff } from '../access/permissions'
import { slugField } from '../fields/slug'
import { auditAfterChange, auditAfterDelete } from '../hooks/audit'
import { pingNewsSite } from '../hooks/revalidate'

export const POST_STATUSES = [
  { label: 'Draft', value: 'draft' },
  { label: 'In review', value: 'review' },
  { label: 'Scheduled', value: 'scheduled' },
  { label: 'Published', value: 'published' },
] as const

export const Posts: CollectionConfig = {
  slug: 'posts',
  labels: { singular: 'Story', plural: 'Stories' },
  admin: {
    useAsTitle: 'title',
    components: {
      edit: {
        // Figma buttons: Save draft · Submit for review · Publish now / Schedule
        SaveButton: '/components/admin/story/StoryActions#StoryActions',
      },
    },
    defaultColumns: ['title', 'category', 'author', 'status', 'publishedAt', 'views'],
    group: 'Content',
    listSearchableFields: ['title', 'subtitle', 'slug'],
    description:
      'Every story published here goes straight into Breaking Stories (latest 20). Hot & Trending is worked out from views.',
  },
  defaultSort: '-publishedAt',
  access: {
    read: publishedOrStaff,
    create: hasPermission('storiesCreateOwn'),
    update: async ({ req }) => {
      const user = getUser(req)
      if (!user) return false
      if (await can(req, 'storiesEditAny')) return true
      if (await can(req, 'storiesCreateOwn')) return { author: { equals: user.id } }
      return false
    },
    delete: hasPermission('storiesDelete'),
  },
  fields: [
    // Layout follows the Figma "Admin-Editor" frame. Collapsibles and UI fields are presentational
    // only: every stored field keeps its name, so no database migration is needed.
    {
      name: 'title',
      type: 'text',
      required: true,
      maxLength: 180,
      label: 'Headline',
      admin: { className: 'ip-story-title', placeholder: 'Write a headline…' },
    },
    {
      name: 'subtitle',
      type: 'textarea',
      label: 'Standfirst',
      admin: {
        className: 'ip-story-standfirst',
        placeholder: 'One or two sentences under the headline…',
        rows: 2,
      },
    },
    {
      name: 'featuredImage',
      type: 'upload',
      relationTo: 'media',
      admin: { description: 'Shown on cards and at the top of the story. Landscape works best.' },
    },
    { name: 'content', type: 'richText', required: true, label: 'Story' },
    {
      name: 'storyStats',
      type: 'ui',
      admin: { components: { Field: '/components/admin/story/StoryStats#StoryStats' } },
    },
    {
      name: 'excerpt',
      type: 'textarea',
      admin: { description: 'Optional short summary for cards. The subtitle is used when empty.' },
    },
    {
      type: 'collapsible',
      label: 'Search & sharing',
      admin: { className: 'ip-story-card' },
      fields: [
        {
          name: 'searchPreview',
          type: 'ui',
          admin: {
            components: {
              Field: {
                path: '/components/admin/story/SearchPreview#SearchPreview',
                clientProps: { siteUrl: (process.env.NEWS_SITE_URL ?? '').split(',')[0]?.trim() || 'infopype.ng' },
              },
            },
          },
        },
        { name: 'metaTitle', type: 'text', admin: { description: 'Defaults to the headline.' } },
        { name: 'metaDescription', type: 'textarea', admin: { description: 'Defaults to the excerpt or standfirst.' } },
        {
          name: 'socialCaption',
          type: 'textarea',
          admin: { description: 'Caption used when this story is shared to Facebook, X, Instagram, LinkedIn, TikTok or Medium.' },
        },
      ],
    },

    // ---------- Sidebar cards ----------
    {
      type: 'collapsible',
      label: 'Publish',
      admin: { position: 'sidebar', className: 'ip-story-card' },
      fields: [
        {
          name: 'status',
          type: 'select',
          required: true,
          defaultValue: 'draft',
          options: [...POST_STATUSES],
          index: true,
          admin: {
            // Shown as a pill; the Save draft / Submit for review / Publish buttons set it.
            components: { Field: '/components/admin/story/StatusField#StatusField' },
          },
        },
        {
          name: 'publishedAt',
          type: 'date',
          index: true,
          label: 'Publish date & time',
          admin: {
            date: { pickerAppearance: 'dayAndTime' },
            description: 'Leave empty to publish now. Pick a future time to schedule.',
          },
        },
        {
          name: 'author',
          type: 'relationship',
          relationTo: 'users',
          index: true,
          access: {
            update: async ({ req }) => can(req, 'storiesEditAny'),
          },
        },
        slugField('title'),
        {
          name: 'views',
          type: 'number',
          defaultValue: 0,
          index: true,
          admin: { readOnly: true, description: 'All-time views from the news site.' },
          access: { create: () => false, update: () => false },
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Feeds',
      admin: { position: 'sidebar', className: 'ip-story-card ip-story-card--toggles' },
      fields: [
        {
          name: 'pinBreaking',
          label: 'Pin to top of Breaking Stories',
          type: 'checkbox',
          defaultValue: false,
          access: {
            create: async ({ req }) => can(req, 'feedsPin'),
            update: async ({ req }) => can(req, 'feedsPin'),
          },
        },
        {
          name: 'pinTrending',
          label: 'Pin to Hot & Trending',
          type: 'checkbox',
          defaultValue: false,
          access: {
            create: async ({ req }) => can(req, 'feedsPin'),
            update: async ({ req }) => can(req, 'feedsPin'),
          },
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Section',
      admin: { position: 'sidebar', className: 'ip-story-card' },
      fields: [
        {
          name: 'category',
          type: 'relationship',
          relationTo: 'categories',
          required: true,
          index: true,
          admin: { components: { Field: '/components/admin/story/SectionField#SectionField' } },
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Tags',
      admin: { position: 'sidebar', className: 'ip-story-card' },
      fields: [{ name: 'tags', type: 'relationship', relationTo: 'tags', hasMany: true }],
    },
  ],
  hooks: {
    beforeChange: [
      async ({ data, req, operation, originalDoc }) => {
        const user = getUser(req)
        if (!user) return data // local API (seed / cron)

        if (operation === 'create' && !data.author) data.author = user.id
        if (operation === 'create' && !(await can(req, 'storiesEditAny'))) data.author = user.id

        const wantsLive = data.status === 'published' || data.status === 'scheduled'
        const wasLive = originalDoc?.status === 'published' || originalDoc?.status === 'scheduled'
        if (wantsLive && !wasLive && !(await can(req, 'storiesPublish'))) {
          data.status = 'review'
        }
        return data
      },
      ({ data }) => {
        if (data.status === 'published' && !data.publishedAt) data.publishedAt = new Date().toISOString()
        if (data.status === 'scheduled') {
          if (!data.publishedAt) {
            throw new Error('Pick a publish date and time to schedule this story.')
          }
          if (new Date(data.publishedAt).getTime() <= Date.now()) data.status = 'published'
        }
        return data
      },
    ],
    afterChange: [
      auditAfterChange('posts'),
      async ({ doc, previousDoc }) => {
        if (doc.status === 'published' || previousDoc?.status === 'published') {
          await pingNewsSite(['posts', 'breaking', 'trending', `post:${doc.slug}`])
        }
        return doc
      },
    ],
    beforeDelete: [
      async ({ req, id }) => {
        // Remove the story's daily view rows first (they reference it).
        const db = (req.payload.db as unknown as { drizzle: { execute: (q: unknown) => Promise<unknown> } }).drizzle
        await db.execute(sql`DELETE FROM post_views WHERE post_id = ${Number(id)}`)
      },
    ],
    afterDelete: [
      auditAfterDelete('posts'),
      async ({ doc }) => {
        await pingNewsSite(['posts', 'breaking', 'trending', `post:${doc.slug}`])
        return doc
      },
    ],
  },
}
