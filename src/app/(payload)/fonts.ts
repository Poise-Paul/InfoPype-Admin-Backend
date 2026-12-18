import { Bricolage_Grotesque } from 'next/font/google'

/**
 * Display face from the Figma file (wordmark, page titles, headline, big numbers).
 * Loaded through next/font so it is self-hosted and always applied: a CSS @import in custom.scss
 * is dropped by the browser because Payload's own stylesheet comes first.
 * Exposed as the CSS variable --font-bricolage on <html>.
 */
export const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: 'variable',
  display: 'swap',
  variable: '--font-bricolage',
})
