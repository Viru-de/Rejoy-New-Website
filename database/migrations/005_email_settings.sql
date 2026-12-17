-- Rejoy Solar Power — MySQL 8.0+ Migration 005
-- Non-destructive table creation for encrypted Admin SMTP / Gmail Email Configuration

CREATE TABLE IF NOT EXISTS `email_settings` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `provider` VARCHAR(64) NOT NULL DEFAULT 'Gmail',
  `app_name` VARCHAR(191) NOT NULL DEFAULT 'Rejoy Solar Power',
  `smtp_host` VARCHAR(255) NOT NULL DEFAULT 'smtp.gmail.com',
  `smtp_port` INT NOT NULL DEFAULT 587,
  `smtp_secure` TINYINT(1) NOT NULL DEFAULT 0,
  `smtp_username` VARCHAR(255) NOT NULL DEFAULT '',
  `smtp_password_encrypted` TEXT NULL,
  `sender_name` VARCHAR(191) NOT NULL DEFAULT 'Rejoy Solar Power',
  `sender_email` VARCHAR(255) NOT NULL DEFAULT '',
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `last_test_status` VARCHAR(32) NULL,
  `last_test_error` TEXT NULL,
  `last_tested_at` DATETIME NULL,
  `last_successful_test_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
