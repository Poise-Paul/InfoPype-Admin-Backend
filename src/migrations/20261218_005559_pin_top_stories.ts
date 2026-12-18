import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "posts" ADD COLUMN "pin_top_stories" boolean DEFAULT false;
  CREATE INDEX "posts_pin_top_stories_idx" ON "posts" USING btree ("pin_top_stories");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "posts_pin_top_stories_idx";
  ALTER TABLE "posts" DROP COLUMN "pin_top_stories";`)
}
