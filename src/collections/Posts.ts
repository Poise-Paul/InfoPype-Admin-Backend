import { sql } from '@payloadcms/db-postgres'
import { BlocksFeature, lexicalEditor } from '@payloadcms/richtext-lexical'
import type { CollectionConfig } from 'payload'

import { can, getUser, hasPermission, publishedOrStaff } from '../access/permissions'
import { PullQuote } from '../blocks/PullQuote'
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
      views: {
        // Figma "All posts": tabs, filters, thumbnails, bulk actions
        list: { Component: '/components/admin/posts/PostsListView#PostsListView' },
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
      admin: {
        className: 'ip-story-title',
        placeholder: 'Write a headline…',
        components: { Field: '/components/admin/story/HeadlineField#HeadlineField' },
      },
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
    {
      name: 'gist',
      type: 'array',
      label: 'Quick gist',
      labels: { singular: 'Point', plural: 'Points' },
      maxRows: 5,
      admin: {
        className: 'ip-story-gist',
        description: 'Optional. Short points shown in the green ⚡ Quick gist box under the main photo. 3 works best.',
        initCollapsed: false,
      },
      fields: [
        {
          name: 'point',
          type: 'text',
          required: true,
          maxLength: 80,
          label: false,
          admin: { placeholder: 'e.g. ₦1.2trn plan: rail spur, 2 ferry terminals, smart lights' },
        },
      ],
    },
    {
      name: 'content',
      type: 'richText',
      required: true,
      label: 'Story',
      // "+" menu gains Pull quote (quote + who said it), drawn on the site with the big orange quote mark.
      editor: lexicalEditor({
        features: ({ defaultFeatures }) => [...defaultFeatures, BlocksFeature({ blocks: [PullQuote] })],
      }),
    },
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
        {
          // Figma "Pin to Top Stories": hand-picked lead stories, served at /api/feeds/top-stories.
          name: 'pinTopStories',
          label: 'Pin to Top Stories',
          type: 'checkbox',
          defaultValue: false,
          index: true,
          access: {
            create: async ({ req }) => can(req, 'feedsPin'),
            update: async ({ req }) => can(req, 'feedsPin'),
          },
        },
        {
          name: 'commentsOpen',
          label: 'Allow reader comments',
          type: 'checkbox',
          defaultValue: true,
          admin: { description: 'Turn off for sensitive stories (court cases, deaths, elections). Existing comments stay hidden while off.' },
        },
        {
          // Live comments, kept up to date by the comments collection. Not editable.
          name: 'commentCount',
          type: 'number',
          defaultValue: 0,
          admin: { hidden: true },
          access: { create: () => false, update: () => false },
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Sections',
      admin: { position: 'sidebar', className: 'ip-story-card' },
      fields: [
        {
          // Primary section: the one the story is filed under (URL, labels, breadcrumbs).
          name: 'category',
          label: 'Primary section',
          type: 'relationship',
          relationTo: 'categories',
          index: true,
          // Drafts can be saved without a section; it is needed once the story goes to review,
          // is scheduled or is published (the news site files every live story under a section).
          validate: (value: unknown, { data }: { data: Partial<{ status: string }> }) => {
            const status = data?.status ?? 'draft'
            if (status !== 'draft' && (value === null || value === undefined || value === '')) {
              return 'Pick a section before submitting for review or publishing.'
            }
            return true
          },
          // Draws the whole Figma "Sections" card: checkboxes for `sections`, with one marked Primary.
          admin: { components: { Field: '/components/admin/story/SectionField#SectionField' } },
        },
        {
          // Every section the story appears in, the primary one included (kept in sync by a hook below).
          name: 'sections',
          label: 'Sections',
          type: 'relationship',
          relationTo: 'categories',
          hasMany: true,
          admin: { hidden: true },
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Countries',
      admin: { position: 'sidebar', className: 'ip-story-card' },
      fields: [
        {
          // Home country edition: the story's main address (infopype.ng/…), which Google is pointed to.
          name: 'homeEdition',
          label: 'Home country',
          type: 'relationship',
          relationTo: 'editions',
          index: true,
          admin: { components: { Field: '/components/admin/story/EditionField#EditionField' } },
        },
        {
          // Every country edition the story runs in, the home one included (kept in sync by a hook below).
          name: 'editions',
          label: 'Countries',
          type: 'relationship',
          relationTo: 'editions',
          hasMany: true,
          index: true,
          admin: { hidden: true },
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
      // Sections: the primary section is always one of them, listed first; with no primary picked
      // the first ticked section becomes primary. Only runs when either field is being changed.
      ({ data, originalDoc }) => {
        if (!('category' in data) && !('sections' in data)) return data
        const idOf = (v: unknown) => (v && typeof v === 'object' ? (v as { id: number }).id : (v as number | null))
        const primary = idOf('category' in data ? data.category : originalDoc?.category) ?? null
        const list = ((('sections' in data ? data.sections : originalDoc?.sections) ?? []) as unknown[])
          .map(idOf)
          .filter((v): v is number => v !== null && v !== undefined)
        const unique = [...new Set(list)]
        const nextPrimary = primary ?? unique[0] ?? null
        data.category = nextPrimary
        data.sections = nextPrimary === null ? unique : [nextPrimary, ...unique.filter((id) => id !== nextPrimary)]
        return data
      },
      // Countries: same rules as sections. A new story with no country gets the first live one
      // (Nigeria today), so newsrooms with a single edition never have to think about it.
      async ({ data, originalDoc, req, operation }) => {
        const idOf = (v: unknown) => (v && typeof v === 'object' ? (v as { id: number }).id : (v as number | null))
        if (operation === 'create' && !data.homeEdition && !(data.editions as unknown[] | undefined)?.length) {
          const first = await req.payload.find({
            collection: 'editions',
            where: { active: { equals: true } },
            sort: 'order',
            limit: 1,
            depth: 0,
            overrideAccess: true,
            req,
          })
          if (first.docs[0]) data.homeEdition = first.docs[0].id
        }
        if (!('homeEdition' in data) && !('editions' in data)) return data
        const home = idOf('homeEdition' in data ? data.homeEdition : originalDoc?.homeEdition) ?? null
        const list = ((('editions' in data ? data.editions : originalDoc?.editions) ?? []) as unknown[])
          .map(idOf)
          .filter((v): v is number => v !== null && v !== undefined)
        const unique = [...new Set(list)]
        const nextHome = home ?? unique[0] ?? null
        data.homeEdition = nextHome
        data.editions = nextHome === null ? unique : [nextHome, ...unique.filter((id) => id !== nextHome)]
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
          await pingNewsSite(['posts', 'breaking', 'trending', 'top-stories', `post:${doc.slug}`])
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
        await pingNewsSite(['posts', 'breaking', 'trending', 'top-stories', `post:${doc.slug}`])
        return doc
      },
    ],
  },
}
