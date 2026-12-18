import type { CollectionConfig } from 'payload'

export const REACTIONS = [
  { value: 'fire', label: 'Fire', emoji: '🔥' },
  { value: 'laugh', label: 'Funny', emoji: '😂' },
  { value: 'wow', label: 'Wow', emoji: '😮' },
  { value: 'angry', label: 'Angry', emoji: '😡' },
  { value: 'pray', label: 'Praying', emoji: '🙏' },
] as const
export type ReactionKey = (typeof REACTIONS)[number]['value']

/**
 * Internal: "How does this story make you feel?" One row per story per device (a random id the
 * news site keeps in a cookie), so each reader has one reaction per story and can change or remove it.
 * No sign-in needed. The device id and IP address are stored only as keyed hashes.
 */
export const StoryReactions: CollectionConfig = {
  slug: 'story-reactions',
  admin: { hidden: true },
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  indexes: [{ fields: ['post', 'device'], unique: true }],
  fields: [
    { name: 'post', type: 'relationship', relationTo: 'posts', required: true, index: true },
    { name: 'device', type: 'text', required: true },
    {
      name: 'reaction',
      type: 'select',
      required: true,
      options: REACTIONS.map(({ value, label }) => ({ value, label })),
    },
    { name: 'ipHash', type: 'text', index: true },
  ],
}
