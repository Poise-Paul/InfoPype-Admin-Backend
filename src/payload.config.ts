import { postgresAdapter } from '@payloadcms/db-postgres'
import { resendAdapter } from '@payloadcms/email-resend'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { s3Storage } from '@payloadcms/storage-s3'
import path from 'path'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { fileURLToPath } from 'url'

import { Ads } from './collections/Ads'
import { AuditLogs } from './collections/AuditLogs'
import { Categories } from './collections/Categories'
import { CommentLogins } from './collections/CommentLogins'
import { CommentReactions } from './collections/CommentReactions'
import { Comments } from './collections/Comments'
import { Editions } from './collections/Editions'
import { Media } from './collections/Media'
import { Pages } from './collections/Pages'
import { Posts } from './collections/Posts'
import { PostViews } from './collections/PostViews'
import { Readers } from './collections/Readers'
import { StoryReactions } from './collections/StoryReactions'
import { Subscribers } from './collections/Subscribers'
import { Tags } from './collections/Tags'
import { Users } from './collections/Users'
import { endpoints } from './endpoints'
import { RolePermissions } from './globals/RolePermissions'
import { SiteSettings } from './globals/SiteSettings'
import { TrendingFeed } from './globals/TrendingFeed'
import { migrations } from './migrations'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const serverURL = process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000'
const allowedOrigins = [serverURL, ...(process.env.NEWS_SITE_URL ?? '').split(',')]
  .map((s) => s.trim().replace(/\/$/, ''))
  .filter(Boolean)

// Media goes to S3-compatible storage (Cloudflare R2 recommended) when configured.
// Netlify has no permanent disk, so this must be set in production.
const useS3 = !!process.env.S3_BUCKET

export default buildConfig({
  serverURL,
  cors: allowedOrigins,
  csrf: allowedOrigins,
  admin: {
    user: Users.slug,
    importMap: { baseDir: path.resolve(dirname) },
    meta: {
      titleSuffix: ' — InfoPype Admin',
      icons: [{ rel: 'icon', type: 'image/svg+xml', url: '/favicon.svg' }],
    },
    components: {
      graphics: {
        Logo: '/components/Logo#Logo',
        Icon: '/components/Icon#Icon',
      },
      // Figma shell: dark grouped sidebar + top bar (search, View site, New post) on every screen.
      Nav: '/components/admin/Nav#Nav',
      actions: ['/components/admin/HeaderActions#HeaderActions'],
      views: {
        // Figma "Admin-Dashboard" replaces Payload's list of collection cards.
        dashboard: { Component: '/components/admin/DashboardView#DashboardView' },
      },
      // Figma "Admin-Login": brand panel + newsroom sign-in form (replaces Payload's default form via CSS).
      beforeLogin: ['/components/LoginScreen#LoginScreen'],
    },
    // The Figma admin is designed light-only; without this Payload follows the OS dark-mode setting.
    theme: 'light',
    dateFormat: 'd MMM yyyy, HH:mm',
    avatar: 'default',
  },
  collections: [Posts, Pages, Categories, Tags, Media, Ads, Subscribers, Comments, Readers, CommentLogins, CommentReactions, StoryReactions, Editions, Users, PostViews, AuditLogs],
  globals: [TrendingFeed, SiteSettings, RolePermissions],
  endpoints,
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URL || '',
      max: Number(process.env.DATABASE_POOL_MAX) || 5,
    },
    // Schema changes go through migrations everywhere (`npm run migrate`), so local and
    // production databases stay identical. Set PAYLOAD_DB_PUSH=true for quick local experiments.
    push: process.env.PAYLOAD_DB_PUSH === 'true',
    prodMigrations: migrations,
  }),
  // Emails (staff invites, password resets) go through Resend once RESEND_API_KEY is set.
  // Without it they are printed to the server log, which is fine for local development.
  email: process.env.RESEND_API_KEY
    ? resendAdapter({
        apiKey: process.env.RESEND_API_KEY,
        defaultFromAddress: process.env.EMAIL_FROM_ADDRESS || 'newsroom@infopype.ng',
        defaultFromName: process.env.EMAIL_FROM_NAME || 'InfoPype Newsroom',
        overrideRecipientAddress: process.env.EMAIL_TEST_RECIPIENT || undefined,
      })
    : undefined,
  sharp,
  plugins: [
    s3Storage({
      enabled: useS3,
      collections: {
        media: process.env.S3_PUBLIC_URL
          ? {
              generateFileURL: ({ filename, prefix }) =>
                `${process.env.S3_PUBLIC_URL!.replace(/\/$/, '')}/${[prefix, filename].filter(Boolean).join('/')}`,
            }
          : true,
      },
      bucket: process.env.S3_BUCKET || '',
      config: {
        endpoint: process.env.S3_ENDPOINT,
        region: process.env.S3_REGION || 'auto',
        forcePathStyle: true,
        credentials: {
          accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
          secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
        },
      },
    }),
  ],
})
