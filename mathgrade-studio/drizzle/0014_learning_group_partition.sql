CREATE TABLE `product_learning_groups` (
	`key` text PRIMARY KEY NOT NULL,
	`purpose` text NOT NULL,
	CONSTRAINT "product_learning_group_purpose" CHECK("product_learning_groups"."purpose" IN ('training', 'evaluation'))
);
--> statement-breakpoint
CREATE TRIGGER product_learning_remember_partition AFTER INSERT ON product_learning_candidates BEGIN
  INSERT OR IGNORE INTO product_learning_groups (key,purpose) VALUES (NEW.group_hash,NEW.purpose);
  INSERT OR IGNORE INTO product_learning_groups (key,purpose) VALUES (json_extract(NEW.data,'$.sourceKey'),NEW.purpose);
END;
--> statement-breakpoint
CREATE TRIGGER product_learning_remove_closed_account AFTER INSERT ON product_closed_accounts BEGIN
  DELETE FROM product_learning_candidates WHERE consent_id IN (SELECT id FROM product_learning_consents WHERE student_id=NEW.user_id);
END;
