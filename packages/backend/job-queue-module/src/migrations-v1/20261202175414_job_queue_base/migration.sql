CREATE SCHEMA IF NOT EXISTS "job_queue";
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "job_queue"."jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" varchar(128) NOT NULL,
	"status" varchar(16) DEFAULT 'pending' NOT NULL,
	"run_at" timestamp with time zone NOT NULL,
	"next_run_at" timestamp with time zone NOT NULL,
	"lease_until" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"claim_count" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 5 NOT NULL,
	"reference_type" varchar(64) NOT NULL,
	"reference_id" varchar(128) NOT NULL,
	"owner_ref" varchar(128),
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"idempotency_key" varchar(255) NOT NULL,
	"last_error" varchar(512),
	"retried_by" varchar(128),
	"retried_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "jobs_status_check" CHECK ("job_queue"."jobs"."status" IN ('pending', 'running', 'done', 'failed', 'cancelled')),
	CONSTRAINT "jobs_running_lease_check" CHECK ("job_queue"."jobs"."status" <> 'running' OR "job_queue"."jobs"."lease_until" IS NOT NULL),
	CONSTRAINT "jobs_attempts_check" CHECK ("job_queue"."jobs"."attempts" >= 0),
	CONSTRAINT "jobs_max_attempts_check" CHECK ("job_queue"."jobs"."max_attempts" >= 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_jobs_idempotency_key" ON "job_queue"."jobs" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_jobs_poll" ON "job_queue"."jobs" USING btree ("status","next_run_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_jobs_lease" ON "job_queue"."jobs" USING btree ("status","lease_until");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_jobs_reference" ON "job_queue"."jobs" USING btree ("reference_type","reference_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_jobs_finished" ON "job_queue"."jobs" USING btree ("status","finished_at");