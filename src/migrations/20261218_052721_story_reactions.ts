import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_story_reactions_reaction" AS ENUM('fire', 'laugh', 'wow', 'angry', 'pray');
  CREATE TABLE "story_reactions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"post_id" integer NOT NULL,
  	"device" varchar NOT NULL,
  	"reaction" "enum_story_reactions_reaction" NOT NULL,
  	"ip_hash" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "story_reactions_id" integer;
  ALTER TABLE "story_reactions" ADD CONSTRAINT "story_reactions_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "story_reactions_post_idx" ON "story_reactions" USING btree ("post_id");
  CREATE INDEX "story_reactions_ip_hash_idx" ON "story_reactions" USING btree ("ip_hash");
  CREATE INDEX "story_reactions_updated_at_idx" ON "story_reactions" USING btree ("updated_at");
  CREATE INDEX "story_reactions_created_at_idx" ON "story_reactions" USING btree ("created_at");
  CREATE UNIQUE INDEX "post_device_idx" ON "story_reactions" USING btree ("post_id","device");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_story_reactions_fk" FOREIGN KEY ("story_reactions_id") REFERENCES "public"."story_reactions"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_story_reactions_id_idx" ON "payload_locked_documents_rels" USING btree ("story_reactions_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "story_reactions" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "story_reactions" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_story_reactions_fk";
  
  DROP INDEX "payload_locked_documents_rels_story_reactions_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "story_reactions_id";
  DROP TYPE "public"."enum_story_reactions_reaction";`)
}
