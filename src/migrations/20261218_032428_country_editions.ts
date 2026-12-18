import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_editions_language" AS ENUM('en', 'fr', 'sw', 'am');
  CREATE TABLE "editions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"flag" varchar,
  	"name" varchar NOT NULL,
  	"code" varchar NOT NULL,
  	"domain" varchar,
  	"active" boolean DEFAULT false,
  	"language" "enum_editions_language" DEFAULT 'en' NOT NULL,
  	"time_zone" varchar DEFAULT 'Africa/Lagos' NOT NULL,
  	"order" numeric DEFAULT 0,
  	"tagline" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "posts" ADD COLUMN "home_edition_id" integer;
  ALTER TABLE "posts_rels" ADD COLUMN "editions_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "editions_id" integer;
  CREATE UNIQUE INDEX "editions_code_idx" ON "editions" USING btree ("code");
  CREATE INDEX "editions_updated_at_idx" ON "editions" USING btree ("updated_at");
  CREATE INDEX "editions_created_at_idx" ON "editions" USING btree ("created_at");
  ALTER TABLE "posts" ADD CONSTRAINT "posts_home_edition_id_editions_id_fk" FOREIGN KEY ("home_edition_id") REFERENCES "public"."editions"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "posts_rels" ADD CONSTRAINT "posts_rels_editions_fk" FOREIGN KEY ("editions_id") REFERENCES "public"."editions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_editions_fk" FOREIGN KEY ("editions_id") REFERENCES "public"."editions"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "posts_home_edition_idx" ON "posts" USING btree ("home_edition_id");
  CREATE INDEX "posts_rels_editions_id_idx" ON "posts_rels" USING btree ("editions_id");
  CREATE INDEX "payload_locked_documents_rels_editions_id_idx" ON "payload_locked_documents_rels" USING btree ("editions_id");`)

  // The target countries. Nigeria is live; the rest stay switched off (and without a domain)
  // until their domains are bought — then they are switched on in Admin › Countries.
  await db.execute(sql`
   INSERT INTO "editions" ("flag", "name", "code", "domain", "active", "language", "time_zone", "order") VALUES
    ('🇳🇬', 'Nigeria', 'ng', 'infopype.ng', true, 'en', 'Africa/Lagos', 1),
    ('🇰🇪', 'Kenya', 'ke', NULL, false, 'en', 'Africa/Nairobi', 2),
    ('🇿🇦', 'South Africa', 'za', NULL, false, 'en', 'Africa/Johannesburg', 3),
    ('🇬🇭', 'Ghana', 'gh', NULL, false, 'en', 'Africa/Accra', 4),
    ('🇹🇿', 'Tanzania', 'tz', NULL, false, 'en', 'Africa/Dar_es_Salaam', 5),
    ('🇺🇬', 'Uganda', 'ug', NULL, false, 'en', 'Africa/Kampala', 6),
    ('🇪🇹', 'Ethiopia', 'et', NULL, false, 'en', 'Africa/Addis_Ababa', 7),
    ('🇨🇩', 'DR Congo', 'cd', NULL, false, 'fr', 'Africa/Kinshasa', 8)
   ON CONFLICT ("code") DO NOTHING;`)

  // Every existing story belongs to Nigeria.
  await db.execute(sql`
   UPDATE "posts" SET "home_edition_id" = (SELECT "id" FROM "editions" WHERE "code" = 'ng')
   WHERE "home_edition_id" IS NULL;
   INSERT INTO "posts_rels" ("order", "parent_id", "path", "editions_id")
   SELECT 1, p."id", 'editions', p."home_edition_id"
   FROM "posts" p
   WHERE p."home_edition_id" IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM "posts_rels" r
       WHERE r."parent_id" = p."id" AND r."path" = 'editions' AND r."editions_id" = p."home_edition_id"
     );`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "editions" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "editions" CASCADE;
  ALTER TABLE "posts" DROP CONSTRAINT "posts_home_edition_id_editions_id_fk";
  
  ALTER TABLE "posts_rels" DROP CONSTRAINT "posts_rels_editions_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_editions_fk";
  
  DROP INDEX "posts_home_edition_idx";
  DROP INDEX "posts_rels_editions_id_idx";
  DROP INDEX "payload_locked_documents_rels_editions_id_idx";
  ALTER TABLE "posts" DROP COLUMN "home_edition_id";
  ALTER TABLE "posts_rels" DROP COLUMN "editions_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "editions_id";
  DROP TYPE "public"."enum_editions_language";`)
}
