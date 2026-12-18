#!/usr/bin/env node
/**
 * End-to-end check of roles, permissions, feeds, ads and analytics against a running admin.
 * Creates test users and stories, so run it against a LOCAL / test database only.
 *
 *   BASE_URL=http://localhost:3000 ADMIN_EMAIL=... ADMIN_PASSWORD=... CRON_SECRET=... node scripts/smoke-test.mjs
 */
const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
const SA = { email: process.env.ADMIN_EMAIL || 'admin@infopype.ng', password: process.env.ADMIN_PASSWORD || 'InfoPype!2026' }
const CRON = process.env.CRON_SECRET || 'local-cron'
const stamp = Date.now().toString(36)

let passed = 0
let failed = 0
const check = (name, cond, extra = '') => {
  if (cond) {
    passed++
    console.log(`  ✓ ${name}`)
  } else {
    failed++
    console.log(`  ✗ ${name} ${extra}`)
  }
}

async function api(path, { token, method = 'GET', body, headers = {}, redirect = 'follow' } = {}) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    redirect,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { Authorization: `JWT ${token}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    data = text
  }
  return { status: res.status, data, headers: res.headers }
}

const login = async (email, password) => (await api('/users/login', { method: 'POST', body: { email, password } })).data.token

const richText = (text) => ({
  root: {
    type: 'root',
    format: '',
    indent: 0,
    version: 1,
    direction: 'ltr',
    children: [
      { type: 'paragraph', format: '', indent: 0, version: 1, direction: 'ltr', children: [{ type: 'text', text, version: 1, format: 0, mode: 'normal', style: '', detail: 0 }] },
    ],
  },
})

const story = (title, extra = {}) => ({ title, subtitle: `${title} — subtitle`, content: richText(`${title} body`), category: 2, ...extra })

console.log(`\nInfoPype admin smoke test → ${BASE}\n`)

// ---------- Accounts ----------
console.log('Accounts & roles')
const sa = await login(SA.email, SA.password)
check('Super-Admin can log in', !!sa)

const mk = async (token, role, name) =>
  api('/users', { token, method: 'POST', body: { email: `${role}.${stamp}@test.infopype.ng`, password: 'Test!12345', name, role } })

const adminRes = await mk(sa, 'admin', 'Test Admin')
check('Super-Admin creates an Admin', adminRes.status === 201, JSON.stringify(adminRes.data).slice(0, 200))
const admin = await login(`admin.${stamp}@test.infopype.ng`, 'Test!12345')

const editorRes = await mk(admin, 'editor', 'Nneka Eze')
check('Admin creates an Editor', editorRes.status === 201)
const editorId = editorRes.data?.doc?.id
const editor = await login(`editor.${stamp}@test.infopype.ng`, 'Test!12345')

const analyticsRes = await mk(admin, 'analytics', 'Test Analyst')
check('Admin creates an Analytics user', analyticsRes.status === 201)
const analyst = await login(`analytics.${stamp}@test.infopype.ng`, 'Test!12345')

const adminMakesSuper = await api('/users', { token: admin, method: 'POST', body: { email: `x.${stamp}@t.ng`, password: 'Test!12345', name: 'X', role: 'super-admin' } })
check('Admin cannot create a Super-Admin', adminMakesSuper.status >= 400)
const adminMakesAdmin = await api('/users', { token: admin, method: 'POST', body: { email: `y.${stamp}@t.ng`, password: 'Test!12345', name: 'Y', role: 'admin' } })
check('Admin cannot create another Admin (by default)', adminMakesAdmin.status >= 400)

const me = await api('/users/me', { token: sa })
const saId = me.data.user.id
const adminDelSuper = await api(`/users/${saId}`, { token: admin, method: 'DELETE' })
check('Admin cannot delete the Super-Admin', adminDelSuper.status >= 400)
const adminEditSuper = await api(`/users/${saId}`, { token: admin, method: 'PATCH', body: { name: 'Hacked' } })
check('Admin cannot edit the Super-Admin', adminEditSuper.status >= 400)
const editorSelfPromote = await api(`/users/${editorId}`, { token: editor, method: 'PATCH', body: { role: 'admin' } })
const editorAfter = await api(`/users/${editorId}`, { token: sa })
check('Editor cannot promote themself', editorAfter.data.role === 'editor', `status ${editorSelfPromote.status}`)
const editorListUsers = await api('/users?limit=50', { token: editor })
check('Editor only sees their own account', editorListUsers.data.totalDocs === 1)

const adminMatrix = await api('/globals/role-permissions', { token: admin, method: 'POST', body: { editor: { storiesPublish: true } } })
check('Admin cannot change the permission matrix', adminMatrix.status >= 400)

// ---------- Stories & review ----------
console.log('\nStories, review and publishing')
const ePost = await api('/posts', { token: editor, method: 'POST', body: story(`Editor story ${stamp}`, { status: 'published', pinBreaking: true }) })
check('Editor can create a story', ePost.status === 201, JSON.stringify(ePost.data).slice(0, 300))
check('Editor "publish" is sent to review', ePost.data?.doc?.status === 'review', ePost.data?.doc?.status)
check('Editor cannot pin', ePost.data?.doc?.pinBreaking === false)
check('Author set to the editor', ePost.data?.doc?.author === editorId || ePost.data?.doc?.author?.id === editorId)
const ePostId = ePost.data?.doc?.id

const anonDraft = await api(`/posts/${ePostId}`)
check('Public cannot read a story in review', anonDraft.status >= 400)

const aPost = await api('/posts', { token: admin, method: 'POST', body: story(`Admin story ${stamp}`, { status: 'published' }) })
check('Admin publishes directly', aPost.data?.doc?.status === 'published' && !!aPost.data?.doc?.publishedAt)
const editOther = await api(`/posts/${aPost.data.doc.id}`, { token: editor, method: 'PATCH', body: { title: 'Changed by editor' } })
check("Editor cannot edit someone else's story", editOther.status >= 400)
const editorDelete = await api(`/posts/${ePostId}`, { token: editor, method: 'DELETE' })
check('Editor cannot delete stories', editorDelete.status >= 400)

// Super-Admin grants "Publish without review" to all Editors
const grant = await api('/globals/role-permissions', { token: sa, method: 'POST', body: { editor: { storiesPublish: true } } })
check('Super-Admin grants Editors "Publish without review"', grant.status === 200)
const ePub = await api(`/posts/${ePostId}`, { token: editor, method: 'PATCH', body: { status: 'published' } })
check('Editor can now publish', ePub.data?.doc?.status === 'published', ePub.data?.doc?.status)

// Per-user override: remove it again for this one editor only
const override = await api(`/users/${editorId}`, { token: sa, method: 'PATCH', body: { permissionOverrides: [{ permission: 'storiesPublish', effect: 'remove' }] } })
check('Super-Admin sets a per-user override', override.status === 200)
const adminOverride = await api(`/users/${editorId}`, { token: admin, method: 'PATCH', body: { permissionOverrides: [{ permission: 'adsManage', effect: 'grant' }] } })
const afterAdminOverride = await api(`/users/${editorId}`, { token: sa })
check('Admin cannot set per-user overrides', !afterAdminOverride.data.permissionOverrides?.some((o) => o.permission === 'adsManage'), `status ${adminOverride.status}`)
const editor2 = await login(`editor.${stamp}@test.infopype.ng`, 'Test!12345')
const perms = await api('/me/permissions', { token: editor2 })
check('Override removes publish for that editor only', !perms.data.permissions?.includes('storiesPublish'), JSON.stringify(perms.data))
const ePost2 = await api('/posts', { token: editor2, method: 'POST', body: story(`Editor second ${stamp}`, { status: 'published' }) })
check('…and their new story goes to review', ePost2.data?.doc?.status === 'review')
await api('/globals/role-permissions', { token: sa, method: 'POST', body: { editor: { storiesPublish: false } } })

// ---------- Breaking ----------
console.log('\nBreaking Stories (latest 20)')
const created = []
for (let i = 1; i <= 24; i++) {
  const r = await api('/posts', {
    token: sa,
    method: 'POST',
    body: story(`Breaking test ${i} ${stamp}`, { status: 'published', publishedAt: new Date(Date.now() + i * 1000).toISOString() }),
  })
  created.push(r.data.doc)
}
const breaking = await api('/feeds/breaking')
check('Breaking returns at most 20', breaking.data.posts.length === 20, `got ${breaking.data.posts.length}`)
check('Newest story is first', breaking.data.posts[0].id === created[23].id)
check('Oldest test stories pushed out', !breaking.data.posts.some((p) => p.id === created[0].id))
const pin = await api('/feeds/pin', { token: admin, method: 'POST', body: { postId: created[0].id, feed: 'breaking', pinned: true } })
const breaking2 = await api('/feeds/breaking')
check('A pinned story goes to the top', pin.status === 200 && breaking2.data.posts[0].id === created[0].id)
check('Still 20 with a pin', breaking2.data.posts.length === 20)
const editorPin = await api('/feeds/pin', { token: editor, method: 'POST', body: { postId: created[1].id, feed: 'breaking', pinned: true } })
check('Editor cannot pin via the API', editorPin.status === 403)
await api('/feeds/pin', { token: admin, method: 'POST', body: { postId: created[0].id, feed: 'breaking', pinned: false } })

// ---------- Views & trending ----------
console.log('\nViews and Hot & Trending')
const viewPlan = [[created[5], 9], [created[2], 6], [created[10], 3]]
for (const [post, n] of viewPlan) for (let i = 0; i < n; i++) await api('/track/view', { method: 'POST', body: { postId: post.id } })
await api('/track/view', { method: 'POST', body: { slug: created[10].slug } })
const bot = await api('/track/view', { method: 'POST', body: { postId: created[2].id }, headers: { 'user-agent': 'Googlebot/2.1' } })
check('Bots are not counted', bot.data.counted === false)
const draftView = await api('/track/view', { method: 'POST', body: { postId: ePost2.data.doc.id } })
check('Unpublished stories are not counted', draftView.status === 404)
const recalc = await api('/jobs/maintenance?force=1', { method: 'POST', headers: { 'x-cron-secret': CRON } })
check('Maintenance job runs with the secret', recalc.status === 200, JSON.stringify(recalc.data))
const noSecret = await api('/jobs/maintenance', { method: 'POST' })
check('Maintenance job refuses without the secret', noSecret.status === 403)
const trending = await api('/feeds/trending')
const runIds = new Set(created.map((c) => c.id))
const top3 = trending.data.posts.filter((p) => runIds.has(p.id)).slice(0, 3).map((p) => p.id)
check('Trending ordered by 7-day views', JSON.stringify(top3) === JSON.stringify([created[5].id, created[2].id, created[10].id]), JSON.stringify(top3))
const post5 = await api(`/posts/${created[5].id}`, { token: sa })
check('All-time view count stored on the story', post5.data.views === 9, String(post5.data.views))

// ---------- Scheduled ----------
console.log('\nScheduled publishing')
const sched = await api('/posts', { token: sa, method: 'POST', body: story(`Scheduled ${stamp}`, { status: 'scheduled', publishedAt: new Date(Date.now() + 2500).toISOString() }) })
check('Story can be scheduled', sched.data?.doc?.status === 'scheduled', sched.data?.doc?.status)
await new Promise((r) => setTimeout(r, 3000))
const job = await api('/jobs/maintenance', { method: 'POST', headers: { 'x-cron-secret': CRON } })
check('Due story published by the job', job.data.scheduledPublished >= 1, JSON.stringify(job.data))

// ---------- Ads ----------
console.log('\nAd Manager')
const editorAd = await api('/ads', { token: editor, method: 'POST', body: { name: 'x', type: 'text', placement: 'text-link' } })
check('Editor cannot manage ads', editorAd.status >= 400)
const ad = await api('/ads', { token: admin, method: 'POST', body: { name: `Text ad ${stamp}`, type: 'text', placement: 'text-link', headline: 'Fast data', body: 'Get 10GB', link: 'https://example.com/promo' } })
check('Admin creates a text ad', ad.status === 201)
const served = await api('/ads/placement/text-link')
check('Ad served for its placement', served.data.ad?.headline === 'Fast data')
const servedAd = await api(`/ads/${served.data.ad?.id}`, { token: admin })
const click = await api(`/ads/click/${ad.data.doc.id}`, { redirect: 'manual' })
check('Click redirects to the advertiser', click.status === 302 && click.headers.get('location') === 'https://example.com/promo')
const adAfter = await api(`/ads/${ad.data.doc.id}`, { token: admin })
check('Impressions and clicks counted', servedAd.data.impressions >= 1 && adAfter.data.clicks === 1)
const anonAds = await api('/ads')
check('Raw ad list is not public', anonAds.status >= 400 || anonAds.data.totalDocs === 0)

// ---------- Analytics ----------
console.log('\nAnalytics')
const sum = await api('/analytics/summary?days=7', { token: analyst })
check('Analytics user sees the summary', sum.status === 200 && sum.data.totalViews >= 19, JSON.stringify(sum.data).slice(0, 200))
const exp = await api('/analytics/export?days=7', { token: analyst })
check('Analytics user can export CSV', exp.status === 200 && String(exp.data).startsWith('id,title'))
const edExp = await api('/analytics/export', { token: editor })
check('Editor cannot export (by default)', edExp.status === 403)
const anPost = await api('/posts', { token: analyst, method: 'POST', body: story('nope') })
check('Analytics user cannot write stories', anPost.status >= 400)
const audit = await api('/audit-logs?limit=5', { token: admin })
check('Audit log records changes', audit.data.totalDocs > 0)
const auditEditor = await api('/audit-logs', { token: editor })
check('Editor cannot read the audit log', auditEditor.status >= 400 || auditEditor.data.totalDocs === 0)

// ---------- Clean-up ----------
console.log('\nClean-up')
const del = await api(`/posts/${created[5].id}`, { token: admin, method: 'DELETE' })
check('Admin can delete a story that has views', del.status === 200, JSON.stringify(del.data).slice(0, 200))
const delEditor = await api(`/users/${editorId}`, { token: admin, method: 'DELETE' })
check('Admin can remove an Editor', delEditor.status === 200)

console.log(`\n${passed} passed, ${failed} failed\n`)
process.exit(failed ? 1 : 0)
