import type { CollectionConfig } from 'payload'

import { hasPermission } from '../access/permissions'
import { adEndpoints } from '../endpoints'
import { auditAfterChange, auditAfterDelete } from '../hooks/audit'
import { pingNewsSite } from '../hooks/revalidate'

export const AD_PLACEMENTS = [
  // Labels say where each space shows and its size; the values are stored, so never rename them.
  { label: 'Homepage · top banner (computers) — 728×90', value: 'home-leaderboard' },
  { label: 'Homepage · top banner (phones) — 320×100', value: 'mobile-banner' },
  { label: 'Homepage · under the lead story (computers) — 728×90', value: 'home-under-lead' },
  { label: 'Homepage · under the lead story (phones) — 300×250', value: 'mobile-in-feed' },
  { label: 'Homepage · mid-page banner (computers) — 728×90', value: 'home-mid' },
  { label: 'Sidebar box, all pages — 300×250', value: 'sidebar-mpu' },
  { label: 'Sidebar half page (computers) — 300×600', value: 'sidebar-half-page' },
  { label: 'Story · in-article (phones) — 320×100', value: 'article-inline' },
  { label: 'Story · in-article (computers) — 728×250', value: 'article-bottom' },
  { label: 'Story · sponsored text link', value: 'text-link' },
  { label: 'Section & tag pages · after the stories — 728×90', value: 'section-in-feed' },
] as const

export const Ads: CollectionConfig = {
  slug: 'ads',
  labels: { singular: 'Ad', plural: 'Ad Manager' },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'status', 'type', 'placement', 'startDate', 'endDate', 'impressions', 'clicks'],
    group: 'Monetisation',
  },
  access: {
    // The public endpoint /api/ads/placement/:placement serves live ads; the raw list is staff-only.
    read: hasPermission('adsManage'),
    create: hasPermission('adsManage'),
    update: hasPermission('adsManage'),
    delete: hasPermission('adsManage'),
  },
  endpoints: adEndpoints,
  fields: [
    { name: 'name', type: 'text', required: true, admin: { description: 'Internal name, e.g. "MTN Data – Dec homepage".' } },
    { name: 'advertiser', type: 'text' },
    {
      type: 'row',
      fields: [
        {
          name: 'type',
          type: 'select',
          required: true,
          defaultValue: 'banner',
          options: [
            { label: 'Banner (image)', value: 'banner' },
            { label: 'JavaScript / HTML tag', value: 'javascript' },
            { label: 'Text ad', value: 'text' },
          ],
          admin: { width: '50%' },
        },
        {
          name: 'placement',
          type: 'select',
          required: true,
          options: [...AD_PLACEMENTS],
          index: true,
          admin: { width: '50%' },
        },
      ],
    },
    {
      name: 'image',
      type: 'upload',
      relationTo: 'media',
      admin: { condition: (d) => d?.type === 'banner', description: 'Upload at the exact placement size (2× for sharp screens).' },
    },
    {
      name: 'code',
      label: 'Ad code',
      type: 'code',
      admin: {
        language: 'html',
        condition: (d) => d?.type === 'javascript',
        description: 'Paste the tag from Google Ad Manager / AdSense or the agency.',
      },
    },
    { name: 'headline', type: 'text', admin: { condition: (d) => d?.type === 'text' } },
    { name: 'body', type: 'textarea', admin: { condition: (d) => d?.type === 'text' } },
    {
      name: 'link',
      type: 'text',
      admin: { condition: (d) => d?.type !== 'javascript', description: 'Where a click goes (https://…).' },
    },
    {
      type: 'row',
      fields: [
        { name: 'startDate', type: 'date', admin: { width: '50%', date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'endDate', type: 'date', admin: { width: '50%', date: { pickerAppearance: 'dayAndTime' } } },
      ],
    },
    {
      // Live / Scheduled / Ended / Paused, worked out from the fields below (not stored).
      name: 'status',
      type: 'ui',
      label: 'Status',
      admin: {
        position: 'sidebar',
        components: {
          Field: '/components/admin/ads/AdStatusField#AdStatusField',
          Cell: '/components/admin/ads/AdStatusCell#AdStatusCell',
        },
      },
    },
    {
      name: 'active',
      type: 'checkbox',
      defaultValue: true,
      admin: {
        position: 'sidebar',
        components: { Cell: { path: '/components/admin/cells/BoolCell#BoolCell', clientProps: { on: 'Running', off: 'Paused' } } },
      },
    },
    {
      name: 'weight',
      type: 'number',
      defaultValue: 1,
      min: 1,
      max: 10,
      admin: { position: 'sidebar', description: 'When several ads share a slot, higher weight shows more often.' },
    },
    { name: 'impressions', type: 'number', defaultValue: 0, admin: { position: 'sidebar', readOnly: true } },
    { name: 'clicks', type: 'number', defaultValue: 0, admin: { position: 'sidebar', readOnly: true } },
  ],
  hooks: {
    afterChange: [auditAfterChange('ads'), async ({ doc }) => (await pingNewsSite(['ads']), doc)],
    afterDelete: [auditAfterDelete('ads')],
  },
}
