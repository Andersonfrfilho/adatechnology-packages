CREATE SCHEMA "exchange_rates";
--> statement-breakpoint
CREATE TABLE "exchange_rates"."rates" (
	"base" varchar(3) NOT NULL,
	"currency" varchar(3) NOT NULL,
	"rate" double precision NOT NULL,
	"quoted_on" varchar(10) NOT NULL,
	"source" varchar(64) NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rates_base_currency_pk" PRIMARY KEY("base","currency")
);
