import type { CollectionConfig } from 'payload'

/** Internal: one row per reader per comment for likes and reports, so nobody can like or report twice. */
export const CommentReactions: CollectionConfig = {
  slug: 'comment-reactions',
  admin: { hidden: true },
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  indexes: [{ fields: ['comment', 'reader', 'kind'], unique: true }],
  fields: [
    { name: 'comment', type: 'relationship', relationTo: 'comments', required: true, index: true },
    { name: 'reader', type: 'relationship', relationTo: 'readers', required: true, index: true },
    {
      name: 'kind',
      type: 'select',
      required: true,
      options: [
        { label: 'Like', value: 'like' },
        { label: 'Report', value: 'report' },
      ],
    },
  ],
}
