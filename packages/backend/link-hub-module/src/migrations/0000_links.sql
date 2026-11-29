CREATE SCHEMA "link_hub";
--> statement-breakpoint
CREATE TABLE "link_hub"."link_click_days" (
	"link_id" uuid NOT NULL,
	"day" date NOT NULL,
	"clicks" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "link_click_days_link_id_day_pk" PRIMARY KEY("link_id","day")
);
--> statement-breakpoint
CREATE TABLE "link_hub"."links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"title" varchar(80) NOT NULL,
	"subtitle" varchar(120),
	"url" varchar(2048) NOT NULL,
	"icon" varchar(32) DEFAULT 'link' NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"is_highlighted" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"translations" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"click_count" integer DEFAULT 0 NOT NULL,
	"last_clicked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "link_hub"."link_click_days" ADD CONSTRAINT "link_click_days_link_id_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "link_hub"."links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_links_company_order" ON "link_hub"."links" USING btree ("company_id","sort_order");