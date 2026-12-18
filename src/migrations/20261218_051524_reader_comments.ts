import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_comments_status" AS ENUM('pending', 'live', 'hidden');
  CREATE TYPE "public"."enum_readers_status" AS ENUM('active', 'banned');
  CREATE TYPE "public"."enum_comment_reactions_kind" AS ENUM('like', 'report');
  ALTER TYPE "public"."enum_users_permission_overrides_permission" ADD VALUE 'commentsModerate' BEFORE 'socialPost';
  CREATE TABLE "comments" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"body" varchar NOT NULL,
  	"status" "enum_comments_status" DEFAULT 'pending' NOT NULL,
  	"held_reason" varchar,
  	"post_id" integer NOT NULL,
  	"reader_id" integer NOT NULL,
  	"parent_id" integer,
  	"likes" numeric DEFAULT 0,
  	"reports" numeric DEFAULT 0,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "readers" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"email" varchar NOT NULL,
  	"status" "enum_readers_status" DEFAULT 'active' NOT NULL,
  	"trusted" boolean DEFAULT false,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "comment_logins" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"email" varchar NOT NULL,
  	"code_hash" varchar NOT NULL,
  	"expires_at" timestamp(3) with time zone NOT NULL,
  	"attempts" numeric DEFAULT 0,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "comment_reactions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"comment_id" integer NOT NULL,
  	"reader_id" integer NOT NULL,
  	"kind" "enum_comment_reactions_kind" NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "posts" ADD COLUMN "comments_open" boolean DEFAULT true;
  ALTER TABLE "posts" ADD COLUMN "comment_count" numeric DEFAULT 0;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "comments_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "readers_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "comment_logins_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "comment_reactions_id" integer;
  ALTER TABLE "site_settings" ADD COLUMN "comment_blocked_words" varchar;
  ALTER TABLE "role_permissions" ADD COLUMN "admin_comments_moderate" boolean DEFAULT true;
  ALTER TABLE "role_permissions" ADD COLUMN "editor_comments_moderate" boolean DEFAULT false;
  ALTER TABLE "role_permissions" ADD COLUMN "analytics_comments_moderate" boolean DEFAULT false;
  ALTER TABLE "comments" ADD CONSTRAINT "comments_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "comments" ADD CONSTRAINT "comments_reader_id_readers_id_fk" FOREIGN KEY ("reader_id") REFERENCES "public"."readers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "comments" ADD CONSTRAINT "comments_parent_id_comments_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."comments"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "comment_reactions" ADD CONSTRAINT "comment_reactions_comment_id_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."comments"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "comment_reactions" ADD CONSTRAINT "comment_reactions_reader_id_readers_id_fk" FOREIGN KEY ("reader_id") REFERENCES "public"."readers"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "comments_status_idx" ON "comments" USING btree ("status");
  CREATE INDEX "comments_post_idx" ON "comments" USING btree ("post_id");
  CREATE INDEX "comments_reader_idx" ON "comments" USING btree ("reader_id");
  CREATE INDEX "comments_parent_idx" ON "comments" USING btree ("parent_id");
  CREATE INDEX "comments_reports_idx" ON "comments" USING btree ("reports");
  CREATE INDEX "comments_updated_at_idx" ON "comments" USING btree ("updated_at");
  CREATE INDEX "comments_created_at_idx" ON "comments" USING btree ("created_at");
  CREATE UNIQUE INDEX "readers_email_idx" ON "readers" USING btree ("email");
  CREATE INDEX "readers_status_idx" ON "readers" USING btree ("status");
  CREATE INDEX "readers_updated_at_idx" ON "readers" USING btree ("updated_at");
  CREATE INDEX "readers_created_at_idx" ON "readers" USING btree ("created_at");
  CREATE INDEX "comment_logins_email_idx" ON "comment_logins" USING btree ("email");
  CREATE INDEX "comment_logins_expires_at_idx" ON "comment_logins" USING btree ("expires_at");
  CREATE INDEX "comment_logins_updated_at_idx" ON "comment_logins" USING btree ("updated_at");
  CREATE INDEX "comment_logins_created_at_idx" ON "comment_logins" USING btree ("created_at");
  CREATE INDEX "comment_reactions_comment_idx" ON "comment_reactions" USING btree ("comment_id");
  CREATE INDEX "comment_reactions_reader_idx" ON "comment_reactions" USING btree ("reader_id");
  CREATE INDEX "comment_reactions_updated_at_idx" ON "comment_reactions" USING btree ("updated_at");
  CREATE INDEX "comment_reactions_created_at_idx" ON "comment_reactions" USING btree ("created_at");
  CREATE UNIQUE INDEX "comment_reader_kind_idx" ON "comment_reactions" USING btree ("comment_id","reader_id","kind");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_comments_fk" FOREIGN KEY ("comments_id") REFERENCES "public"."comments"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_readers_fk" FOREIGN KEY ("readers_id") REFERENCES "public"."readers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_comment_logins_fk" FOREIGN KEY ("comment_logins_id") REFERENCES "public"."comment_logins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_comment_reactions_fk" FOREIGN KEY ("comment_reactions_id") REFERENCES "public"."comment_reactions"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_comments_id_idx" ON "payload_locked_documents_rels" USING btree ("comments_id");
  CREATE INDEX "payload_locked_documents_rels_readers_id_idx" ON "payload_locked_documents_rels" USING btree ("readers_id");
  CREATE INDEX "payload_locked_documents_rels_comment_logins_id_idx" ON "payload_locked_documents_rels" USING btree ("comment_logins_id");
  CREATE INDEX "payload_locked_documents_rels_comment_reactions_id_idx" ON "payload_locked_documents_rels" USING btree ("comment_reactions_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "comments" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "readers" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "comment_logins" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "comment_reactions" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "comments" CASCADE;
  DROP TABLE "readers" CASCADE;
  DROP TABLE "comment_logins" CASCADE;
  DROP TABLE "comment_reactions" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_comments_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_readers_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_comment_logins_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_comment_reactions_fk";
  
  ALTER TABLE "users_permission_overrides" ALTER COLUMN "permission" SET DATA TYPE text;
  DROP TYPE "public"."enum_users_permission_overrides_permission";
  CREATE TYPE "public"."enum_users_permission_overrides_permission" AS ENUM('storiesCreateOwn', 'storiesEditAny', 'storiesPublish', 'storiesDelete', 'feedsPin', 'socialPost', 'adsManage', 'analyticsView', 'analyticsExport', 'usersManageStaff', 'usersManageAdmins', 'settingsManage', 'auditView');
  ALTER TABLE "users_permission_overrides" ALTER COLUMN "permission" SET DATA TYPE "public"."enum_users_permission_overrides_permission" USING "permission"::"public"."enum_users_permission_overrides_permission";
  DROP INDEX "payload_locked_documents_rels_comments_id_idx";
  DROP INDEX "payload_locked_documents_rels_readers_id_idx";
  DROP INDEX "payload_locked_documents_rels_comment_logins_id_idx";
  DROP INDEX "payload_locked_documents_rels_comment_reactions_id_idx";
  ALTER TABLE "posts" DROP COLUMN "comments_open";
  ALTER TABLE "posts" DROP COLUMN "comment_count";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "comments_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "readers_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "comment_logins_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "comment_reactions_id";
  ALTER TABLE "site_settings" DROP COLUMN "comment_blocked_words";
  ALTER TABLE "role_permissions" DROP COLUMN "admin_comments_moderate";
  ALTER TABLE "role_permissions" DROP COLUMN "editor_comments_moderate";
  ALTER TABLE "role_permissions" DROP COLUMN "analytics_comments_moderate";
  DROP TYPE "public"."enum_comments_status";
  DROP TYPE "public"."enum_readers_status";
  DROP TYPE "public"."enum_comment_reactions_kind";`)
}
