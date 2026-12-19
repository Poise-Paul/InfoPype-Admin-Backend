import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "ads" ALTER COLUMN "placement" SET DATA TYPE text;
  DROP TYPE "public"."enum_ads_placement";
  CREATE TYPE "public"."enum_ads_placement" AS ENUM('home-leaderboard', 'mobile-banner', 'home-under-lead', 'mobile-in-feed', 'home-mid', 'sidebar-mpu', 'sidebar-half-page', 'article-inline', 'article-bottom', 'text-link', 'section-in-feed');
  ALTER TABLE "ads" ALTER COLUMN "placement" SET DATA TYPE "public"."enum_ads_placement" USING "placement"::"public"."enum_ads_placement";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "ads" ALTER COLUMN "placement" SET DATA TYPE text;
  DROP TYPE "public"."enum_ads_placement";
  CREATE TYPE "public"."enum_ads_placement" AS ENUM('home-leaderboard', 'home-mid', 'home-under-lead', 'sidebar-mpu', 'sidebar-half-page', 'article-inline', 'article-bottom', 'mobile-banner', 'text-link');
  ALTER TABLE "ads" ALTER COLUMN "placement" SET DATA TYPE "public"."enum_ads_placement" USING "placement"::"public"."enum_ads_placement";`)
}
