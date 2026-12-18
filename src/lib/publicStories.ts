import type { Payload, Where } from 'payload'

import { editionWhere, shapePost } from './feeds'

/**
 * Public, read-only story reads for the news site.
 *
 * Author accounts are private (only staff can read users), so the plain /api/posts response
 * carries just an author id. These helpers read with overrideAccess but only ever return
 * published stories, and only the safe fields: the author's name, never their email or role.
 */

type AnyDoc = Record<string, any>

const PUBLISHED: Where = { status: { equals: 'published' } }

const mediaFull = (m: AnyDoc | null | undefined) =>
  m && typeof m === 'object'
    ? {
        url: m.url ?? null,
        alt: m.alt ?? null,
        caption: m.caption ?? null,
        credit: m.credit ?? null,
        width: m.width ?? null,
        height: m.height ?? null,
        sizes: {
          thumbnail: m.sizes?.thumbnail?.url ?? null,
          card: m.sizes?.card?.url ?? null,
          hero: m.sizes?.hero?.url ?? null,
        },
      }
    : null

/**
 * Rich text can embed other documents (images, links to other stories). Payload fills those
 * in with whole documents, which could include private data or unpublished stories.
 * Keep only what the page needs.
 */
function cleanNode(node: AnyDoc): AnyDoc {
  const out: AnyDoc = { ...node }
  if (node.type === 'upload') {
    const m = mediaFull(node.value)
    out.value = m ? { ...m, sizes: { card: { url: m.sizes.card }, hero: { url: m.sizes.hero } } } : null
  }
  if ((node.type === 'link' || node.type === 'autolink') && node.fields?.doc) {
    const d = node.fields.doc.value
    const ok = d && typeof d === 'object' && d.status === 'published' && d.slug
    out.fields = {
      ...node.fields,
      doc: ok
        ? { relationTo: node.fields.doc.relationTo, value: { slug: d.slug, category: { slug: d.category?.slug ?? null } } }
        : null,
    }
  }
  if (node.type === 'block' && node.fields?.blockType === 'pullQuote') {
    // Only the text the site needs.
    return {
      type: 'block',
      version: node.version,
      fields: { blockType: 'pullQuote', quote: String(node.fields.quote ?? ''), attribution: node.fields.attribution ?? null },
    }
  }
  if (node.type === 'relationship' || node.type === 'block' || node.type === 'inlineBlock') {
    // Other blocks and embedded documents are never passed through.
    return { type: node.type, version: node.version }
  }
  if (Array.isArray(node.children)) out.children = node.children.map(cleanNode)
  return out
}

/** Full story for the story page. */
export async function getPublicStory(payload: Payload, slug: string) {
  const res = await payload.find({
    collection: 'posts',
    where: { and: [PUBLISHED, { slug: { equals: slug } }] },
    depth: 2,
    limit: 1,
    overrideAccess: true,
  })
  const p = res.docs[0] as AnyDoc | undefined
  if (!p) return null
  return {
    ...shapePost(p),
    author:
      p.author && typeof p.author === 'object'
        ? {
            id: p.author.id,
            name: p.author.name,
            jobTitle: p.author.jobTitle ?? null,
            avatar: p.author.avatar && typeof p.author.avatar === 'object'
              ? (p.author.avatar.sizes?.thumbnail?.url ?? p.author.avatar.url ?? null)
              : null,
          }
        : null,
    featuredImage: mediaFull(p.featuredImage),
    content: p.content?.root ? { root: cleanNode(p.content.root) } : null,
    // Quick gist points, in order; empty points dropped.
    gist: Array.isArray(p.gist)
      ? p.gist.map((g: AnyDoc) => String(g?.point ?? '').trim()).filter(Boolean)
      : [],
    tags: Array.isArray(p.tags)
      ? p.tags.filter((t: AnyDoc) => t && typeof t === 'object').map((t: AnyDoc) => ({ id: t.id, name: t.name, slug: t.slug }))
      : [],
    // Every country edition the story runs in (home first): the site redirects other countries' domains.
    editions: Array.isArray(p.editions)
      ? p.editions.filter((e: AnyDoc) => e && typeof e === 'object' && e.active).map((e: AnyDoc) => e.code as string)
      : [],
    metaTitle: p.metaTitle ?? null,
    metaDescription: p.metaDescription ?? null,
    socialCaption: p.socialCaption ?? null,
    updatedAt: p.updatedAt,
  }
}

export type StoryListQuery = {
  section?: number
  tag?: number
  q?: string
  exclude?: number
  page?: number
  limit?: number
  /** latest (default) or popular (most read of all time) */
  sort?: 'latest' | 'popular'
  /** Country edition code ("ng"); none = every live country (the infopype.com hub). */
  edition?: string | null
}

/** Paged list of published stories, newest first: a section, a tag, a search, or everything. */
export async function listPublicStories(payload: Payload, query: StoryListQuery) {
  const and: Where[] = [PUBLISHED, await editionWhere(payload, query.edition)]
  if (query.section) and.push({ or: [{ category: { equals: query.section } }, { sections: { in: [query.section] } }] })
  if (query.tag) and.push({ tags: { in: [query.tag] } })
  if (query.exclude) and.push({ id: { not_equals: query.exclude } })
  if (query.q) {
    const q = query.q.slice(0, 100)
    and.push({ or: [{ title: { like: q } }, { subtitle: { like: q } }, { excerpt: { like: q } }] })
  }
  const res = await payload.find({
    collection: 'posts',
    where: { and },
    sort: query.sort === 'popular' ? ['-views', '-publishedAt'] : '-publishedAt',
    depth: 1,
    page: Math.max(1, query.page ?? 1),
    limit: Math.min(50, Math.max(1, query.limit ?? 12)),
    overrideAccess: true,
    select: {
      title: true,
      subtitle: true,
      excerpt: true,
      slug: true,
      publishedAt: true,
      views: true,
      category: true,
      sections: true,
      homeEdition: true,
      author: true,
      featuredImage: true,
      pinBreaking: true,
      pinTrending: true,
      pinTopStories: true,
    },
  })
  return {
    docs: res.docs.map((d) => shapePost(d as AnyDoc)),
    page: res.page ?? 1,
    totalPages: res.totalPages,
    totalDocs: res.totalDocs,
  }
}
