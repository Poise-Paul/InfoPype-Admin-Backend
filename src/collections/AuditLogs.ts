import type { CollectionConfig } from 'payload'

import { hasPermission } from '../access/permissions'

export const AuditLogs: CollectionConfig = {
  slug: 'audit-logs',
  labels: { singular: 'Audit entry', plural: 'Audit log' },
  admin: {
    useAsTitle: 'docTitle',
    defaultColumns: ['createdAt', 'user', 'action', 'collection', 'docTitle'],
    group: 'Team',
    description: 'Who changed what, and when. Entries cannot be edited.',
  },
  defaultSort: '-createdAt',
  access: {
    read: hasPermission('auditView'),
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  fields: [
    { name: 'user', type: 'relationship', relationTo: 'users' },
    { name: 'action', type: 'text', required: true },
    { name: 'collection', type: 'text', required: true, index: true },
    { name: 'docId', type: 'text' },
    { name: 'docTitle', type: 'text' },
    { name: 'details', type: 'textarea' },
  ],
}
