import type { GlobalConfig } from 'payload'

/**
 * The saved Hot & Trending list. Rebuilt by the scheduled job from the last N days of views.
 * If a run finds no views at all, the previous list is kept.
 */
export const TrendingFeed: GlobalConfig = {
  slug: 'trending-feed',
  label: 'Hot & Trending (saved list)',
  admin: {
    group: 'Content',
    description: 'Worked out automatically every hour from views. Pin a story from the story itself to force it in.',
  },
  access: {
    read: () => true,
    update: () => false,
  },
  fields: [
    { name: 'posts', type: 'relationship', relationTo: 'posts', hasMany: true, admin: { readOnly: true } },
    { name: 'calculatedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
    { name: 'note', type: 'text', admin: { readOnly: true } },
  ],
}
