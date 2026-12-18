# InfoPype Admin — newsroom backend & API

The staff admin for InfoPype (e.g. `admin.infopype.ng`). It holds every story, category, ad, user and view count, and serves the public API that the news site (`infopype.ng`, a separate repo) reads from.

**Stack:** Next.js 16 · Payload CMS 3.97 · PostgreSQL · hosted on Netlify · media on Cloudflare R2 (any S3-compatible bucket).

---

## What's inside

| Area | What it does |
|---|---|
| **Stories** | Title, subtitle, featured image, rich-text body, category, tags, author, SEO and social caption. Status: Draft → In review → Scheduled → Published. |
| **Review flow** | Anyone without *Publish without review* who presses Publish is sent to **In review** instead. |
| **Breaking Stories** | Every story goes in the moment it's published. Keeps the newest **20** (set in Site settings), so each new story pushes the oldest out. Pinned stories sit on top. |
| **Hot & Trending** | The top **25** (choose 10–30) published stories by views over the last **7 days**. Rebuilt hourly. If there were no views in that window, **the last list stays**. Pinned stories are forced in. |
| **View tracking** | One row per story per day (atomic upsert), plus an all-time count on each story. Bots are ignored. |
| **Ad Manager** | Banner (image), JavaScript/HTML tag and text ads; placements with sizes (728×90 leaderboards, 300×250 MPU, 300×600 half page, 320×100 mobile); start/end dates; weighting; impression and click counts. |
| **Analytics** | Dashboard numbers, top stories, views by day and by category, and CSV export. |
| **Roles & permissions** | Super-Admin, Admin, Editor, Analytics. See below. |
| **Audit log** | Who created, edited, published or deleted what, and when. |
| **Email (Resend)** | New staff get a branded welcome email with a link to set their own password. "Forgot password?" sends a branded reset email. Links work for 24 hours. |
| **Site settings** | Name, tagline, feed sizes, and social profile links (Facebook, X, Instagram, LinkedIn, TikTok, Medium). |

### Roles

The **Super-Admin** always has every function and can't be restricted. Under **Team → Roles & Permissions** they can tick or untick any function for Admin, Editor and Analytics. Under **Users & Roles → (person) → Per-user permission overrides** they can grant or remove a function for one person only.

Default functions (the Super-Admin can change any of these):

| Function | Admin | Editor | Analytics |
|---|:-:|:-:|:-:|
| Create & edit own stories | ✓ | ✓ | |
| Edit anyone's stories | ✓ | | |
| Publish without review | ✓ | | |
| Delete stories | ✓ | | |
| Pin / remove in Breaking and Hot & Trending | ✓ | | |
| Post to social media | ✓ | ✓ | |
| Manage Ad Manager | ✓ | | |
| View analytics & reports | ✓ | ✓ | ✓ |
| Export reports | ✓ | | ✓ |
| Invite / remove Editors and Analytics users | ✓ | | |
| Manage Admins | | | |
| Site settings & integrations | | | |
| View audit log | ✓ | | |

These rules always apply:

- An Admin can never edit, suspend or delete a Super-Admin.
- Nobody can change their own role.
- Only the Super-Admin edits the permission matrix and per-user overrides.
- There is always at least one active Super-Admin.
- The very first account created becomes the Super-Admin.

---

## Run it locally

Requirements: Node 22+, PostgreSQL 15+ (local install, Docker, or a free Neon branch).

```bash
npm install
cp .env.example .env          # then fill in DATABASE_URL and PAYLOAD_SECRET at least
npm run migrate               # creates the tables
npm run seed                  # 10 categories, default permissions, first Super-Admin from SEED_ADMIN_*
npm run dev                   # http://localhost:3000/admin
```

Optional: `node scripts/smoke-test.mjs` runs 53 end-to-end checks covering roles, review, feeds, views, scheduling, ads and analytics. It creates test users and stories, so **only run it against a local or test database**. Set `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `CRON_SECRET` if they differ from `.env`.

### Changing the data model

Edit a collection in `src/collections/`, then:

```bash
npm run migrate:create -- describe-change   # writes a migration into src/migrations
npm run migrate                              # applies it locally
npm run generate:types
```

Commit the migration. Netlify applies it on the next deploy.

---

## Deploy to Netlify

1. **Database.** Create a Postgres database on Neon (or Supabase) and copy the **pooled** connection string.
2. **Media bucket.** Create a Cloudflare R2 bucket (e.g. `infopype-media`), an API token with read/write access, and a public URL. A custom domain such as `media.infopype.ng` is best.
3. **Netlify site.** Import this repo. `netlify.toml` already sets the build (`npm run ci` runs migrations, then builds) and Node 22.
4. **Environment variables.** Set these in Site configuration → Environment variables:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | Neon pooled connection string |
   | `PAYLOAD_SECRET` | `openssl rand -hex 32` |
   | `NEXT_PUBLIC_SERVER_URL` | `https://admin.infopype.ng` |
   | `NEWS_SITE_URL` | `https://infopype.ng` (comma-separate extra domains, e.g. `https://www.infopype.ng`) |
   | `REVALIDATE_SECRET` | random string; the news site uses the same one |
   | `CRON_SECRET` | random string |
   | `S3_BUCKET`, `S3_ENDPOINT`, `S3_REGION=auto`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL` | from R2 |
   | `RESEND_API_KEY` | from resend.com → API Keys |
   | `EMAIL_FROM_ADDRESS` | e.g. `newsroom@infopype.ng`. The domain must be verified in Resend. |
   | `EMAIL_FROM_NAME` | `InfoPype Newsroom` |

5. **Email.** In Resend, add the domain `infopype.ng` and copy the DNS records it gives you (SPF, DKIM and an MX record for bounces) into your DNS. Wait for it to show **Verified**, then create an API key with *Sending access*. Until the domain is verified, Resend only delivers to your own Resend sign-up address.
6. **Domain.** Add `admin.infopype.ng` under Domain management.
7. **First login.** Either run `npm run seed` once from your machine with the production `DATABASE_URL` and `SEED_ADMIN_*` set, or open `/admin` and create the first user (it becomes the Super-Admin). The seed also adds the 10 categories, so run it either way.
8. **Scheduled job.** `netlify/functions/maintenance.mts` runs every 5 minutes. It publishes scheduled stories and rebuilds Hot & Trending at most once an hour. Check it under Logs → Functions.

> **Note:** Netlify functions time out after about 10 seconds by default. All requests here are short. If the site grows very large, the trending rebuild can move to a Render cron job calling the same `/api/jobs/maintenance` endpoint.

---

## API for the news site

Base URL: `https://admin.infopype.ng/api`. Everything below is public unless marked otherwise.

| Method & path | Returns |
|---|---|
| `GET /feeds/breaking` | `{ posts: [...] }`: latest 20, pinned first |
| `GET /feeds/trending` | `{ calculatedAt, posts: [...] }` |
| `GET /navigation` | `{ main: [...], more: [...] }`: categories for the header and the "More Categories" menu |
| `GET /posts?where[slug][equals]=...&depth=2` | A single published story (standard Payload REST) |
| `GET /posts?where[category.slug][equals]=sports&sort=-publishedAt&limit=12&page=1` | Category listing |
| `GET /globals/site-settings` | Site name, social links, feed sizes |
| `POST /track/view` with body `{ "postId": 12 }` or `{ "slug": "..." }` | Counts one view. Call it once per article page view, from the browser. |
| `GET /ads/placement/:placement` | `{ ad }` for that slot, or `{ ad: null }`. Counts an impression. |
| `GET /ads/click/:id` | Counts a click, then redirects to the advertiser |

Each post in a feed looks like this: `{ id, title, subtitle, excerpt, slug, publishedAt, views, category{ id, name, slug }, author{ id, name }, featuredImage{ url, alt, width, height, sizes{ thumbnail, card, hero } }, pinned{ breaking, trending } }`.

Ad placements: `home-leaderboard`, `home-mid`, `home-under-lead`, `sidebar-mpu`, `sidebar-half-page`, `article-inline`, `article-bottom`, `mobile-banner`, `text-link`.

**Staff-only endpoints:**

- `POST /feeds/pin` with body `{ postId, feed: "breaking" | "trending", pinned }`. Needs the *Pin* function.
- `POST /feeds/trending/recalculate`
- `GET /analytics/summary?days=30`. Needs *View analytics*.
- `GET /analytics/export?days=30`: CSV. Needs *Export reports*.
- `GET /me/permissions`
- `POST /jobs/maintenance`. Needs the `x-cron-secret` header.

**Cache refresh.** When a story, category, ad or setting changes, the admin sends `POST {NEWS_SITE_URL}/api/revalidate` with the header `x-revalidate-secret` and a body of `{ tags: [...] }`. Tags used: `posts`, `breaking`, `trending`, `post:<slug>`, `ads`, `layout`, `settings`. The news site implements that route.

---

## Project layout

```
src/
  access/permissions.ts     roles, permission list, defaults, permission checks
  collections/              Posts, Categories, Tags, Media, Ads, Users, PostViews, AuditLogs
  globals/                  RolePermissions (matrix), SiteSettings, TrendingFeed
  endpoints/index.ts        feeds, view tracking, ads, pinning, jobs, analytics
  lib/feeds.ts              Breaking / Trending logic, view upsert, scheduled publishing
  lib/email.ts              branded email template (welcome, password reset)
  hooks/                    audit log, news-site cache refresh
  components/               admin logo, icon, dashboard
  migrations/               database migrations (committed)
  seed/                     categories + first Super-Admin
netlify/functions/maintenance.mts   5-minute scheduled job
scripts/smoke-test.mjs             end-to-end checks
```

## Not in this version yet

- **Automatic posting to social media.** Each story has a social caption and the settings hold the profile links. Auto-posting needs each platform's developer app and API keys (Meta, X, LinkedIn, TikTok, Medium), and is the next phase.
