import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, PayloadRequest } from 'payload'

const titleOf = (doc: Record<string, unknown> | undefined) =>
  String(doc?.title ?? doc?.name ?? doc?.email ?? doc?.filename ?? doc?.id ?? '')

async function write(
  req: PayloadRequest,
  entry: { action: string; collection: string; docId: string; docTitle: string; details?: string },
) {
  if (!req.user) return // system jobs and seed scripts are not logged
  try {
    await req.payload.create({
      collection: 'audit-logs',
      data: { ...entry, user: req.user.id as number },
      overrideAccess: true,
      req,
    })
  } catch (err) {
    req.payload.logger.error({ err }, 'Could not write audit log entry')
  }
}

export const auditAfterChange =
  (collection: string): CollectionAfterChangeHook =>
  async ({ doc, previousDoc, operation, req }) => {
    let action: string = operation === 'create' ? 'created' : 'updated'
    if (collection === 'posts' && previousDoc?.status !== doc.status && doc.status) {
      action = doc.status === 'published' ? 'published' : `set to ${doc.status}`
    }
    await write(req, { action, collection, docId: String(doc.id), docTitle: titleOf(doc) })
    return doc
  }

export const auditAfterDelete =
  (collection: string): CollectionAfterDeleteHook =>
  async ({ doc, req }) => {
    await write(req, { action: 'deleted', collection, docId: String(doc.id), docTitle: titleOf(doc) })
    return doc
  }

export const auditGlobal = (slug: string) => async ({ doc, req }: { doc: unknown; req: PayloadRequest }) => {
  await write(req, { action: 'updated', collection: `global:${slug}`, docId: slug, docTitle: slug })
  return doc
}
