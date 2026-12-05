-- Cartões salvos para a próxima compra: só token (selado pelo host), bandeira, 4 últimos dígitos e validade.
-- Aditiva e convergente. Rollback: DROP TABLE IF EXISTS "payment"."saved_cards";
CREATE TABLE IF NOT EXISTS "payment"."saved_cards" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_key" varchar(200) NOT NULL,
  "owner_ref" varchar(200) NOT NULL,
  "provider" varchar(40) NOT NULL,
  "token" text,
  "token_hash" varchar(64) NOT NULL,
  "provider_customer_id" varchar(200),
  "brand" varchar(20) NOT NULL,
  "last4" varchar(4) NOT NULL,
  "expiry_month" integer NOT NULL,
  "expiry_year" integer NOT NULL,
  "is_default" boolean DEFAULT false NOT NULL,
  "last_used_at" timestamp with time zone,
  "removed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "saved_cards_last4_digits" CHECK ("last4" ~ '^[0-9]{0,4}$')
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_saved_cards_owner" ON "payment"."saved_cards" ("tenant_key", "owner_ref");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_saved_cards_token_hash" ON "payment"."saved_cards" ("tenant_key", "provider", "token_hash");
--> statement-breakpoint
-- Um cartão padrão por pessoa, no máximo.
CREATE UNIQUE INDEX IF NOT EXISTS "idx_saved_cards_one_default" ON "payment"."saved_cards" ("tenant_key", "owner_ref") WHERE "is_default" AND "removed_at" IS NULL;
