-- Rejoy ERP — MySQL 8.0+ Migration 006
-- Updates default ERP application & SMTP sender identity to "Rejoy ERP"
-- without altering existing SMTP credentials, encrypted App Passwords, or public website data.

ALTER TABLE `email_settings`
  MODIFY COLUMN `app_name` VARCHAR(191) NOT NULL DEFAULT 'Rejoy ERP',
  MODIFY COLUMN `sender_name` VARCHAR(191) NOT NULL DEFAULT 'Rejoy ERP';

UPDATE `email_settings`
SET
  `app_name` = CASE
    WHEN TRIM(`app_name`) = '' OR `app_name` = 'Rejoy Solar Power' THEN 'Rejoy ERP'
    ELSE `app_name`
  END,
  `sender_name` = CASE
    WHEN TRIM(`sender_name`) = '' OR `sender_name` = 'Rejoy Solar Power' THEN 'Rejoy ERP'
    ELSE `sender_name`
  END
WHERE TRIM(`app_name`) = ''
   OR `app_name` = 'Rejoy Solar Power'
   OR TRIM(`sender_name`) = ''
   OR `sender_name` = 'Rejoy Solar Power';
