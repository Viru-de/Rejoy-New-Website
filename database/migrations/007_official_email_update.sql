-- Rejoy ERP / Rejoy Solar Power — MySQL 8.0+ Migration 007
-- Safely replaces retired business contact & notification email (info@rejoysolarpower.in)
-- with rejoysolarpower@gmail.com across CMS settings, company details, schema JSON-LD,
-- and email_settings without modifying encrypted passwords or customer records.

UPDATE `website_settings`
SET `value_json` = JSON_SET(
  `value_json`,
  '$.email',
  CASE
    WHEN LOWER(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(`value_json`, '$.email')), '')) IN ('', 'info@rejoysolarpower.in')
      OR JSON_EXTRACT(`value_json`, '$.email') IS NULL
    THEN 'rejoysolarpower@gmail.com'
    ELSE JSON_UNQUOTE(JSON_EXTRACT(`value_json`, '$.email'))
  END,
  '$.contactRecipientEmail',
  CASE
    WHEN LOWER(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(`value_json`, '$.contactRecipientEmail')), '')) IN ('', 'info@rejoysolarpower.in')
      OR JSON_EXTRACT(`value_json`, '$.contactRecipientEmail') IS NULL
    THEN 'rejoysolarpower@gmail.com'
    ELSE JSON_UNQUOTE(JSON_EXTRACT(`value_json`, '$.contactRecipientEmail'))
  END
),
`updated_at` = NOW()
WHERE `key` = 'company_info'
  AND JSON_VALID(`value_json`) = 1
  AND (
    LOWER(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(`value_json`, '$.email')), '')) IN ('', 'info@rejoysolarpower.in')
    OR LOWER(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(`value_json`, '$.contactRecipientEmail')), '')) IN ('', 'info@rejoysolarpower.in')
  );

UPDATE `company_details`
SET `email` = 'rejoysolarpower@gmail.com',
    `updated_at` = NOW()
WHERE TRIM(`email`) = '' OR LOWER(TRIM(`email`)) = 'info@rejoysolarpower.in';

UPDATE `schema_settings`
SET `json_ld` = JSON_SET(`json_ld`, '$.email', 'rejoysolarpower@gmail.com'),
    `updated_at` = NOW()
WHERE JSON_VALID(`json_ld`) = 1
  AND LOWER(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(`json_ld`, '$.email')), '')) = 'info@rejoysolarpower.in';

UPDATE `email_settings`
SET
  `smtp_username` = CASE
    WHEN LOWER(TRIM(`smtp_username`)) = 'info@rejoysolarpower.in' THEN 'rejoysolarpower@gmail.com'
    ELSE `smtp_username`
  END,
  `sender_email` = CASE
    WHEN LOWER(TRIM(`sender_email`)) = 'info@rejoysolarpower.in' THEN 'rejoysolarpower@gmail.com'
    ELSE `sender_email`
  END,
  `updated_at` = NOW()
WHERE LOWER(TRIM(`smtp_username`)) = 'info@rejoysolarpower.in'
   OR LOWER(TRIM(`sender_email`)) = 'info@rejoysolarpower.in';
