/**
 * Seed: the 10 categories, default role permissions, site settings and the first Super-Admin.
 * Safe to run more than once. Usage: `npm run seed`
 */
import 'dotenv/config'
import { getPayload } from 'payload'

import config from '../payload.config'
import { DEFAULT_ROLE_PERMISSIONS } from '../access/permissions'
import { CATEGORIES } from './categories'

const payload = await getPayload({ config })

for (const cat of CATEGORIES) {
  const existing = await payload.find({ collection: 'categories', where: { slug: { equals: cat.slug } }, limit: 1 })
  if (existing.docs.length) {
    await payload.update({ collection: 'categories', id: existing.docs[0].id, data: { ...cat } })
  } else {
    await payload.create({ collection: 'categories', data: { ...cat } })
  }
}
payload.logger.info(`Categories: ${CATEGORIES.length} ready`)

const perms = (await payload.findGlobal({ slug: 'role-permissions' })) as unknown as Record<string, unknown>
if (!perms?.updatedAt) {
  await payload.updateGlobal({ slug: 'role-permissions', data: DEFAULT_ROLE_PERMISSIONS as never })
  payload.logger.info('Role permissions: defaults saved')
}
const settings = (await payload.findGlobal({ slug: 'site-settings' })) as unknown as Record<string, unknown>
if (!settings?.updatedAt) {
  await payload.updateGlobal({
    slug: 'site-settings',
    data: { siteName: 'InfoPype', breakingSize: 20, trendingSize: 25, trendingWindowDays: 7 },
  })
}

const email = process.env.SEED_ADMIN_EMAIL
const password = process.env.SEED_ADMIN_PASSWORD
if (email && password) {
  const found = await payload.find({ collection: 'users', where: { email: { equals: email } }, limit: 1 })
  if (!found.docs.length) {
    await payload.create({
      collection: 'users',
      data: { email, password, name: process.env.SEED_ADMIN_NAME || 'Super-Admin', role: 'super-admin', status: 'active' },
    })
    payload.logger.info(`Super-Admin created: ${email} — change the password after first login`)
  } else {
    payload.logger.info(`Super-Admin ${email} already exists`)
  }
}

process.exit(0)
