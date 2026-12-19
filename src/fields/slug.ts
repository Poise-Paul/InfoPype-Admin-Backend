import type { Field } from 'payload'

import { slugify } from '../lib/slugify'

/** A unique, URL-safe slug filled in from another field when left empty. */
export const slugField = (from: string): Field => ({
  name: 'slug',
  type: 'text',
  unique: true,
  index: true,
  admin: {
    position: 'sidebar',
    description: `Web address. Filled in from the ${from} if left empty.`,
    // Fills in live from the name / headline as you type (the hook below still covers saves made elsewhere).
    components: { Field: { path: '/components/admin/SlugField#SlugField', clientProps: { from } } },
  },
  hooks: {
    beforeValidate: [
      ({ value, data }) => {
        if (typeof value === 'string' && value.trim()) return slugify(value)
        const source = data?.[from]
        return typeof source === 'string' ? slugify(source) : value
      },
    ],
  },
})
