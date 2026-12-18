import type { CollectionConfig } from 'payload'

/**
 * Internal: pending comment sign-in codes. Only a hash of each 6-digit code is stored,
 * it expires after 10 minutes and allows 5 guesses. Never shown in the admin.
 */
export const CommentLogins: CollectionConfig = {
  slug: 'comment-logins',
  admin: { hidden: true },
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: [
    { name: 'email', type: 'email', required: true, index: true },
    { name: 'codeHash', type: 'text', required: true },
    { name: 'expiresAt', type: 'date', required: true, index: true },
    { name: 'attempts', type: 'number', defaultValue: 0 },
  ],
}
