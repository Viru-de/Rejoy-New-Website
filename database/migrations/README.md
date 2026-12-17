# Rejoy Solar Power — MySQL 8.0+ Database Migrations

This directory contains versioned, idempotent MySQL 8.0+ (`InnoDB`, `utf8mb4`, `utf8mb4_unicode_ci`) migrations for the **Rejoy Solar Power** website and Admin CMS.

## Migration Files

| File | Purpose | Repeatability |
| --- | --- | --- |
| `001_initial_schema.sql` | Creates all 37 normalized tables (RBAC, sessions, CMS pages/sections, blogs, news, media, SEO, redirects, schema/sitemap settings, solar catalog, 34 Chhattisgarh locations, leads, calculator logs). | Uses `CREATE TABLE IF NOT EXISTS` only |
| `002_seed_initial_data.sql` | Seeds default roles, granular permissions, header menu, global company/footer/about settings, 19 system pages + SEO metadata, blog categories/tags, media folders, schema/sitemap defaults. | Uses `INSERT IGNORE` & `WHERE NOT EXISTS` |
| `003_admin_setup.sql` | Verifies RBAC integrity and records system setup audit metadata without storing plaintext passwords or tokens. | Uses `INSERT IGNORE` & `WHERE NOT EXISTS` |
| `004_frontend_content_migration.sql` | Migrates static frontend catalog from `src/data/solarData.ts` & `src/pages/LocationsPage.tsx` (company details, 4 stats, 3 hero slides, 8 services, 3 directors, 4 milestones, 4 projects, 5 FAQs, 2 subsidy schemes, 34 Chhattisgarh districts, 3 blogs + tags, 2 news articles). | Uses `INSERT IGNORE` |
| `005_email_settings.sql` | Creates `email_settings` table for Admin Dashboard Gmail/SMTP configuration with AES-256-GCM encrypted passwords and test tracking. | Uses `CREATE TABLE IF NOT EXISTS` |
| `006_erp_app_name.sql` | Updates ERP `email_settings` default `app_name` and `sender_name` to `Rejoy ERP` while preserving existing SMTP credentials and website data. | Idempotent `ALTER` + conditional `UPDATE` |
| `007_official_email_update.sql` | Replaces retired `info@rejoysolarpower.in` contact & notification recipient defaults with `rejoysolarpower@gmail.com` across CMS, schema JSON-LD, and SMTP settings. | Conditional non-destructive `UPDATE` |

## Frontend-to-Database Content Mapping

| Frontend Source | MySQL Table(s) | CMS Bootstrap Key |
| --- | --- | --- |
| `COMPANY_DETAILS` (`solarData.ts`) | `company_details`, `website_settings` (`company_info`) | `cms.companyDetails` / `cms.settings` |
| `COMPANY_STATS` (`solarData.ts`) | `company_statistics`, `website_settings` (`about_content`) | `cms.stats` |
| `HERO_SLIDES` (`solarData.ts`) | `hero_slides` | `cms.heroSlides` |
| `SERVICES_LIST` (`solarData.ts`) | `services` | `cms.services` |
| `TEAM_MEMBERS` (`solarData.ts`) | `team_members`, `website_settings` (`about_content`) | `cms.teamMembers` / `cms.about.teamMembers` |
| `PROJECTS_DATA` (`solarData.ts`) | `projects` | `cms.projects` |
| `FAQ_DATA` (`solarData.ts`) | `faqs` | `cms.faqs` |
| `SUBSIDY_DATABASE` (`solarData.ts`) | `solar_subsidy_data` | `cms.subsidies` |
| `CHHATTISGARH_CITIES` (`LocationsPage.tsx`) | `district_locations` (34 rows) | `cms.locations` |
| `BLOG_ARTICLES` (`solarData.ts`) | `blog_articles`, `blog_categories`, `blog_tags`, `blog_post_tags`, `seo_metadata` | `cms.blogs` |
| News & Announcements | `news_articles`, `seo_metadata` | `cms.news` |
| Header & Footer Menus | `navigation_menus`, `menu_items`, `website_settings` (`footer_config`) | `cms.headerMenu` / `cms.footer` |
| AI Calculator Recommendations | `solar_recommendations` | Stored on `/api/solar-recommendation` |

> **Vite Asset Resolution**: Bundled images in `src/assets/images/` are mapped via `asset_key` in `src/data/assetMap.ts` (`resolveSolarAsset`), so migrated rows render cleanly out of the box and can be overridden anytime with `/uploads/...` or external HTTPS URLs from the CMS.

---

## Required Environment Variables (Hostinger / Production)

Configure these in Hostinger hPanel Node.js Environment Variables (or local `.env`, never committed to Git):

```env
DB_HOST=your-hostinger-mysql-host
DB_PORT=3306
DB_NAME=your_database_name
DB_USER=your_database_user
DB_PASSWORD=your_strong_database_password
DB_SSL=false

# Super Admin Runtime Provisioning (scrypt hashed at startup)
ADMIN_EMAIL=admin@rejoysolarpower.in
ADMIN_PASSWORD=replace-with-strong-unique-password
ADMIN_FORCE_SYNC=false
ADMIN_REQUIRE_PASSWORD_CHANGE=true
```

---

## Running Migrations

### Option 1: Automatic Runner on App Startup & CLI (Recommended)

The Express server (`server/db.ts`) automatically applies `001`–`004` on boot in order, tracks SHA-256 checksums in `schema_migrations`, and safely upgrades pre-existing columns (`schema_migrations.checksum`, `admin_users.must_change_password`).

To run migrations explicitly via CLI on Hostinger SSH:

```bash
npm run migrate:sql
```

### Option 2: Hostinger MySQL CLI

```bash
mysql -h "$DB_HOST" -P "${DB_PORT:-3306}" -u "$DB_USER" -p"$DB_PASSWORD" "$DB_NAME" < database/migrations/001_initial_schema.sql
mysql -h "$DB_HOST" -P "${DB_PORT:-3306}" -u "$DB_USER" -p"$DB_PASSWORD" "$DB_NAME" < database/migrations/002_seed_initial_data.sql
mysql -h "$DB_HOST" -P "${DB_PORT:-3306}" -u "$DB_USER" -p"$DB_PASSWORD" "$DB_NAME" < database/migrations/003_admin_setup.sql
mysql -h "$DB_HOST" -P "${DB_PORT:-3306}" -u "$DB_USER" -p"$DB_PASSWORD" "$DB_NAME" < database/migrations/004_frontend_content_migration.sql
mysql -h "$DB_HOST" -P "${DB_PORT:-3306}" -u "$DB_USER" -p"$DB_PASSWORD" "$DB_NAME" < database/migrations/005_email_settings.sql
mysql -h "$DB_HOST" -P "${DB_PORT:-3306}" -u "$DB_USER" -p"$DB_PASSWORD" "$DB_NAME" < database/migrations/006_erp_app_name.sql
mysql -h "$DB_HOST" -P "${DB_PORT:-3306}" -u "$DB_USER" -p"$DB_PASSWORD" "$DB_NAME" < database/migrations/007_official_email_update.sql
```

### Option 3: Hostinger phpMyAdmin Import

1. Open **Hostinger hPanel -> Databases -> phpMyAdmin**.
2. Select your target database (`DB_NAME`).
3. Import each file sequentially (`001` -> `002` -> `003` -> `004`) via the **Import** tab (UTF-8).

---

## Admin Setup & Security Notes

- **Zero Plaintext Passwords in SQL**: `003_admin_setup.sql` never inserts plaintext credentials or static hashes.
- **Runtime Provisioning**: When `ADMIN_EMAIL` and `ADMIN_PASSWORD` (min 8 chars) are set, `syncEnvAdmin()` hashes the password with Node.js `crypto.scryptSync` + 16-byte random salt. If `ADMIN_REQUIRE_PASSWORD_CHANGE=true`, `must_change_password` is flagged so the admin dashboard prompts a password rotation on login.
- **Interactive First-Run Bootstrap**: If no `ADMIN_PASSWORD` is configured and `admin_users` is empty, visiting `/admin/login` presents a one-time Super Admin creation form protected by an atomic `SELECT COUNT(*) ... FOR UPDATE` transaction.

---

## Backup & Rollback Strategy

1. Always create a CMS backup from **Admin Panel -> Settings & Users -> Database Backup & Restore** (stored in `./data/backups/*.json`) or run `mysqldump` before schema changes:
   ```bash
   mysqldump -h "$DB_HOST" -u "$DB_USER" -p"$DB_PASSWORD" --single-transaction "$DB_NAME" > pre_migration_backup.sql
   ```
2. None of `001`–`004` execute `DROP TABLE`, `DROP DATABASE`, or `TRUNCATE TABLE`.
3. To verify applied migrations:
   ```sql
   SELECT id, checksum, execution_ms, applied_at, notes FROM schema_migrations ORDER BY id ASC;
   ```
