import type { CollectionConfig } from 'payload'

import { hasPermission } from '../access/permissions'
import { auditAfterChange, auditAfterDelete } from '../hooks/audit'

/**
 * Reader comments on stories. Posted from the news site by signed-in readers.
 *
 * A comment goes live straight away when its writer is trusted and nothing looks wrong.
 * It waits for a moderator when it's the reader's first comment, contains a link or a
 * blocked word (Settings › Comments), or has been reported by several readers.
 */
export const Comments: CollectionConfig = {
  slug: 'comments',
  labels: { singular: 'Comment', plural: 'Comments' },
  admin: {
    useAsTitle: 'body',
    defaultColumns: ['body', 'reader', 'post', 'status', 'reports', 'createdAt'],
    group: 'Community',
    description:
      'Approve a waiting comment by setting it to Live. Select several rows and use Edit to approve or hide them together. Ban repeat offenders under Commenters.',
    listSearchableFields: ['body'],
    components: {
      beforeListTable: ['/components/admin/comments/CommentTabs#CommentTabs'],
    },
  },
  defaultSort: '-createdAt',
  access: {
    read: hasPermission('commentsModerate'),
    create: () => false,
    update: hasPermission('commentsModerate'),
    delete: hasPermission('commentsModerate'),
  },
  fields: [
    {
      name: 'body',
      type: 'textarea',
      required: true,
      maxLength: 1000,
      label: 'Comment',
      admin: { rows: 4, components: { Cell: '/components/admin/comments/CommentCell#CommentCell' } },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'pending',
      index: true,
      options: [
        { label: 'Waiting', value: 'pending' },
        { label: 'Live', value: 'live' },
        { label: 'Hidden', value: 'hidden' },
      ],
      admin: {
        position: 'sidebar',
        components: {
          Cell: {
            path: '/components/admin/cells/BoolCell#StatusCell',
            clientProps: { tones: { pending: 'amber', live: 'green', hidden: 'grey' }, labels: { pending: 'Waiting', live: 'Live', hidden: 'Hidden' } },
          },
        },
      },
    },
    {
      name: 'heldReason',
      type: 'text',
      label: 'Why it was held',
      admin: { position: 'sidebar', readOnly: true, condition: (data) => Boolean(data?.heldReason) },
    },
    { name: 'post', type: 'relationship', relationTo: 'posts', required: true, index: true, label: 'Story', admin: { readOnly: true } },
    { name: 'reader', type: 'relationship', relationTo: 'readers', required: true, index: true, label: 'Written by', admin: { readOnly: true } },
    {
      name: 'parent',
      type: 'relationship',
      relationTo: 'comments',
      index: true,
      label: 'In reply to',
      admin: { readOnly: true, condition: (data) => Boolean(data?.parent) },
    },
    { name: 'likes', type: 'number', defaultValue: 0, admin: { position: 'sidebar', readOnly: true } },
    { name: 'reports', type: 'number', defaultValue: 0, index: true, admin: { position: 'sidebar', readOnly: true } },
  ],
  hooks: {
    afterChange: [
      auditAfterChange('comments'),
      async ({ doc, previousDoc, req, operation }) => {
        const { afterCommentChange } = await import('../lib/comments')
        await afterCommentChange(req.payload, doc, operation === 'update' ? previousDoc : undefined, Boolean(req.user), req)
        return doc
      },
    ],
    afterDelete: [
      auditAfterDelete('comments'),
      async ({ doc, req }) => {
        const { recountPost } = await import('../lib/comments')
        await recountPost(req.payload, doc.post, req)
        return doc
      },
    ],
  },
}
