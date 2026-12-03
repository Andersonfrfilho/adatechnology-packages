-- Cobranças avulsas. Convergente como o baseline: tudo condicional.

CREATE TABLE IF NOT EXISTS "payment"."charges" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_key" varchar(200) NOT NULL,
  "reference" varchar(200) NOT NULL,
  "purpose" varchar(60) NOT NULL,
  "kind" varchar(20) NOT NULL,
  "manual_method" varchar(20),
  "amount_cents" integer NOT NULL,
  "currency" varchar(3) NOT NULL,
  "refunded_cents" integer DEFAULT 0 NOT NULL,
  "status" varchar(20) NOT NULL,
  "status_reason" varchar(60),
  "provider" varchar(40) NOT NULL,
  "provider_charge_id" varchar(200),
  "provider_payment_id" varchar(200),
  "payment_method" varchar(20),
  "due_at" timestamp with time zone,
  "idempotency_key" varchar(200) NOT NULL,
  "payer_name" varchar(255),
  "payer_email" varchar(320),
  "pix_copy_paste" text,
  "pix_qr_code_base64" text,
  "pix_ticket_url" text,
  "payment_url" text,
  "boleto_url" text,
  "boleto_identification_field" varchar(100),
  "boleto_bar_code" varchar(100),
  "recorded_by" varchar(200),
  "receipt_object_key" varchar(500),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "payment"."charge_refunds" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "charge_id" uuid NOT NULL,
  "tenant_key" varchar(200) NOT NULL,
  "amount_cents" integer NOT NULL,
  "reason" varchar(500) NOT NULL,
  "status" varchar(20) NOT NULL,
  "proposed_by" varchar(200) NOT NULL,
  "approved_by" varchar(200),
  "provider_refund_id" varchar(200),
  "last_error" varchar(500),
  "idempotency_key" varchar(200) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "payment"."payment_webhook_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_key" varchar(200) NOT NULL,
  "provider" varchar(40) NOT NULL,
  "event_id" varchar(200) NOT NULL,
  "payload_hash" varchar(64) NOT NULL,
  "type" varchar(40) NOT NULL,
  "provider_event_type" varchar(120) NOT NULL,
  "occurred_at" timestamp with time zone NOT NULL,
  "provider_object_id" varchar(200),
  "transaction_id" varchar(200),
  "reference" varchar(200),
  "payment_method" varchar(20),
  "amount_cents" integer,
  "currency" varchar(3),
  "status" varchar(20) NOT NULL,
  "charge_id" uuid,
  "attempts" integer DEFAULT 0 NOT NULL,
  "last_error" varchar(500),
  "received_at" timestamp with time zone DEFAULT now() NOT NULL,
  "processed_at" timestamp with time zone,
  "hooked_at" timestamp with time zone
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payment"."charge_refunds" ADD CONSTRAINT "charge_refunds_charge_id_fk"
    FOREIGN KEY ("charge_id") REFERENCES "payment"."charges"("id") ON DELETE restrict;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payment"."payment_webhook_events" ADD CONSTRAINT "payment_webhook_events_charge_id_fk"
    FOREIGN KEY ("charge_id") REFERENCES "payment"."charges"("id") ON DELETE set null;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payment"."charges" ADD CONSTRAINT "charges_amount_positive" CHECK ("amount_cents" > 0);
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payment"."charges" ADD CONSTRAINT "charges_refunded_range" CHECK ("refunded_cents" >= 0 AND "refunded_cents" <= "amount_cents");
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payment"."charges" ADD CONSTRAINT "charges_status_known" CHECK ("status" IN ('pending', 'authorized', 'approved', 'failed', 'refunded', 'chargeback'));
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payment"."charge_refunds" ADD CONSTRAINT "charge_refunds_amount_positive" CHECK ("amount_cents" > 0);
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payment"."charge_refunds" ADD CONSTRAINT "charge_refunds_status_known" CHECK ("status" IN ('proposed', 'approved', 'sent', 'failed', 'outcome_unknown'));
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payment"."payment_webhook_events" ADD CONSTRAINT "payment_webhook_events_status_known" CHECK ("status" IN ('received', 'applied', 'ignored', 'unmatched', 'failed'));
EXCEPTION WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_charges_idempotency_key" ON "payment"."charges" ("tenant_key", "idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_charges_reference" ON "payment"."charges" ("tenant_key", "reference");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_charges_provider_charge" ON "payment"."charges" ("provider", "provider_charge_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_charges_provider_payment" ON "payment"."charges" ("provider", "provider_payment_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_charges_status" ON "payment"."charges" ("tenant_key", "status");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_charge_refunds_idempotency_key" ON "payment"."charge_refunds" ("tenant_key", "idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_charge_refunds_charge" ON "payment"."charge_refunds" ("charge_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_payment_webhook_events_provider_event" ON "payment"."payment_webhook_events" ("provider", "event_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payment_webhook_events_status" ON "payment"."payment_webhook_events" ("status", "received_at");
