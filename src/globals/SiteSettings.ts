import type { GlobalConfig } from 'payload'

import { hasPermission } from '../access/permissions'
import { auditGlobal } from '../hooks/audit'
import { pingNewsSite } from '../hooks/revalidate'

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: 'Site settings',
  admin: { group: 'Settings' },
  access: {
    read: () => true,
    update: hasPermission('settingsManage'),
  },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          label: 'General',
          fields: [
            { name: 'siteName', type: 'text', defaultValue: 'InfoPype' },
            { name: 'tagline', type: 'text', defaultValue: 'News, gist and everything in between' },
            { name: 'contactEmail', type: 'email' },
            { name: 'breakingTickerText', type: 'text', admin: { description: 'Optional override for the red ticker label.' } },
          ],
        },
        {
          label: 'Feeds',
          fields: [
            {
              name: 'breakingSize',
              label: 'Breaking Stories — how many to keep',
              type: 'number',
              defaultValue: 20,
              min: 5,
              max: 50,
              admin: { description: 'Newest stories go in on publish; the oldest drops out.' },
            },
            {
              name: 'trendingSize',
              label: 'Hot & Trending — list size',
              type: 'number',
              defaultValue: 25,
              min: 10,
              max: 30,
            },
            {
              name: 'trendingWindowDays',
              label: 'Hot & Trending — days of views counted',
              type: 'number',
              defaultValue: 7,
              min: 1,
              max: 30,
            },
          ],
        },
        {
          label: 'Comments',
          fields: [
            {
              name: 'commentBlockedWords',
              label: 'Hold comments containing these words',
              type: 'textarea',
              admin: {
                rows: 6,
                description:
                  'One word or phrase per line. Matching comments wait for a moderator instead of going live. A short list of slurs and swear words is always held as well.',
              },
            },
          ],
        },
        {
          label: 'Social',
          fields: [
            { name: 'facebook', type: 'text' },
            { name: 'x', label: 'X (Twitter)', type: 'text' },
            { name: 'instagram', type: 'text' },
            { name: 'linkedin', label: 'LinkedIn', type: 'text' },
            { name: 'tiktok', label: 'TikTok', type: 'text' },
            { name: 'medium', type: 'text' },
          ],
        },
      ],
    },
  ],
  hooks: {
    afterChange: [
      auditGlobal('site-settings'),
      async ({ doc }) => (await pingNewsSite(['settings', 'layout']), doc),
    ],
  },
}
