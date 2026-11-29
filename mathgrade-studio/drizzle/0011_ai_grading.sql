CREATE TABLE `product_ai_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`student_id` text NOT NULL,
	`actor_id` text NOT NULL,
	`payer_id` text NOT NULL,
	`funding` text NOT NULL,
	`day` text NOT NULL,
	`started_at` text NOT NULL,
	`lease_until` text NOT NULL,
	`finished_at` text,
	`outcome` text,
	`provider` text NOT NULL,
	`deployment` text NOT NULL,
	`reserved_cost_microusd` integer NOT NULL,
	`estimated_cost_microusd` integer,
	`input_tokens` integer,
	`cached_input_tokens` integer,
	`output_tokens` integer,
	CONSTRAINT "product_ai_attempt_funding" CHECK("product_ai_attempts"."funding" IN ('trial', 'owner', 'entitlement'))
);
--> statement-breakpoint
CREATE INDEX `product_ai_attempt_day` ON `product_ai_attempts` (`day`);--> statement-breakpoint
CREATE INDEX `product_ai_attempt_pending_submission` ON `product_ai_attempts` (`submission_id`,`lease_until`) WHERE "product_ai_attempts"."outcome" IS NULL;--> statement-breakpoint
CREATE INDEX `product_ai_attempt_pending_payer` ON `product_ai_attempts` (`payer_id`,`lease_until`) WHERE "product_ai_attempts"."outcome" IS NULL;--> statement-breakpoint
CREATE TABLE `product_ai_policy` (
	`id` integer PRIMARY KEY NOT NULL,
	`paused` integer NOT NULL,
	`user_daily_limit` integer NOT NULL,
	`global_daily_limit` integer NOT NULL,
	`daily_budget_microusd` integer NOT NULL,
	`total_budget_microusd` integer NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`updated_by` text,
	`updated_at` text,
	CONSTRAINT "product_ai_policy_singleton" CHECK("product_ai_policy"."id" = 1),
	CONSTRAINT "product_ai_policy_paused" CHECK("product_ai_policy"."paused" IN (0, 1)),
	CONSTRAINT "product_ai_policy_user_limit" CHECK("product_ai_policy"."user_daily_limit" BETWEEN 1 AND 100),
	CONSTRAINT "product_ai_policy_global_limit" CHECK("product_ai_policy"."global_daily_limit" BETWEEN 1 AND 10000),
	CONSTRAINT "product_ai_policy_daily_budget" CHECK("product_ai_policy"."daily_budget_microusd" BETWEEN 1 AND 100000000),
	CONSTRAINT "product_ai_policy_total_budget" CHECK("product_ai_policy"."total_budget_microusd" BETWEEN 1 AND 100000000)
);
--> statement-breakpoint
INSERT INTO product_ai_policy (id, paused, user_daily_limit, global_daily_limit, daily_budget_microusd, total_budget_microusd) VALUES (1, 1, 3, 25, 2000000, 90000000);
