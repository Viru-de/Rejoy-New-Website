-- ============================================================================
-- Rejoy Solar Power - MySQL 8.0+ Migration 003: Secure Admin & RBAC Setup
--
-- SECURITY NOTICE:
--   * Never store plaintext admin passwords or weak sample hashes in SQL files.
--   * Admin accounts are provisioned safely at runtime via Node.js scrypt
--     hashing (server/auth.ts) using either:
--       1) Environment variables on Hostinger:
--            ADMIN_EMAIL="admin@rejoysolarpower.in"
--            ADMIN_PASSWORD="<strong-unique-password>"
--            ADMIN_FORCE_SYNC="false"
--            ADMIN_REQUIRE_PASSWORD_CHANGE="true"   (optional first-login prompt)
--       2) The atomic first-run setup UI at /admin/login when admin_users is
--          empty and ADMIN_PASSWORD is not configured.
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- Re-verify core RBAC roles exist cleanly before runtime Super Admin sync
INSERT IGNORE INTO `roles` (`name`, `label`, `permissions_json`) VALUES
('super_admin', 'Super Admin', '["*"]'),
('editor', 'Editor', '["dashboard:read","pages:write","blogs:write","news:write","about:write","media:write","seo:write"]');

-- Re-verify role permissions mappings
INSERT IGNORE INTO `admin_role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id
FROM `roles` r
CROSS JOIN `admin_permissions` p
WHERE r.name = 'super_admin';

INSERT IGNORE INTO `admin_role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id
FROM `roles` r
JOIN `admin_permissions` p
  ON p.permission_key IN ('dashboard:read','pages:write','blogs:write','news:write','about:write','media:write','seo:write')
WHERE r.name = 'editor';

-- Record non-sensitive migration audit event once
INSERT INTO `activity_logs` (`user_id`, `user_name`, `user_role`, `action`, `entity_type`, `entity_id`, `details`, `ip_address`)
SELECT NULL, 'System', 'system', 'migration', 'admin_setup', '003_admin_setup.sql',
  'Verified RBAC roles & permissions; runtime Super Admin provisioning uses scrypt via ADMIN_EMAIL/ADMIN_PASSWORD or /admin/login bootstrap.',
  '127.0.0.1'
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM `activity_logs`
  WHERE `action` = 'migration' AND `entity_type` = 'admin_setup' AND `entity_id` = '003_admin_setup.sql'
);

-- Verification helper query (read-only):
-- SELECT u.id, u.name, u.email, r.name AS role, u.is_active, u.must_change_password, u.last_login_at
-- FROM admin_users u JOIN roles r ON r.id = u.role_id;

INSERT IGNORE INTO `schema_migrations` (`id`, `notes`)
VALUES ('003_admin_setup.sql', 'Verified RBAC integrity & documented scrypt runtime admin provisioning without plaintext secrets');
