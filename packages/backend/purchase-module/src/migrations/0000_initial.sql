CREATE SCHEMA "purchase";
--> statement-breakpoint
CREATE TABLE "purchase"."order_counters" (
	"company_id" uuid PRIMARY KEY NOT NULL,
	"last_number" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase"."order_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"supplier_item_id" uuid,
	"item_ref" varchar(128),
	"item_name" varchar(160) NOT NULL,
	"supplier_sku" varchar(100),
	"purchase_unit" varchar(12) NOT NULL,
	"units_per_purchase" numeric(14, 4) DEFAULT '1' NOT NULL,
	"stock_unit" varchar(8),
	"quantity" numeric(14, 4) NOT NULL,
	"unit_price" numeric(14, 4) DEFAULT '0' NOT NULL,
	"line_total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"received_quantity" numeric(14, 4) DEFAULT '0' NOT NULL,
	"canceled_quantity" numeric(14, 4) DEFAULT '0' NOT NULL,
	"notes" varchar(500),
	CONSTRAINT "purchase_order_lines_quantity_positive" CHECK ("quantity" > 0),
	CONSTRAINT "purchase_order_lines_units_positive" CHECK ("units_per_purchase" > 0)
);
--> statement-breakpoint
CREATE TABLE "purchase"."orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"supplier_id" uuid NOT NULL,
	"status" varchar(20) DEFAULT 'draft' NOT NULL,
	"expected_at" date,
	"notes" text DEFAULT '' NOT NULL,
	"subtotal" numeric(14, 2) DEFAULT '0' NOT NULL,
	"freight" numeric(14, 2) DEFAULT '0' NOT NULL,
	"discount" numeric(14, 2) DEFAULT '0' NOT NULL,
	"total" numeric(14, 2) DEFAULT '0' NOT NULL,
	"payment_term_days" integer[] DEFAULT '{0}'::integer[] NOT NULL,
	"requires_approval" boolean DEFAULT false NOT NULL,
	"created_by" varchar(128),
	"submitted_by" varchar(128),
	"submitted_at" timestamp with time zone,
	"approved_by" varchar(128),
	"approved_at" timestamp with time zone,
	"rejection_reason" varchar(500),
	"sent_at" timestamp with time zone,
	"sent_via" varchar(12),
	"canceled_at" timestamp with time zone,
	"cancel_reason" varchar(500),
	"closed_at" timestamp with time zone,
	"last_late_alert_at" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase"."receipt_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"receipt_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"order_line_id" uuid,
	"supplier_item_id" uuid,
	"item_ref" varchar(128),
	"item_name" varchar(160) NOT NULL,
	"supplier_sku" varchar(100),
	"purchase_unit" varchar(12) NOT NULL,
	"units_per_purchase" numeric(14, 4) DEFAULT '1' NOT NULL,
	"stock_unit" varchar(8),
	"quantity" numeric(14, 4) NOT NULL,
	"unit_price" numeric(14, 4) NOT NULL,
	"line_total" numeric(14, 2) NOT NULL,
	"allocated" numeric(14, 2) DEFAULT '0' NOT NULL,
	"landed_unit_cost" numeric(14, 4),
	"batch_code" varchar(100),
	"expires_at" date,
	"divergence" varchar(10) DEFAULT 'none' NOT NULL,
	"divergence_reason" varchar(500),
	"stock_status" varchar(10) DEFAULT 'skipped' NOT NULL,
	CONSTRAINT "purchase_receipt_lines_quantity_positive" CHECK ("quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "purchase"."receipt_payments" (
	"company_id" uuid NOT NULL,
	"receipt_id" uuid NOT NULL,
	"installment_number" integer NOT NULL,
	"paid_amount" numeric(14, 2) NOT NULL,
	"paid_at" date NOT NULL,
	CONSTRAINT "receipt_payments_receipt_id_installment_number_pk" PRIMARY KEY("receipt_id","installment_number")
);
--> statement-breakpoint
CREATE TABLE "purchase"."receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"order_id" uuid,
	"supplier_id" uuid NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"invoice_number" varchar(30),
	"invoice_key" varchar(44),
	"invoice_issued_at" timestamp with time zone,
	"subtotal" numeric(14, 2) NOT NULL,
	"freight" numeric(14, 2) DEFAULT '0' NOT NULL,
	"discount" numeric(14, 2) DEFAULT '0' NOT NULL,
	"total" numeric(14, 2) NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"actor_id" varchar(128),
	"idempotency_key" varchar(128),
	"installments" text DEFAULT '[]' NOT NULL,
	"stock_status" varchar(10) DEFAULT 'skipped' NOT NULL,
	"payable_status" varchar(10) DEFAULT 'skipped' NOT NULL,
	"payable_ref" varchar(200),
	"payment_status" varchar(10) DEFAULT 'none' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase"."supplier_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"supplier_id" uuid NOT NULL,
	"item_ref" varchar(128),
	"item_name" varchar(160) NOT NULL,
	"supplier_sku" varchar(100),
	"purchase_unit" varchar(12) NOT NULL,
	"units_per_purchase" numeric(14, 4) DEFAULT '1' NOT NULL,
	"stock_unit" varchar(8),
	"last_price" numeric(14, 4),
	"last_price_at" timestamp with time zone,
	"priority" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_supplier_items_units_positive" CHECK ("units_per_purchase" > 0),
	CONSTRAINT "purchase_supplier_items_price_not_negative" CHECK ("last_price" is null or "last_price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "purchase"."suppliers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"name" varchar(160) NOT NULL,
	"document" varchar(20),
	"contact_name" varchar(120),
	"email" varchar(254),
	"phone" varchar(30),
	"whatsapp" varchar(30),
	"payment_term_days" integer[] DEFAULT '{0}'::integer[] NOT NULL,
	"lead_time_days" integer,
	"minimum_order_amount" numeric(14, 2),
	"delivery_weekdays" integer[] DEFAULT '{}'::integer[] NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "purchase"."order_lines" ADD CONSTRAINT "order_lines_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "purchase"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase"."order_lines" ADD CONSTRAINT "order_lines_supplier_item_id_supplier_items_id_fk" FOREIGN KEY ("supplier_item_id") REFERENCES "purchase"."supplier_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase"."orders" ADD CONSTRAINT "orders_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "purchase"."suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase"."receipt_lines" ADD CONSTRAINT "receipt_lines_receipt_id_receipts_id_fk" FOREIGN KEY ("receipt_id") REFERENCES "purchase"."receipts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase"."receipt_lines" ADD CONSTRAINT "receipt_lines_order_line_id_order_lines_id_fk" FOREIGN KEY ("order_line_id") REFERENCES "purchase"."order_lines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase"."receipt_lines" ADD CONSTRAINT "receipt_lines_supplier_item_id_supplier_items_id_fk" FOREIGN KEY ("supplier_item_id") REFERENCES "purchase"."supplier_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase"."receipt_payments" ADD CONSTRAINT "receipt_payments_receipt_id_receipts_id_fk" FOREIGN KEY ("receipt_id") REFERENCES "purchase"."receipts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase"."receipts" ADD CONSTRAINT "receipts_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "purchase"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase"."receipts" ADD CONSTRAINT "receipts_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "purchase"."suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase"."supplier_items" ADD CONSTRAINT "supplier_items_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "purchase"."suppliers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_purchase_order_lines_order" ON "purchase"."order_lines" USING btree ("order_id","position");--> statement-breakpoint
CREATE INDEX "idx_purchase_order_lines_item" ON "purchase"."order_lines" USING btree ("company_id","item_ref");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_purchase_orders_company_number" ON "purchase"."orders" USING btree ("company_id","number");--> statement-breakpoint
CREATE INDEX "idx_purchase_orders_company_status" ON "purchase"."orders" USING btree ("company_id","status","created_at");--> statement-breakpoint
CREATE INDEX "idx_purchase_orders_supplier" ON "purchase"."orders" USING btree ("company_id","supplier_id");--> statement-breakpoint
CREATE INDEX "idx_purchase_orders_open_expected" ON "purchase"."orders" USING btree ("expected_at") WHERE "status" in ('approved', 'sent', 'partially_received');--> statement-breakpoint
CREATE INDEX "idx_purchase_receipt_lines_receipt" ON "purchase"."receipt_lines" USING btree ("receipt_id","position");--> statement-breakpoint
CREATE INDEX "idx_purchase_receipt_lines_item" ON "purchase"."receipt_lines" USING btree ("company_id","item_ref");--> statement-breakpoint
CREATE INDEX "idx_purchase_receipt_lines_supplier_item" ON "purchase"."receipt_lines" USING btree ("supplier_item_id");--> statement-breakpoint
CREATE INDEX "idx_purchase_receipts_company_received" ON "purchase"."receipts" USING btree ("company_id","received_at");--> statement-breakpoint
CREATE INDEX "idx_purchase_receipts_order" ON "purchase"."receipts" USING btree ("order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_purchase_receipts_invoice_key" ON "purchase"."receipts" USING btree ("company_id","invoice_key") WHERE "invoice_key" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_purchase_receipts_idempotency" ON "purchase"."receipts" USING btree ("company_id","idempotency_key") WHERE "idempotency_key" is not null;--> statement-breakpoint
CREATE INDEX "idx_purchase_receipts_failed" ON "purchase"."receipts" USING btree ("company_id") WHERE "stock_status" = 'failed' or "payable_status" = 'failed';--> statement-breakpoint
CREATE INDEX "idx_purchase_supplier_items_item" ON "purchase"."supplier_items" USING btree ("company_id","item_ref");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_purchase_supplier_items_sku" ON "purchase"."supplier_items" USING btree ("company_id","supplier_id","supplier_sku") WHERE "supplier_sku" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_purchase_supplier_items_ref" ON "purchase"."supplier_items" USING btree ("company_id","supplier_id","item_ref") WHERE "item_ref" is not null;--> statement-breakpoint
CREATE INDEX "idx_purchase_suppliers_company_name" ON "purchase"."suppliers" USING btree ("company_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_purchase_suppliers_company_document" ON "purchase"."suppliers" USING btree ("company_id","document") WHERE "document" is not null;