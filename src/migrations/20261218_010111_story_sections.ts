import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "posts_rels" ADD COLUMN "categories_id" integer;
  ALTER TABLE "posts_rels" ADD CONSTRAINT "posts_rels_categories_fk" FOREIGN KEY ("categories_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "posts_rels_categories_id_idx" ON "posts_rels" USING btree ("categories_id");`)

  // Backfill: every existing story appears in its current (primary) section.
  await db.execute(sql`
   INSERT INTO "posts_rels" ("order", "parent_id", "path", "categories_id")
   SELECT 1, p."id", 'sections', p."category_id"
   FROM "posts" p
   WHERE p."category_id" IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM "posts_rels" r
       WHERE r."parent_id" = p."id" AND r."path" = 'sections' AND r."categories_id" = p."category_id"
     );`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DELETE FROM "posts_rels" WHERE "path" = 'sections';
  ALTER TABLE "posts_rels" DROP CONSTRAINT "posts_rels_categories_fk";
  
  DROP INDEX "posts_rels_categories_id_idx";
  ALTER TABLE "posts_rels" DROP COLUMN "categories_id";`)
}
