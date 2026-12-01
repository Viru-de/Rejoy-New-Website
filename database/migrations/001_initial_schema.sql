-- ============================================================================
-- Rejoy Solar Power - MySQL 8.0+ Migration 001: Initial Relational Schema
-- Engine: InnoDB | Charset: utf8mb4 | Collation: utf8mb4_unicode_ci
-- Non-destructive & repeatable: uses CREATE TABLE IF NOT EXISTS only.
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- 1. Migration Version Tracking
CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `checksum` VARCHAR(64) NULL,
  `execution_ms` INT NULL,
  `notes` VARCHAR(255) NULL,
  `applied_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Admin & RBAC Security Tables
CREATE TABLE IF NOT EXISTS `roles` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(64) NOT NULL UNIQUE,
  `label` VARCHAR(128) NOT NULL,
  `permissions_json` LONGTEXT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_permissions` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `permission_key` VARCHAR(128) NOT NULL UNIQUE,
  `module` VARCHAR(64) NOT NULL,
  `description` VARCHAR(255) NOT NULL DEFAULT '',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_admin_permissions_module` (`module`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_role_permissions` (
  `role_id` INT NOT NULL,
  `permission_id` INT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`role_id`, `permission_id`),
  CONSTRAINT `fk_arp_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_arp_permission` FOREIGN KEY (`permission_id`) REFERENCES `admin_permissions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(191) NOT NULL,
  `email` VARCHAR(191) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `role_id` INT NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `must_change_password` TINYINT(1) NOT NULL DEFAULT 0,
  `last_login_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_admin_users_role` (`role_id`),
  KEY `idx_admin_users_active` (`is_active`),
  CONSTRAINT `fk_admin_users_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_sessions` (
  `id` VARCHAR(128) NOT NULL PRIMARY KEY,
  `user_id` INT NOT NULL,
  `csrf_token` VARCHAR(128) NOT NULL,
  `ip_address` VARCHAR(128) NULL,
  `user_agent` VARCHAR(255) NULL,
  `expires_at` DATETIME NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_sessions_user` (`user_id`),
  KEY `idx_sessions_expires` (`expires_at`),
  CONSTRAINT `fk_admin_sessions_user` FOREIGN KEY (`user_id`) REFERENCES `admin_users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `password_resets` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `token_hash` VARCHAR(128) NOT NULL UNIQUE,
  `expires_at` DATETIME NOT NULL,
  `used_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_password_resets_user` (`user_id`),
  CONSTRAINT `fk_password_resets_user` FOREIGN KEY (`user_id`) REFERENCES `admin_users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `activity_logs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NULL,
  `user_name` VARCHAR(191) NOT NULL DEFAULT 'System',
  `user_role` VARCHAR(64) NOT NULL DEFAULT 'system',
  `action` VARCHAR(64) NOT NULL,
  `entity_type` VARCHAR(64) NOT NULL,
  `entity_id` VARCHAR(128) NOT NULL DEFAULT '',
  `details` TEXT NOT NULL,
  `ip_address` VARCHAR(128) NOT NULL DEFAULT '',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_activity_created` (`created_at`),
  KEY `idx_activity_entity` (`entity_type`, `entity_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. CMS Navigation, Settings & Dynamic Pages
CREATE TABLE IF NOT EXISTS `website_settings` (
  `key` VARCHAR(128) NOT NULL PRIMARY KEY,
  `value_json` LONGTEXT NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `navigation_menus` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `location` VARCHAR(64) NOT NULL UNIQUE,
  `name` VARCHAR(191) NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `menu_items` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `menu_id` INT NOT NULL,
  `parent_id` INT NULL,
  `label` VARCHAR(191) NOT NULL,
  `url` VARCHAR(512) NOT NULL,
  `page_key` VARCHAR(128) NULL,
  `target` VARCHAR(16) NOT NULL DEFAULT '_self',
  `item_type` VARCHAR(32) NOT NULL DEFAULT 'link',
  `style_variant` VARCHAR(64) NOT NULL DEFAULT 'default',
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_menu_items_menu` (`menu_id`, `sort_order`),
  CONSTRAINT `fk_menu_items_menu` FOREIGN KEY (`menu_id`) REFERENCES `navigation_menus` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_menu_items_parent` FOREIGN KEY (`parent_id`) REFERENCES `menu_items` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_pages` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `slug` VARCHAR(191) NOT NULL UNIQUE,
  `page_key` VARCHAR(128) NULL,
  `title` VARCHAR(255) NOT NULL,
  `subtitle` TEXT NOT NULL,
  `hero_kicker` VARCHAR(255) NOT NULL DEFAULT '',
  `status` VARCHAR(32) NOT NULL DEFAULT 'published',
  `is_system` TINYINT(1) NOT NULL DEFAULT 0,
  `template` VARCHAR(64) NOT NULL DEFAULT 'standard',
  `author_id` INT NULL,
  `published_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_pages_status` (`status`),
  KEY `idx_pages_key` (`page_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `page_sections` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `page_id` INT NOT NULL,
  `section_type` VARCHAR(64) NOT NULL,
  `title` VARCHAR(255) NOT NULL DEFAULT '',
  `content_json` LONGTEXT NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_visible` TINYINT(1) NOT NULL DEFAULT 1,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_page_sections_page` (`page_id`, `sort_order`),
  CONSTRAINT `fk_page_sections_page` FOREIGN KEY (`page_id`) REFERENCES `website_pages` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `content_revisions` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `entity_type` VARCHAR(32) NOT NULL,
  `entity_id` INT NOT NULL,
  `version_number` INT NOT NULL,
  `snapshot_json` LONGTEXT NOT NULL,
  `change_summary` VARCHAR(512) NOT NULL DEFAULT '',
  `author_id` INT NULL,
  `author_name` VARCHAR(191) NOT NULL DEFAULT 'Admin',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_rev_entity` (`entity_type`, `entity_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Blogs & News
CREATE TABLE IF NOT EXISTS `blog_categories` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(128) NOT NULL UNIQUE,
  `slug` VARCHAR(128) NOT NULL UNIQUE,
  `description` TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `blog_tags` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(128) NOT NULL UNIQUE,
  `slug` VARCHAR(128) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `blog_articles` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `title` VARCHAR(255) NOT NULL,
  `slug` VARCHAR(191) NOT NULL UNIQUE,
  `category_id` INT NULL,
  `excerpt` TEXT NOT NULL,
  `content_html` LONGTEXT NOT NULL,
  `featured_image` VARCHAR(512) NOT NULL DEFAULT '',
  `gallery_json` LONGTEXT NOT NULL,
  `author_name` VARCHAR(191) NOT NULL DEFAULT 'Rejoy Editorial Team',
  `author_id` INT NULL,
  `read_time` VARCHAR(64) NOT NULL DEFAULT '5 min read',
  `tags_json` LONGTEXT NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'draft',
  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
  `published_at` DATETIME NULL,
  `scheduled_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_blogs_status` (`status`, `is_featured`),
  CONSTRAINT `fk_blog_articles_category` FOREIGN KEY (`category_id`) REFERENCES `blog_categories` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `blog_post_tags` (
  `article_id` INT NOT NULL,
  `tag_id` INT NOT NULL,
  PRIMARY KEY (`article_id`, `tag_id`),
  CONSTRAINT `fk_bpt_article` FOREIGN KEY (`article_id`) REFERENCES `blog_articles` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_bpt_tag` FOREIGN KEY (`tag_id`) REFERENCES `blog_tags` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `news_articles` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `title` VARCHAR(255) NOT NULL,
  `slug` VARCHAR(191) NOT NULL UNIQUE,
  `category` VARCHAR(128) NOT NULL DEFAULT 'Company Announcement',
  `short_description` TEXT NOT NULL,
  `content_html` LONGTEXT NOT NULL,
  `featured_image` VARCHAR(512) NOT NULL DEFAULT '',
  `author_name` VARCHAR(191) NOT NULL DEFAULT 'Rejoy Solar Press Desk',
  `author_id` INT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'draft',
  `published_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_news_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Media, SEO, Redirects, Schema & Sitemap Settings
CREATE TABLE IF NOT EXISTS `media_folders` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(191) NOT NULL,
  `parent_id` INT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `media_library` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `folder_id` INT NULL,
  `filename` VARCHAR(255) NOT NULL,
  `original_name` VARCHAR(255) NOT NULL,
  `mime_type` VARCHAR(128) NOT NULL,
  `media_type` VARCHAR(32) NOT NULL DEFAULT 'image',
  `url` VARCHAR(512) NOT NULL,
  `webp_url` VARCHAR(512) NULL,
  `file_size` BIGINT NOT NULL DEFAULT 0,
  `width` INT NULL,
  `height` INT NULL,
  `alt_text` VARCHAR(512) NOT NULL DEFAULT '',
  `title` VARCHAR(512) NOT NULL DEFAULT '',
  `description` TEXT NOT NULL,
  `uploaded_by` INT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_media_folder` FOREIGN KEY (`folder_id`) REFERENCES `media_folders` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `seo_metadata` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `entity_type` VARCHAR(32) NOT NULL,
  `entity_id` INT NOT NULL,
  `slug` VARCHAR(191) NOT NULL DEFAULT '',
  `seo_title` VARCHAR(512) NOT NULL DEFAULT '',
  `meta_description` TEXT NOT NULL,
  `focus_keywords` TEXT NOT NULL,
  `canonical_url` VARCHAR(512) NOT NULL DEFAULT '',
  `og_title` VARCHAR(512) NOT NULL DEFAULT '',
  `og_description` TEXT NOT NULL,
  `og_image` VARCHAR(512) NOT NULL DEFAULT '',
  `robots` VARCHAR(128) NOT NULL DEFAULT 'index, follow',
  `schema_type` VARCHAR(64) NOT NULL DEFAULT 'Organization',
  `schema_json` LONGTEXT NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_seo_entity` (`entity_type`, `entity_id`),
  KEY `idx_seo_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `slug_redirects` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `old_slug` VARCHAR(191) NOT NULL UNIQUE,
  `new_slug` VARCHAR(255) NOT NULL,
  `status_code` INT NOT NULL DEFAULT 301,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `schema_settings` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `schema_key` VARCHAR(64) NOT NULL UNIQUE,
  `schema_type` VARCHAR(64) NOT NULL,
  `entity_name` VARCHAR(191) NOT NULL,
  `json_ld` LONGTEXT NOT NULL,
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sitemap_settings` (
  `setting_key` VARCHAR(64) NOT NULL PRIMARY KEY,
  `base_url` VARCHAR(255) NOT NULL DEFAULT 'https://rejoysolarpower.in',
  `include_pages` TINYINT(1) NOT NULL DEFAULT 1,
  `include_blogs` TINYINT(1) NOT NULL DEFAULT 1,
  `include_news` TINYINT(1) NOT NULL DEFAULT 1,
  `include_locations` TINYINT(1) NOT NULL DEFAULT 0,
  `default_changefreq` VARCHAR(32) NOT NULL DEFAULT 'weekly',
  `default_priority` DECIMAL(2,1) NOT NULL DEFAULT 0.8,
  `excluded_paths_json` LONGTEXT NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Migrated Company, Solar Domain & Lead Tables
CREATE TABLE IF NOT EXISTS `company_details` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `detail_key` VARCHAR(64) NOT NULL UNIQUE,
  `name` VARCHAR(191) NOT NULL,
  `legal_name` VARCHAR(255) NOT NULL,
  `description` TEXT NOT NULL,
  `phone` VARCHAR(64) NOT NULL,
  `phone_raw` VARCHAR(64) NOT NULL,
  `whatsapp_raw` VARCHAR(64) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `email_secondary` VARCHAR(191) NOT NULL,
  `address` TEXT NOT NULL,
  `city` VARCHAR(128) NOT NULL,
  `state` VARCHAR(128) NOT NULL,
  `pincode` VARCHAR(32) NOT NULL,
  `developed_by` VARCHAR(191) NOT NULL DEFAULT '',
  `erp_url` VARCHAR(255) NOT NULL DEFAULT 'https://erp.rejoysolarpower.com/',
  `rating` DECIMAL(3,1) NOT NULL DEFAULT 4.9,
  `reviews_count` INT NOT NULL DEFAULT 1450,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `company_statistics` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `stat_key` VARCHAR(64) NOT NULL UNIQUE,
  `value_text` VARCHAR(64) NOT NULL,
  `label` VARCHAR(191) NOT NULL,
  `sublabel` VARCHAR(255) NOT NULL DEFAULT '',
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_stats_order` (`is_active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hero_slides` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `slide_key` VARCHAR(64) NOT NULL UNIQUE,
  `title` VARCHAR(255) NOT NULL,
  `subtitle` TEXT NOT NULL,
  `description` TEXT NOT NULL,
  `video_url` VARCHAR(512) NOT NULL DEFAULT '',
  `image_url` VARCHAR(512) NOT NULL DEFAULT '',
  `asset_key` VARCHAR(128) NOT NULL DEFAULT '',
  `cta_text` VARCHAR(128) NOT NULL,
  `cta_page` VARCHAR(64) NOT NULL,
  `target_page` VARCHAR(64) NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_hero_slides_order` (`is_active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `services` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `service_key` VARCHAR(64) NOT NULL UNIQUE,
  `title` VARCHAR(191) NOT NULL,
  `short_desc` TEXT NOT NULL,
  `detailed_desc` TEXT NOT NULL,
  `image_url` VARCHAR(512) NOT NULL DEFAULT '',
  `asset_key` VARCHAR(128) NOT NULL DEFAULT '',
  `target_page` VARCHAR(64) NOT NULL,
  `badge` VARCHAR(128) NOT NULL DEFAULT '',
  `features_json` LONGTEXT NOT NULL,
  `tech_specs_json` LONGTEXT NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_services_order` (`is_active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `team_members` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `member_key` VARCHAR(64) NOT NULL UNIQUE,
  `name` VARCHAR(191) NOT NULL,
  `role` VARCHAR(128) NOT NULL,
  `experience` TEXT NOT NULL,
  `photo_url` VARCHAR(512) NOT NULL DEFAULT '',
  `asset_key` VARCHAR(128) NOT NULL DEFAULT '',
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_team_order` (`is_active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `company_milestones` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `milestone_key` VARCHAR(64) NOT NULL UNIQUE,
  `year_label` VARCHAR(32) NOT NULL,
  `title` VARCHAR(191) NOT NULL,
  `description` TEXT NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_milestones_order` (`is_active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `projects` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `project_key` VARCHAR(64) NOT NULL UNIQUE,
  `title` VARCHAR(255) NOT NULL,
  `category` VARCHAR(64) NOT NULL,
  `capacity_kw` INT NOT NULL DEFAULT 0,
  `location` VARCHAR(255) NOT NULL,
  `description` TEXT NOT NULL,
  `image_url` VARCHAR(512) NOT NULL DEFAULT '',
  `asset_key` VARCHAR(128) NOT NULL DEFAULT '',
  `completion_year` VARCHAR(16) NOT NULL DEFAULT '',
  `co2_saved_annual_tons` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `annual_savings` VARCHAR(128) NOT NULL DEFAULT '',
  `payback_period` VARCHAR(64) NOT NULL DEFAULT '',
  `client_name` VARCHAR(191) NOT NULL DEFAULT '',
  `highlights_json` LONGTEXT NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_projects_category` (`category`, `is_active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `faqs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `faq_key` VARCHAR(64) NOT NULL UNIQUE,
  `category` VARCHAR(128) NOT NULL,
  `question` VARCHAR(512) NOT NULL,
  `answer` TEXT NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_faqs_order` (`is_active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `solar_subsidy_data` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `state_key` VARCHAR(64) NOT NULL UNIQUE,
  `state_label` VARCHAR(191) NOT NULL,
  `capacity_limit_kw` INT NOT NULL DEFAULT 10,
  `subsidy_rate_per_kw` INT NOT NULL DEFAULT 26000,
  `max_subsidy_amount` INT NOT NULL DEFAULT 78000,
  `eligibility_json` LONGTEXT NOT NULL,
  `documents_required_json` LONGTEXT NOT NULL,
  `process_steps_json` LONGTEXT NOT NULL,
  `official_portal_url` VARCHAR(255) NOT NULL DEFAULT 'https://pmsuryaghar.gov.in',
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `district_locations` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `city_key` VARCHAR(64) NOT NULL UNIQUE,
  `name` VARCHAR(128) NOT NULL,
  `district` VARCHAR(128) NOT NULL,
  `solar_radiation` VARCHAR(64) NOT NULL,
  `avg_sun_hours` VARCHAR(64) NOT NULL,
  `installations_count` VARCHAR(128) NOT NULL,
  `mw_capacity` VARCHAR(64) NOT NULL,
  `discom_office` VARCHAR(255) NOT NULL,
  `creda_office` VARCHAR(255) NOT NULL,
  `popular_areas_json` LONGTEXT NOT NULL,
  `description` TEXT NOT NULL,
  `subsidy_highlights` TEXT NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_locations_order` (`is_active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `contact_leads` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `full_name` VARCHAR(191) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `phone` VARCHAR(64) NOT NULL,
  `city` VARCHAR(128) NOT NULL DEFAULT '',
  `service_type` VARCHAR(191) NOT NULL DEFAULT '',
  `property_type` VARCHAR(64) NOT NULL DEFAULT 'Residential',
  `message` TEXT NOT NULL,
  `source` VARCHAR(64) NOT NULL DEFAULT 'website',
  `status` VARCHAR(32) NOT NULL DEFAULT 'new',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_leads_status` (`status`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `solar_recommendations` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `property_type` VARCHAR(64) NOT NULL,
  `monthly_bill` INT NOT NULL,
  `units_consumed` INT NOT NULL,
  `roof_area` INT NOT NULL,
  `roof_type` VARCHAR(64) NOT NULL DEFAULT '',
  `city` VARCHAR(128) NOT NULL DEFAULT '',
  `provider` VARCHAR(128) NOT NULL DEFAULT '',
  `recommended_kw` DECIMAL(6,2) NOT NULL,
  `estimated_cost` INT NOT NULL,
  `subsidy_amount` INT NOT NULL,
  `net_cost` INT NOT NULL,
  `annual_savings` INT NOT NULL,
  `payback_years` VARCHAR(32) NOT NULL,
  `ai_analysis` TEXT NOT NULL,
  `contact_lead_id` INT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_rec_city` (`city`, `created_at`),
  CONSTRAINT `fk_rec_lead` FOREIGN KEY (`contact_lead_id`) REFERENCES `contact_leads` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `schema_migrations` (`id`, `notes`)
VALUES ('001_initial_schema.sql', 'Core MySQL 8.0+ InnoDB utf8mb4 schema with RBAC, CMS, SEO, solar catalog & district tables');
