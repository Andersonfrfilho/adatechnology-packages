CREATE TABLE "stock"."ingredient_suppliers" (
	"company_id" uuid NOT NULL,
	"ingredient_id" uuid NOT NULL,
	"supplier_id" uuid NOT NULL,
	"supplier_sku" varchar(100),
	"pack_size" numeric(14, 4),
	"pack_unit" varchar(8),
	"last_price" numeric(14, 4),
	"priority" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ingredient_suppliers_company_id_ingredient_id_supplier_id_pk" PRIMARY KEY("company_id","ingredient_id","supplier_id"),
	CONSTRAINT "ingredient_suppliers_pack_positive" CHECK ("pack_size" is null or "pack_size" > 0),
	CONSTRAINT "ingredient_suppliers_price_not_negative" CHECK ("last_price" is null or "last_price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "stock"."suppliers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"name" varchar(160) NOT NULL,
	"document" varchar(20),
	"contact_name" varchar(120),
	"email" varchar(254),
	"phone" varchar(30),
	"notes" text DEFAULT '' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "stock"."batches" ADD COLUMN "supplier_id" uuid;--> statement-breakpoint
ALTER TABLE "stock"."batches" ADD COLUMN "written_off_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "stock"."movements" ADD COLUMN "category" varchar(30);--> statement-breakpoint
ALTER TABLE "stock"."ingredient_suppliers" ADD CONSTRAINT "ingredient_suppliers_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "stock"."suppliers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_ingredient_suppliers_supplier" ON "stock"."ingredient_suppliers" USING btree ("company_id","supplier_id");--> statement-breakpoint
CREATE INDEX "idx_suppliers_company_name" ON "stock"."suppliers" USING btree ("company_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_suppliers_company_document" ON "stock"."suppliers" USING btree ("company_id","document") WHERE "document" is not null;--> statement-breakpoint
ALTER TABLE "stock"."batches" ADD CONSTRAINT "batches_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "stock"."suppliers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_batches_supplier_received" ON "stock"."batches" USING btree ("company_id","ingredient_id","supplier_id","received_at") WHERE "supplier_id" is not null;--> statement-breakpoint
CREATE INDEX "idx_movements_losses" ON "stock"."movements" USING btree ("company_id","created_at") WHERE "kind" = 'loss' or "category" is not null;