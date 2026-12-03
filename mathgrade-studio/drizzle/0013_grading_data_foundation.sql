CREATE TABLE `product_contribution_events` (
	`id` text PRIMARY KEY NOT NULL,
	`contribution_id` text NOT NULL,
	`actor_id` text NOT NULL,
	`action` text NOT NULL,
	`policy_version` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`contribution_id`) REFERENCES `product_contributions`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "product_contribution_event_action" CHECK("product_contribution_events"."action" IN ('granted', 'withdrawn'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `product_contribution_consent_action` ON `product_contribution_events` (`contribution_id`,`action`);--> statement-breakpoint
CREATE TABLE `product_learning_candidates` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`ai_version_id` text NOT NULL,
	`teacher_version_id` text NOT NULL,
	`consent_id` text NOT NULL,
	`purpose` text NOT NULL,
	`group_hash` text NOT NULL,
	`rights_evidence` text NOT NULL,
	`data` text NOT NULL,
	`approved_by` text NOT NULL,
	`approved_at` text NOT NULL,
	FOREIGN KEY (`submission_id`) REFERENCES `product_submissions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`ai_version_id`) REFERENCES `product_versions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`teacher_version_id`) REFERENCES `product_versions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`consent_id`) REFERENCES `product_learning_consents`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "product_learning_candidate_purpose" CHECK("product_learning_candidates"."purpose" IN ('training', 'evaluation'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `product_learning_candidate_version` ON `product_learning_candidates` (`teacher_version_id`,`purpose`);--> statement-breakpoint
CREATE INDEX `product_learning_candidate_submission` ON `product_learning_candidates` (`submission_id`,`purpose`);--> statement-breakpoint
CREATE TABLE `product_learning_consents` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`student_id` text NOT NULL,
	`purpose` text NOT NULL,
	`sequence` integer NOT NULL,
	`allowed` integer NOT NULL,
	`policy_version` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`submission_id`) REFERENCES `product_submissions`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "product_learning_consent_purpose" CHECK("product_learning_consents"."purpose" IN ('training', 'evaluation')),
	CONSTRAINT "product_learning_consent_allowed" CHECK("product_learning_consents"."allowed" IN (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `product_learning_consent_sequence` ON `product_learning_consents` (`submission_id`,`purpose`,`sequence`);--> statement-breakpoint
CREATE TABLE `product_problem_bank` (
	`id` text PRIMARY KEY NOT NULL,
	`series_id` text NOT NULL,
	`revision` integer NOT NULL,
	`canonical_hash` text NOT NULL,
	`status` text NOT NULL,
	`data` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`rights_until` text,
	`retired_at` text,
	CONSTRAINT "product_problem_bank_status" CHECK("product_problem_bank"."status" IN ('verified', 'retired'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `product_problem_bank_version` ON `product_problem_bank` (`series_id`,`revision`);--> statement-breakpoint
CREATE INDEX `product_problem_bank_match` ON `product_problem_bank` (`canonical_hash`,`status`);--> statement-breakpoint
CREATE VIRTUAL TABLE product_problem_fts USING fts5(document_id UNINDEXED, terms, tokenize='unicode61');
--> statement-breakpoint
CREATE INDEX product_problem_bank_original_pdf ON product_problem_bank (json_extract(data,'$.originalPdfSha256'),status);
--> statement-breakpoint
CREATE TRIGGER product_problem_index_insert AFTER INSERT ON product_problem_bank WHEN NEW.status='verified' BEGIN
  INSERT INTO product_problem_fts (document_id, terms) VALUES (NEW.id, json_extract(NEW.data,'$.problemText'));
END;
--> statement-breakpoint
CREATE TRIGGER product_problem_index_update AFTER UPDATE ON product_problem_bank BEGIN
  DELETE FROM product_problem_fts WHERE document_id=OLD.id;
  INSERT INTO product_problem_fts (document_id, terms) SELECT NEW.id, json_extract(NEW.data,'$.problemText') WHERE NEW.status='verified';
END;
--> statement-breakpoint
CREATE TRIGGER product_problem_index_delete AFTER DELETE ON product_problem_bank BEGIN
  DELETE FROM product_problem_fts WHERE document_id=OLD.id;
END;
--> statement-breakpoint
INSERT OR IGNORE INTO product_contribution_events (id, contribution_id, actor_id, action, policy_version, created_at)
SELECT id || ':grant', id, contributor_id, 'granted', COALESCE(json_extract(data,'$.consentVersion'),'legacy'), created_at FROM product_contributions;
--> statement-breakpoint
CREATE TRIGGER product_contribution_grant AFTER INSERT ON product_contributions WHEN NEW.status='published' BEGIN
  INSERT INTO product_contribution_events (id, contribution_id, actor_id, action, policy_version, created_at)
  VALUES (NEW.id || ':grant', NEW.id, NEW.contributor_id, 'granted', COALESCE(json_extract(NEW.data,'$.consentVersion'),'legacy'), NEW.created_at);
END;
--> statement-breakpoint
CREATE TRIGGER product_contribution_withdraw AFTER UPDATE OF status ON product_contributions WHEN OLD.status='published' AND NEW.status='withdrawn' BEGIN
  INSERT OR IGNORE INTO product_contribution_events (id, contribution_id, actor_id, action, policy_version, created_at)
  VALUES (NEW.id || ':withdraw', NEW.id, NEW.contributor_id, 'withdrawn', COALESCE(json_extract(NEW.data,'$.consentVersion'),'legacy'), strftime('%Y-%m-%dT%H:%M:%fZ','now'));
END;
