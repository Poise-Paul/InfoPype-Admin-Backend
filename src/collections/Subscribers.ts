import type { CollectionConfig } from 'payload'

import { hasPermission } from '../access/permissions'

/**
 * The Daily Pype newsletter list. People sign up on the news site and confirm by email
 * (double opt-in), so only addresses marked "Subscribed" should ever be emailed.
 * Entries are created only through /api/newsletter/subscribe, never by hand.
 * Readers' email addresses are personal data, so only staff who can export reports see the list.
 */
export const Subscribers: CollectionConfig = {
  slug: 'subscribers',
  labels: { singular: 'Subscriber', plural: 'Subscribers' },
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'status', 'source', 'createdAt'],
    group: 'Growth',
    description: 'Readers who signed up for The Daily Pype. Only "Subscribed" readers confirmed by email — send newsletters to those only.',
  },
  defaultSort: '-createdAt',
  access: {
    read: hasPermission('analyticsExport'),
    create: () => false,
    update: hasPermission('analyticsExport'),
    delete: hasPermission('analyticsExport'),
  },
  fields: [
    { name: 'email', type: 'email', required: true, unique: true, index: true, admin: { readOnly: true } },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'pending',
      index: true,
      options: [
        { label: 'Waiting for confirmation', value: 'pending' },
        { label: 'Subscribed', value: 'subscribed' },
        { label: 'Unsubscribed', value: 'unsubscribed' },
      ],
    },
    { name: 'source', type: 'text', admin: { readOnly: true, description: 'Which sign-up form they used.' } },
    { name: 'confirmedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
    { name: 'unsubscribedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
    // Internal: when the last confirmation email went out (to avoid resending on every click).
    { name: 'lastEmailAt', type: 'date', admin: { hidden: true } },
    // Internal: SHA-256 of the secret in the confirm / unsubscribe links. The link itself is never stored.
    { name: 'tokenHash', type: 'text', index: true, admin: { hidden: true }, access: { read: () => false, update: () => false } },
  ],
}
