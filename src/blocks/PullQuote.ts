import type { Block } from 'payload'

/**
 * Pull quote for the story body ("+" menu › Pull quote).
 * The news site draws it with the big orange quote mark and a "— who said it" line under it.
 */
export const PullQuote: Block = {
  slug: 'pullQuote',
  interfaceName: 'PullQuoteBlock',
  labels: { singular: 'Pull quote', plural: 'Pull quotes' },
  fields: [
    {
      name: 'quote',
      type: 'textarea',
      required: true,
      maxLength: 280,
      admin: { rows: 3, placeholder: 'Nobody should spend four hours of their day on one bridge.' },
    },
    {
      name: 'attribution',
      type: 'text',
      label: 'Who said it',
      maxLength: 120,
      admin: { placeholder: 'Commissioner for Transportation, Lagos State' },
    },
  ],
}
