import type { CollectionConfig } from 'payload'

import { hasPermission, isLoggedIn } from '../access/permissions'

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Media file', plural: 'Media library' },
  admin: { group: 'Content', defaultColumns: ['filename', 'alt', 'credit', 'updatedAt'] },
  access: {
    read: () => true,
    create: isLoggedIn,
    update: isLoggedIn,
    delete: hasPermission('storiesDelete'),
  },
  fields: [
    { name: 'alt', label: 'Alt text', type: 'text', required: true },
    { name: 'caption', type: 'text' },
    { name: 'credit', type: 'text', admin: { description: 'e.g. Photo: Reuters / InfoPype' } },
  ],
  upload: {
    mimeTypes: ['image/*'],
    focalPoint: true,
    imageSizes: [
      { name: 'thumbnail', width: 400, height: 300, position: 'centre' },
      { name: 'card', width: 768, height: 512, position: 'centre' },
      { name: 'hero', width: 1600, withoutEnlargement: true },
    ],
    adminThumbnail: 'thumbnail',
    formatOptions: { format: 'webp', options: { quality: 82 } },
  },
}
