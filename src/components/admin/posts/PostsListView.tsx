import type { Payload, PayloadRequest, SanitizedPermissions, Where } from 'payload'

import { DefaultListView, SetStepNav } from '@payloadcms/ui'
import React from 'react'

import { getPermissions } from '../../../access/permissions'
import type { Category, Media, Post, User } from '../../../payload-types'
import { Icon } from '../icons'
import { PostsFilters } from './PostsFilters'
import { PostsTable, type PostRow } from './PostsTable'

type Props = {
  payload?: Payload
  user?: User | null
  permissions?: SanitizedPermissions
  params?: { segments?: string[] }
  searchParams?: Record<string, string | string[] | undefined>
  viewType?: string
  [key: string]: unknown
}

const STATUS_TABS = [
  { key: 'all', label: 'All' },
  { key: 'published', label: 'Published' },
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'review', label: 'In review' },
  { key: 'draft', label: 'Drafts' },
] as const
type StatusKey = (typeof STATUS_TABS)[number]['key']

const RANGES: Record<string, number> = { '7d': 7, '30d': 30, '90d': 90 }
const PER_PAGE = 20

const num = new Intl.NumberFormat('en-NG')
const compact = new Intl.NumberFormat('en-NG', { notation: 'compact', maximumFractionDigits: 1 })
const dateFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'Africa/Lagos',
})

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || ''

/**
 * Figma "All posts" screen: status tabs with counts, section / author / date filters,
 * a table with thumbnails and status pills, bulk actions and numbered pages.
 * Inside pick-a-story drawers (and trash) Payload's own list is kept, because those need its selection logic.
 */
export async function PostsListView(props: Props) {
  const { payload, user, permissions, params, searchParams = {}, viewType } = props

  if (!payload || !user || !params?.segments || viewType === 'trash') {
    const {
      payload: _p,
      user: _u,
      permissions: _perm,
      params: _par,
      searchParams: _sp,
      i18n: _i,
      locale: _l,
      collectionConfig: _c,
      data: _d,
      listSearchableFields: _lsf,
      limit: _lim,
      ...clientProps
    } = props
    return <DefaultListView {...(clientProps as unknown as React.ComponentProps<typeof DefaultListView>)} />
  }

  const admin = payload.config.routes.admin
  const api = payload.config.routes.api
  const req = { payload, user, context: {} } as unknown as PayloadRequest
  const perms = await getPermissions(req)
  const editsAny = perms.has('storiesEditAny')
  const canDelete = Boolean(permissions?.collections?.posts?.delete)
  const canCreate = Boolean(permissions?.collections?.posts?.create)
  const canPin = perms.has('feedsPin')
  const canExport = perms.has('analyticsExport')

  // ---- Read the filters from the address bar ----
  const statusParam = first(searchParams.status) as StatusKey
  const status: StatusKey = STATUS_TABS.some((t) => t.key === statusParam) ? statusParam : 'all'
  const search = first(searchParams.search)
  const section = first(searchParams.section)
  const author = editsAny ? first(searchParams.author) : ''
  const range = RANGES[first(searchParams.range)] ? first(searchParams.range) : 'all'
  const page = Math.max(1, Number.parseInt(first(searchParams.p), 10) || 1)

  const base: Where[] = []
  if (!editsAny) base.push({ author: { equals: user.id } })
  if (search) base.push({ or: [{ title: { like: search } }, { slug: { like: search } }, { 'author.name': { like: search } }] })
  // A story shows under a section if it is its primary section or one of its extra ones.
  if (section) base.push({ or: [{ category: { equals: section } }, { sections: { in: [section] } }] })
  if (author) base.push({ author: { equals: author } })
  if (range !== 'all') {
    const since = new Date(Date.now() - RANGES[range] * 86_400_000).toISOString()
    base.push({ or: [{ publishedAt: { greater_than_equal: since } }, { updatedAt: { greater_than_equal: since } }] })
  }
  const withStatus = (s: StatusKey): Where => ({
    and: s === 'all' ? base : [...base, { status: { equals: s } }],
  })

  const access = { overrideAccess: false, user } as const

  const [result, counts, categories, authors, sectionTotal] = await Promise.all([
    payload.find({
      collection: 'posts',
      ...access,
      where: withStatus(status),
      sort: '-createdAt',
      limit: PER_PAGE,
      page,
      depth: 1,
      select: {
        title: true,
        slug: true,
        status: true,
        views: true,
        publishedAt: true,
        updatedAt: true,
        pinBreaking: true,
        pinTrending: true,
        pinTopStories: true,
        category: true,
        sections: true,
        author: true,
        featuredImage: true,
      },
      populate: {
        categories: { name: true },
        users: { name: true },
        // url is worked out from filename, so it must be selected too.
        media: { url: true, filename: true, alt: true, thumbnailURL: true, sizes: true },
      },
    }),
    Promise.all(
      STATUS_TABS.map((t) =>
        payload
          .count({ collection: 'posts', ...access, where: withStatus(t.key) })
          .then((r) => [t.key, r.totalDocs] as const)
          .catch(() => [t.key, 0] as const),
      ),
    ).then((entries) => Object.fromEntries(entries) as Record<StatusKey, number>),
    payload
      .find({ collection: 'categories', ...access, limit: 200, sort: 'order', depth: 0, select: { name: true } })
      .then((r) => r.docs.map((c) => ({ id: String(c.id), name: (c as Category).name })))
      .catch(() => []),
    editsAny
      ? payload
          .find({ collection: 'users', ...access, limit: 200, sort: 'name', depth: 0, select: { name: true } })
          .then((r) => r.docs.map((u) => ({ id: String(u.id), name: (u as User).name })))
          .catch(() => [])
      : Promise.resolve([]),
    payload
      .count({ collection: 'categories', ...access })
      .then((r) => r.totalDocs)
      .catch(() => 0),
  ])

  const rows: PostRow[] = result.docs.map((d) => {
    const p = d as Post
    const img = p.featuredImage && typeof p.featuredImage === 'object' ? (p.featuredImage as Media) : null
    const cat = p.category && typeof p.category === 'object' ? (p.category as Category) : null
    const au = p.author && typeof p.author === 'object' ? (p.author as User) : null
    const live = p.status === 'published'
    const when = p.status === 'published' || p.status === 'scheduled' ? p.publishedAt : p.updatedAt
    return {
      id: String(p.id),
      title: p.title || 'Untitled story',
      status: p.status ?? 'draft',
      section: cat?.name ?? null,
      moreSections: Math.max(((p.sections ?? []) as unknown[]).filter((s) => String(s && typeof s === 'object' ? (s as Category).id : s) !== String(cat?.id)).length, 0),
      author: au?.name ?? null,
      views: live ? num.format(p.views ?? 0) : null,
      date: when ? dateFmt.format(new Date(when)) : '—',
      dateTitle: p.status === 'published' ? 'Published' : p.status === 'scheduled' ? 'Goes live' : 'Last edited',
      thumb: img?.sizes?.thumbnail?.url || img?.thumbnailURL || img?.url || null,
      trending: Boolean(p.pinTrending),
      breaking: Boolean(p.pinBreaking),
      top: Boolean(p.pinTopStories),
    }
  })

  // ---- Links ----
  const listUrl = `${admin}/collections/posts`
  const href = (changes: Record<string, string | number | null>) => {
    const q = new URLSearchParams()
    const current: Record<string, string> = { status, search, section, author, range, p: String(page) }
    for (const [k, v] of Object.entries({ ...current, ...changes })) {
      if (v === null || v === '' || (k === 'status' && v === 'all') || (k === 'range' && v === 'all') || (k === 'p' && String(v) === '1'))
        continue
      q.set(k, String(v))
    }
    const s = q.toString()
    return s ? `${listUrl}?${s}` : listUrl
  }

  const total = counts.all ?? 0
  const filtered = search || section || author || range !== 'all'
  const from = result.totalDocs ? (result.page! - 1) * PER_PAGE + 1 : 0
  const to = from ? from + result.docs.length - 1 : 0

  return (
    <div className="ip-page ip-posts">
      <SetStepNav nav={[{ label: editsAny ? 'All posts' : 'My posts' }]} />
      <header className="ip-page__head">
        <div>
          <h1 className="ip-page__title">{editsAny ? 'All posts' : 'My posts'}</h1>
          <p className="ip-page__sub">
            {num.format(total)} {total === 1 ? 'story' : 'stories'}
            {filtered ? (total === 1 ? ' matches these filters' : ' match these filters') : ` across ${sectionTotal} ${sectionTotal === 1 ? 'section' : 'sections'}`}.
          </p>
        </div>
        <div className="ip-page__actions">
          {canExport && (
            <a className="ip-button" href={`${api}/analytics/export?days=30`} title="Published stories with views, last 30 days">
              <Icon name="download" size={16} /> Export CSV
            </a>
          )}
          {canCreate && (
            <a className="ip-button ip-button--primary" href={`${listUrl}/create`}>
              <Icon name="plus" size={16} /> New post
            </a>
          )}
        </div>
      </header>

      <nav className="ip-tabs" aria-label="Story status">
        {STATUS_TABS.map((t) => (
          <a
            key={t.key}
            href={href({ status: t.key, p: 1 })}
            className={`ip-tabs__tab${status === t.key ? ' is-active' : ''}`}
            aria-current={status === t.key ? 'page' : undefined}
          >
            {t.label}
            <span className="ip-tabs__count">{compact.format(counts[t.key] ?? 0)}</span>
          </a>
        ))}
      </nav>

      <PostsFilters
        status={status}
        page={page}
        search={search}
        section={section}
        author={author}
        range={range}
        sections={categories}
        authors={authors}
        showAuthors={editsAny}
      />

      <PostsTable
        rows={rows}
        adminRoute={admin}
        apiRoute={api}
        sections={categories}
        canDelete={canDelete}
        canPin={canPin}
        emptyText={filtered || status !== 'all' ? 'No stories match these filters.' : 'No stories yet.'}
        footer={
          <>
            <span className="ip-posts__showing">
              {result.totalDocs ? `Showing ${num.format(from)}–${num.format(to)} of ${num.format(result.totalDocs)}` : ''}
            </span>
            {result.totalPages > 1 && <Pagination page={result.page ?? 1} pages={result.totalPages} href={(n) => href({ p: n })} />}
          </>
        }
      />

      <p className="ip-posts__note">
        <Icon name="shield" size={16} />
        {canDelete
          ? 'Deleting a story removes it from the news site straight away and cannot be undone.'
          : 'Deleting stories needs the “Delete stories” permission (Admins and Super-Admins by default).'}
      </p>
    </div>
  )
}

function Pagination({ page, pages, href }: { page: number; pages: number; href: (n: number) => string }) {
  const shown = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages))
  const list = [...shown].sort((a, b) => a - b)
  const items: (number | 'gap')[] = []
  list.forEach((n, i) => {
    if (i > 0 && n - list[i - 1] > 1) items.push('gap')
    items.push(n)
  })
  return (
    <nav className="ip-pager" aria-label="Pages">
      {page > 1 ? (
        <a className="ip-pager__btn" href={href(page - 1)} aria-label="Previous page">
          <Icon name="chevronLeft" size={16} />
        </a>
      ) : (
        <span className="ip-pager__btn is-disabled" aria-hidden>
          <Icon name="chevronLeft" size={16} />
        </span>
      )}
      {items.map((n, i) =>
        n === 'gap' ? (
          <span key={`gap-${i}`} className="ip-pager__btn is-gap">
            …
          </span>
        ) : (
          <a
            key={n}
            className={`ip-pager__btn${n === page ? ' is-active' : ''}`}
            href={href(n)}
            aria-current={n === page ? 'page' : undefined}
          >
            {num.format(n)}
          </a>
        ),
      )}
      {page < pages ? (
        <a className="ip-pager__btn" href={href(page + 1)} aria-label="Next page">
          <Icon name="chevronRight" size={16} />
        </a>
      ) : (
        <span className="ip-pager__btn is-disabled" aria-hidden>
          <Icon name="chevronRight" size={16} />
        </span>
      )}
    </nav>
  )
}

export default PostsListView
