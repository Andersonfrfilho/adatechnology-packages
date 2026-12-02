CREATE TABLE "content"."community_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"account_id" varchar(64) NOT NULL,
	"storage_key" varchar(512) NOT NULL,
	"url" varchar(2048) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content"."content_settings" (
	"company_id" uuid PRIMARY KEY NOT NULL,
	"community_moderation" varchar(8) DEFAULT 'before' NOT NULL,
	"community_daily_limit" integer DEFAULT 3 NOT NULL,
	"max_images_per_post" integer DEFAULT 12 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content"."post_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"reason" varchar(300) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" varchar(64)
);
--> statement-breakpoint
ALTER TABLE "content"."posts" ALTER COLUMN "status" SET DATA TYPE varchar(16);--> statement-breakpoint
ALTER TABLE "content"."posts" ALTER COLUMN "status" SET DEFAULT 'draft';--> statement-breakpoint
ALTER TABLE "content"."posts" ADD COLUMN "origin" varchar(12) DEFAULT 'staff' NOT NULL;--> statement-breakpoint
ALTER TABLE "content"."posts" ADD COLUMN "author_account_id" varchar(64);--> statement-breakpoint
ALTER TABLE "content"."posts" ADD COLUMN "author_display_name" varchar(80);--> statement-breakpoint
ALTER TABLE "content"."posts" ADD COLUMN "author_reference_month" varchar(7);--> statement-breakpoint
ALTER TABLE "content"."posts" ADD COLUMN "review_note" varchar(500);--> statement-breakpoint
ALTER TABLE "content"."posts" ADD COLUMN "terms_accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "content"."posts" ADD COLUMN "submitted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "content"."posts" ADD COLUMN "pending_revision" jsonb;--> statement-breakpoint
ALTER TABLE "content"."post_reports" ADD CONSTRAINT "post_reports_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "content"."posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_community_images_company_url" ON "content"."community_images" USING btree ("company_id","url");--> statement-breakpoint
CREATE INDEX "idx_community_images_account" ON "content"."community_images" USING btree ("company_id","account_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_post_reports_open" ON "content"."post_reports" USING btree ("company_id","created_at") WHERE "resolved_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_posts_company_origin_status_published" ON "content"."posts" USING btree ("company_id","origin","status","published_at");--> statement-breakpoint
CREATE INDEX "idx_posts_community_author_created" ON "content"."posts" USING btree ("company_id","author_account_id","created_at") WHERE "origin" = 'community';--> statement-breakpoint
CREATE INDEX "idx_posts_moderation_queue" ON "content"."posts" USING btree ("company_id","submitted_at") WHERE "status" = 'pending_review' OR "pending_revision" IS NOT NULL;