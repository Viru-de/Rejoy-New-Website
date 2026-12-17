import mysql, { type Pool, type PoolConnection, type ResultSetHeader, type RowDataPacket } from "mysql2/promise";
import fs from "node:fs";
import path from "node:path";
import { getEnvBool, getEnvString } from "./env.js";
import { applySqlMigrationsFromDirectory, ensureLegacySchemaColumns, resolveMigrationsDir } from "./sqlMigrations.js";

export const DATA_DIR = path.resolve(process.cwd(), process.env.CMS_DATA_DIR || "data");
export const UPLOADS_DIR = path.resolve(process.cwd(), process.env.CMS_UPLOADS_DIR || "uploads");
export const SQLITE_LEGACY_PATH = path.resolve(
  process.cwd(),
  process.env.CMS_DB_PATH || path.join(DATA_DIR, "rejoy_cms.db")
);
export const DB_PATH = SQLITE_LEGACY_PATH;
export const BACKUPS_DIR = path.resolve(
  process.cwd(),
  process.env.CMS_BACKUP_DIR || path.join(DATA_DIR, "backups")
);

for (const dir of [DATA_DIR, UPLOADS_DIR, BACKUPS_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

let pool: Pool | null = null;
let dbConnected = false;
let dbLastError: string | null = null;
let dbErrorCode: string | null = null;

export interface DbConfigSummary {
  configured: boolean;
  host: string;
  port: number;
  database: string;
  user: string;
  ssl: boolean;
}

export function getMysqlConfig(): DbConfigSummary & { password: string } {
  const host = getEnvString("DB_HOST");
  const port = Number(getEnvString("DB_PORT", "3306")) || 3306;
  const database = getEnvString("DB_NAME");
  const user = getEnvString("DB_USER");
  const password = process.env.DB_PASSWORD ?? "";
  const ssl = getEnvBool("DB_SSL", false);

  const configured = Boolean(host && database && user);
  return { configured, host, port, database, user, password, ssl };
}

export function getDbPool(): Pool {
  if (pool) return pool;
  const cfg = getMysqlConfig();
  if (!cfg.configured) {
    throw new Error(
      "MySQL database environment variables are missing. Set DB_HOST, DB_PORT, DB_NAME, DB_USER, and DB_PASSWORD."
    );
  }

  pool = mysql.createPool({
    host: cfg.host,
    port: cfg.port,
    database: cfg.database,
    user: cfg.user,
    password: cfg.password,
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 10,
    connectTimeout: Number(process.env.DB_CONNECT_TIMEOUT) || 5000,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    charset: "utf8mb4",
    timezone: "Z",
    ssl: cfg.ssl
      ? {
          rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
        }
      : undefined,
  });

  const onPoolError = (err: any) => {
    const code = typeof err?.code === "string" ? err.code : "DB_POOL_ERROR";
    if (dbConnected) {
      console.warn(`[MySQL] Pool connection event (${code}); keeping HTTP server alive.`);
    }
    dbConnected = false;
    dbErrorCode = code;
  };
  (pool as any).on?.("error", onPoolError);
  (pool as any).pool?.on?.("error", onPoolError);

  return pool;
}

export function isDbReady(): boolean {
  return dbConnected;
}

export function setDbReady(ready: boolean, error: string | null = null, errorCode: string | null = null): void {
  dbConnected = ready;
  dbLastError = error;
  dbErrorCode = errorCode;
}

export function getDbStatus(): {
  dialect: "mysql";
  configured: boolean;
  connected: boolean;
  errorCode: string | null;
  error: string | null;
} {
  const cfg = getMysqlConfig();
  return {
    dialect: "mysql",
    configured: cfg.configured,
    connected: dbConnected,
    errorCode: dbErrorCode,
    error: dbLastError,
  };
}

export function toMysqlDateTime(value?: string | Date | null): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return value.toISOString().slice(0, 19).replace("T", " ");
  }
  const str = String(value).trim();
  if (!str) return null;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(str)) {
    return str;
  }
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 19).replace("T", " ");
}

export function toIsoString(value?: string | Date | null): string {
  if (!value) return "";
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "" : value.toISOString();
  }
  const str = String(value).trim();
  if (!str) return "";
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(str)) {
    return `${str.replace(" ", "T")}Z`;
  }
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? str : parsed.toISOString();
}

export async function query<T = RowDataPacket>(
  sql: string,
  params: unknown[] = [],
  conn?: PoolConnection
): Promise<T[]> {
  const executor = conn ?? getDbPool();
  const [rows] = await executor.query<RowDataPacket[]>(sql, params as any[]);
  return rows as T[];
}

export async function queryOne<T = RowDataPacket>(
  sql: string,
  params: unknown[] = [],
  conn?: PoolConnection
): Promise<T | undefined> {
  const rows = await query<T>(sql, params, conn);
  return rows[0];
}

export async function execute(
  sql: string,
  params: unknown[] = [],
  conn?: PoolConnection
): Promise<ResultSetHeader> {
  const executor = conn ?? getDbPool();
  const [result] = await executor.execute<ResultSetHeader>(sql, params as any[]);
  return result;
}

export async function withTransaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await getDbPool().getConnection();
  try {
    await conn.beginTransaction();
    const res = await fn(conn);
    await conn.commit();
    return res;
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // ignore rollback error
    }
    throw err;
  } finally {
    conn.release();
  }
}

export async function closeDbPool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    dbConnected = false;
  }
}

const MYSQL_SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS schema_migrations (
    id VARCHAR(64) PRIMARY KEY,
    applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS roles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(64) NOT NULL UNIQUE,
    label VARCHAR(128) NOT NULL,
    permissions_json LONGTEXT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS admin_users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(191) NOT NULL,
    email VARCHAR(191) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role_id INT NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    must_change_password TINYINT(1) NOT NULL DEFAULT 0,
    last_login_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_admin_users_role FOREIGN KEY (role_id) REFERENCES roles(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS admin_sessions (
    id VARCHAR(128) PRIMARY KEY,
    user_id INT NOT NULL,
    csrf_token VARCHAR(128) NOT NULL,
    ip_address VARCHAR(128) NULL,
    user_agent VARCHAR(255) NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_sessions_user (user_id),
    KEY idx_sessions_expires (expires_at),
    CONSTRAINT fk_admin_sessions_user FOREIGN KEY (user_id) REFERENCES admin_users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS password_resets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    token_hash VARCHAR(128) NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_password_resets_user FOREIGN KEY (user_id) REFERENCES admin_users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS navigation_menus (
    id INT AUTO_INCREMENT PRIMARY KEY,
    location VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(191) NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS menu_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    menu_id INT NOT NULL,
    parent_id INT NULL,
    label VARCHAR(191) NOT NULL,
    url VARCHAR(512) NOT NULL,
    page_key VARCHAR(128) NULL,
    target VARCHAR(16) NOT NULL DEFAULT '_self',
    item_type VARCHAR(32) NOT NULL DEFAULT 'link',
    style_variant VARCHAR(64) NOT NULL DEFAULT 'default',
    sort_order INT NOT NULL DEFAULT 0,
    is_enabled TINYINT(1) NOT NULL DEFAULT 1,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_menu_items_menu (menu_id, sort_order),
    CONSTRAINT fk_menu_items_menu FOREIGN KEY (menu_id) REFERENCES navigation_menus(id) ON DELETE CASCADE,
    CONSTRAINT fk_menu_items_parent FOREIGN KEY (parent_id) REFERENCES menu_items(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS website_pages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    slug VARCHAR(191) NOT NULL UNIQUE,
    page_key VARCHAR(128) NULL,
    title VARCHAR(255) NOT NULL,
    subtitle TEXT NOT NULL,
    hero_kicker VARCHAR(255) NOT NULL DEFAULT '',
    status VARCHAR(32) NOT NULL DEFAULT 'published',
    is_system TINYINT(1) NOT NULL DEFAULT 0,
    template VARCHAR(64) NOT NULL DEFAULT 'standard',
    author_id INT NULL,
    published_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_pages_status (status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS page_sections (
    id INT AUTO_INCREMENT PRIMARY KEY,
    page_id INT NOT NULL,
    section_type VARCHAR(64) NOT NULL,
    title VARCHAR(255) NOT NULL DEFAULT '',
    content_json LONGTEXT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_visible TINYINT(1) NOT NULL DEFAULT 1,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_page_sections_page (page_id, sort_order),
    CONSTRAINT fk_page_sections_page FOREIGN KEY (page_id) REFERENCES website_pages(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS blog_categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(128) NOT NULL UNIQUE,
    slug VARCHAR(128) NOT NULL UNIQUE,
    description TEXT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS blog_tags (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(128) NOT NULL UNIQUE,
    slug VARCHAR(128) NOT NULL UNIQUE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS blog_articles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(191) NOT NULL UNIQUE,
    category_id INT NULL,
    excerpt TEXT NOT NULL,
    content_html LONGTEXT NOT NULL,
    featured_image VARCHAR(512) NOT NULL DEFAULT '',
    gallery_json LONGTEXT NOT NULL,
    author_name VARCHAR(191) NOT NULL DEFAULT 'Rejoy Editorial Team',
    author_id INT NULL,
    read_time VARCHAR(64) NOT NULL DEFAULT '5 min read',
    tags_json LONGTEXT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'draft',
    is_featured TINYINT(1) NOT NULL DEFAULT 0,
    published_at DATETIME NULL,
    scheduled_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_blogs_status (status, is_featured),
    CONSTRAINT fk_blog_articles_category FOREIGN KEY (category_id) REFERENCES blog_categories(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS news_articles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(191) NOT NULL UNIQUE,
    category VARCHAR(128) NOT NULL DEFAULT 'Company Announcement',
    short_description TEXT NOT NULL,
    content_html LONGTEXT NOT NULL,
    featured_image VARCHAR(512) NOT NULL DEFAULT '',
    author_name VARCHAR(191) NOT NULL DEFAULT 'Rejoy Solar Press Desk',
    author_id INT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'draft',
    published_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_news_status (status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS media_folders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(191) NOT NULL,
    parent_id INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS media_library (
    id INT AUTO_INCREMENT PRIMARY KEY,
    folder_id INT NULL,
    filename VARCHAR(255) NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(128) NOT NULL,
    media_type VARCHAR(32) NOT NULL DEFAULT 'image',
    url VARCHAR(512) NOT NULL,
    webp_url VARCHAR(512) NULL,
    file_size BIGINT NOT NULL DEFAULT 0,
    width INT NULL,
    height INT NULL,
    alt_text VARCHAR(512) NOT NULL DEFAULT '',
    title VARCHAR(512) NOT NULL DEFAULT '',
    description TEXT NOT NULL,
    uploaded_by INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_media_folder FOREIGN KEY (folder_id) REFERENCES media_folders(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS website_settings (
    \`key\` VARCHAR(128) PRIMARY KEY,
    value_json LONGTEXT NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS seo_metadata (
    id INT AUTO_INCREMENT PRIMARY KEY,
    entity_type VARCHAR(32) NOT NULL,
    entity_id INT NOT NULL,
    slug VARCHAR(191) NOT NULL DEFAULT '',
    seo_title VARCHAR(512) NOT NULL DEFAULT '',
    meta_description TEXT NOT NULL,
    focus_keywords TEXT NOT NULL,
    canonical_url VARCHAR(512) NOT NULL DEFAULT '',
    og_title VARCHAR(512) NOT NULL DEFAULT '',
    og_description TEXT NOT NULL,
    og_image VARCHAR(512) NOT NULL DEFAULT '',
    robots VARCHAR(128) NOT NULL DEFAULT 'index, follow',
    schema_type VARCHAR(64) NOT NULL DEFAULT 'Organization',
    schema_json LONGTEXT NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_seo_entity (entity_type, entity_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS content_revisions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    entity_type VARCHAR(32) NOT NULL,
    entity_id INT NOT NULL,
    version_number INT NOT NULL,
    snapshot_json LONGTEXT NOT NULL,
    change_summary VARCHAR(512) NOT NULL DEFAULT '',
    author_id INT NULL,
    author_name VARCHAR(191) NOT NULL DEFAULT 'Admin',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_rev_entity (entity_type, entity_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS activity_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NULL,
    user_name VARCHAR(191) NOT NULL DEFAULT 'System',
    user_role VARCHAR(64) NOT NULL DEFAULT 'system',
    action VARCHAR(64) NOT NULL,
    entity_type VARCHAR(64) NOT NULL,
    entity_id VARCHAR(128) NOT NULL DEFAULT '',
    details TEXT NOT NULL,
    ip_address VARCHAR(128) NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_activity_created (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS slug_redirects (
    id INT AUTO_INCREMENT PRIMARY KEY,
    old_slug VARCHAR(191) NOT NULL UNIQUE,
    new_slug VARCHAR(255) NOT NULL,
    status_code INT NOT NULL DEFAULT 301,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS contact_leads (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(191) NOT NULL,
    email VARCHAR(191) NOT NULL,
    phone VARCHAR(64) NOT NULL,
    city VARCHAR(128) NOT NULL DEFAULT '',
    service_type VARCHAR(191) NOT NULL DEFAULT '',
    property_type VARCHAR(64) NOT NULL DEFAULT 'Residential',
    message TEXT NOT NULL,
    source VARCHAR(64) NOT NULL DEFAULT 'website',
    status VARCHAR(32) NOT NULL DEFAULT 'new',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS email_settings (
    id INT NOT NULL AUTO_INCREMENT,
    provider VARCHAR(64) NOT NULL DEFAULT 'Gmail',
    app_name VARCHAR(191) NOT NULL DEFAULT 'Rejoy Solar Power',
    smtp_host VARCHAR(255) NOT NULL DEFAULT 'smtp.gmail.com',
    smtp_port INT NOT NULL DEFAULT 587,
    smtp_secure TINYINT(1) NOT NULL DEFAULT 0,
    smtp_username VARCHAR(255) NOT NULL DEFAULT '',
    smtp_password_encrypted TEXT NULL,
    sender_name VARCHAR(191) NOT NULL DEFAULT 'Rejoy Solar Power',
    sender_email VARCHAR(255) NOT NULL DEFAULT '',
    is_enabled TINYINT(1) NOT NULL DEFAULT 0,
    last_test_status VARCHAR(32) NULL,
    last_test_error TEXT NULL,
    last_tested_at DATETIME NULL,
    last_successful_test_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export async function runMysqlSchemaMigrations(): Promise<void> {
  const conn = await getDbPool().getConnection();
  try {
    await conn.query("SELECT 1");
    const migrationsDir = resolveMigrationsDir();
    if (fs.existsSync(migrationsDir)) {
      await applySqlMigrationsFromDirectory(conn, migrationsDir);
    } else {
      for (const stmt of MYSQL_SCHEMA_STATEMENTS) {
        await conn.query(stmt);
      }
      await ensureLegacySchemaColumns(conn);
      await conn.execute(
        "INSERT IGNORE INTO schema_migrations (id) VALUES (?)",
        ["001_initial_cms_schema"]
      );
    }
  } finally {
    conn.release();
  }
}

export async function initDatabase(options?: { skipAutoMigrate?: boolean }): Promise<boolean> {
  const cfg = getMysqlConfig();
  if (!cfg.configured) {
    dbConnected = false;
    dbErrorCode = "DB_ENV_MISSING";
    dbLastError = "Missing DB_HOST, DB_NAME, DB_USER, or DB_PASSWORD environment variables.";
    console.log(`[MySQL] ${dbLastError}`);
    return false;
  }

  try {
    await runMysqlSchemaMigrations();

    if (!options?.skipAutoMigrate && process.env.AUTO_MIGRATE_SQLITE !== "false") {
      try {
        const { autoMigrateFromSqliteIfNeeded } = await import("./migrateSqliteToMysql.js");
        await autoMigrateFromSqliteIfNeeded();
      } catch (sqliteErr: any) {
        console.warn("[MySQL] Legacy SQLite auto-migration skipped:", sqliteErr?.message || sqliteErr);
      }
    }

    await seedInitialData();
    dbConnected = true;
    dbErrorCode = null;
    dbLastError = null;
    console.log("[MySQL] Connected cleanly and schema verified.");
    return true;
  } catch (err: any) {
    dbConnected = false;
    const code = String(err?.code || "DB_CONNECT_ERROR");
    dbErrorCode = code;
    const rawMsg = String(err?.message || "Failed to connect to MySQL database.")
      .replace(/'[^']*'@'[^']*'/g, "'***'@'***'");
    const isLocalHostRefused =
      (cfg.host === "127.0.0.1" || cfg.host.toLowerCase() === "localhost") &&
      (code.includes("ECONNREFUSED") || rawMsg.includes("ECONNREFUSED"));
    dbLastError = isLocalHostRefused
      ? `MySQL connection refused (${code}). Verify DB_HOST/DB_PORT and Remote MySQL permissions.`
      : `MySQL connection failed (${code}). Verify DB_* environment variables and database availability.`;

    const isProdRuntime =
      process.env.NODE_ENV === "production" ||
      (typeof __filename !== "undefined" && __filename.endsWith(".cjs")) ||
      path.basename(process.argv[1] || "").endsWith(".cjs");

    if (!isProdRuntime && isLocalHostRefused) {
      console.warn(
        `[MySQL] Local MySQL unavailable (${code}) in development mode. Public defaults remain active; CMS admin/writes require MySQL.`
      );
    } else {
      console.error(`[MySQL] Initialization failed (${code}). Public defaults remain active; CMS admin/writes require MySQL.`);
    }
    return false;
  }
}

export async function seedInitialData(): Promise<void> {
  // 1. Seed Roles
  const rolesCountRow = await queryOne<{ c: number }>("SELECT COUNT(*) as c FROM roles");
  if ((rolesCountRow?.c || 0) === 0) {
    await execute(
      "INSERT INTO roles (name, label, permissions_json) VALUES (?, ?, ?)",
      ["super_admin", "Super Admin", JSON.stringify(["*"])]
    );
    await execute(
      "INSERT INTO roles (name, label, permissions_json) VALUES (?, ?, ?)",
      [
        "editor",
        "Editor",
        JSON.stringify([
          "dashboard:read",
          "pages:write",
          "blogs:write",
          "news:write",
          "about:write",
          "media:write",
          "seo:write",
        ]),
      ]
    );
  }

  // 2. Seed Navigation Menus (preserving exact existing header)
  const menuCountRow = await queryOne<{ c: number }>("SELECT COUNT(*) as c FROM navigation_menus");
  if ((menuCountRow?.c || 0) === 0) {
    const headerRes = await execute(
      "INSERT INTO navigation_menus (location, name) VALUES (?, ?)",
      ["header", "Main Header Navigation"]
    );
    const headerMenuId = Number(headerRes.insertId);

    const insertMenuItemSql = `
      INSERT INTO menu_items (menu_id, parent_id, label, url, page_key, target, item_type, style_variant, sort_order, is_enabled)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    await execute(insertMenuItemSql, [headerMenuId, null, "Home", "/", "home", "_self", "link", "default", 1, 1]);
    await execute(insertMenuItemSql, [headerMenuId, null, "About Us", "/about", "about", "_self", "link", "default", 2, 1]);

    const solutionsRes = await execute(insertMenuItemSql, [
      headerMenuId,
      null,
      "Solutions & Services",
      "/residential",
      "residential",
      "_self",
      "dropdown",
      "default",
      3,
      1,
    ]);
    const solutionsId = Number(solutionsRes.insertId);
    await execute(insertMenuItemSql, [headerMenuId, solutionsId, "Residential Solar", "/residential", "residential", "_self", "link", "default", 1, 1]);
    await execute(insertMenuItemSql, [headerMenuId, solutionsId, "Commercial Solar", "/commercial", "commercial", "_self", "link", "default", 2, 1]);
    await execute(insertMenuItemSql, [headerMenuId, solutionsId, "Industrial Solar", "/industrial", "industrial", "_self", "link", "default", 3, 1]);
    await execute(insertMenuItemSql, [headerMenuId, solutionsId, "Solar EPC & Battery", "/solar-epc", "solar-epc", "_self", "link", "default", 4, 1]);
    await execute(insertMenuItemSql, [headerMenuId, solutionsId, "PM Surya Ghar Subsidy", "/subsidy", "subsidy", "_self", "link", "default", 5, 1]);

    await execute(insertMenuItemSql, [headerMenuId, null, "Solar Calculator", "/calculator", "calculator", "_self", "link", "default", 4, 1]);
    await execute(insertMenuItemSql, [headerMenuId, null, "Projects", "/projects", "projects", "_self", "link", "default", 5, 1]);
    await execute(insertMenuItemSql, [headerMenuId, null, "News", "/news", "news", "_self", "link", "default", 6, 1]);
    await execute(insertMenuItemSql, [headerMenuId, null, "Contact", "/contact", "contact", "_self", "link", "default", 7, 1]);

    await execute(insertMenuItemSql, [headerMenuId, null, "Login", "https://erp.rejoysolarpower.com/", null, "_self", "cta", "primary", 8, 1]);
    await execute(insertMenuItemSql, [headerMenuId, null, "Call Now", "tel:+919770577527", null, "_self", "cta", "outline", 9, 1]);
    await execute(insertMenuItemSql, [
      headerMenuId,
      null,
      "WhatsApp",
      "https://wa.me/919770577527?text=Hello%20Rejoy%20Solar!%20I%20would%20like%20a%20free%20solar%20consultation.",
      null,
      "_blank",
      "cta",
      "whatsapp",
      10,
      1,
    ]);
  }

  // 3. Seed Website Settings (Company Info, Footer Config, About Content)
  const settingsCountRow = await queryOne<{ c: number }>("SELECT COUNT(*) as c FROM website_settings");
  if ((settingsCountRow?.c || 0) === 0) {
    await execute(
      "INSERT INTO website_settings (`key`, value_json) VALUES (?, ?)",
      [
        "company_info",
        JSON.stringify({
          name: "Rejoy Solar Power",
          legalName: "Rejoy Solar Power Private Limited",
          tagline: "Chhattisgarh's Premier CREDA Approved Solar EPC Company",
          logoUrl: "https://erp.rejoysolarpower.com/logo-dark.png",
          faviconUrl: "https://erp.rejoysolarpower.com/logo-dark.png",
          phone: "+91 97705 77527",
          phoneSecondary: "+91 97705 77527",
          whatsapp: "+91 97705 77527",
          email: "info@rejoysolarpower.in",
          emailSecondary: "support@rejoysolarpower.in",
          address: "Pragati Nagar, Near Samaira Inn, Risali, Bhilai, Chhattisgarh 490006",
          city: "Bhilai",
          state: "Chhattisgarh",
          pincode: "490006",
          businessHours: "Monday - Saturday: 9:00 AM – 7:00 PM",
          contactRecipientEmail: "info@rejoysolarpower.in",
          globalCtaText: "Schedule Free Site Survey",
          globalCtaUrl: "/contact",
          socialLinks: {
            facebook: "https://www.facebook.com/",
            instagram: "https://www.instagram.com/",
            linkedin: "https://www.linkedin.com/",
            youtube: "https://www.youtube.com/",
            twitter: "https://x.com/",
          },
        }),
      ]
    );

    await execute(
      "INSERT INTO website_settings (`key`, value_json) VALUES (?, ?)",
      [
        "footer_config",
        JSON.stringify({
          companyIntro:
            "Empowering residential homes, commercial estates, and megawatt industrial plants with smart solar technology, tier-1 hardware, and 25-year performance security.",
          footerLogoUrl: "https://erp.rejoysolarpower.com/logo-dark.png",
          badgeText: "CREDA Approved Solar EPC",
          isoText: "ISO 9001:2025 Certified Solar EPC",
          copyrightText: "Rejoy Solar Power. All rights reserved.",
          privacyLabel: "Privacy Policy",
          privacyUrl: "/privacy",
          termsLabel: "Terms & Conditions",
          termsUrl: "/terms",
          ctaTitle: "Free Site Assessment",
          ctaButtonText: "Schedule Free Site Survey",
          ctaButtonUrl: "/contact",
          newsletterEnabled: true,
          newsletterTitle: "Clean Energy Insights",
          newsletterDescription:
            "Subscribe to our monthly newsletter for government subsidy updates, solar tech breakthroughs, and tariff forecasts.",
          sections: [
            {
              id: "services",
              title: "Solar Solutions & Services",
              accentColor: "#FDB813",
              links: [
                { id: "s1", label: "On-Grid Solar System", url: "/residential", pageKey: "residential", target: "_self" },
                { id: "s2", label: "Off-Grid Solar System", url: "/solar-epc", pageKey: "solar-epc", target: "_self" },
                { id: "s3", label: "Solar Water Heater (ETC/FPC)", url: "/residential", pageKey: "residential", target: "_self" },
                { id: "s4", label: "Rooftop Solar Installation", url: "/residential", pageKey: "residential", target: "_self" },
                { id: "s5", label: "Commercial Solar Plant", url: "/commercial", pageKey: "commercial", target: "_self" },
                { id: "s6", label: "Solar Water Pump (PM KUSUM)", url: "/subsidy", pageKey: "subsidy", target: "_self" },
                { id: "s7", label: "Solar Engineers Working & AMC", url: "/solar-epc", pageKey: "solar-epc", target: "_self" },
              ],
            },
            {
              id: "quick",
              title: "Quick Navigation & SEO",
              accentColor: "#2ECC71",
              links: [
                { id: "q1", label: "About Our Company", url: "/about", pageKey: "about", target: "_self" },
                { id: "q2", label: "Chhattisgarh City Locations (Bhilai, Raipur, Durg...)", url: "/locations", pageKey: "locations", target: "_self", highlight: true },
                { id: "q3", label: "Solar Savings Calculator", url: "/calculator", pageKey: "calculator", target: "_self" },
                { id: "q4", label: "Government Subsidy Checker", url: "/subsidy", pageKey: "subsidy", target: "_self" },
                { id: "q5", label: "Blog & Clean Energy News", url: "/blog", pageKey: "blog", target: "_self" },
                { id: "q6", label: "Company News & Updates", url: "/news", pageKey: "news", target: "_self" },
                { id: "q7", label: "HTML Sitemap & Directory", url: "/sitemap", pageKey: "sitemap", target: "_self" },
                { id: "q8", label: "AI & LLM Knowledge Base (llms.txt)", url: "/llms", pageKey: "llms", target: "_self" },
                { id: "q9", label: "Client Portal & Tracker", url: "https://erp.rejoysolarpower.com/", target: "_blank", highlight: true },
                { id: "q10", label: "Privacy Policy & Compliance", url: "/privacy", pageKey: "privacy", target: "_self" },
                { id: "q11", label: "Terms & Conditions", url: "/terms", pageKey: "terms", target: "_self" },
              ],
            },
          ],
        }),
      ]
    );

    await execute(
      "INSERT INTO website_settings (`key`, value_json) VALUES (?, ?)",
      [
        "about_content",
        JSON.stringify({
          heroKicker: "Engineering Clean Energy Standards",
          heroTitle: "About Rejoy Solar Power Private Ltd",
          heroSubtitle:
            "A pioneering EPC (Engineering, Procurement, and Construction) company dedicated to transforming the energy landscape with innovative and sustainable solar solutions.",
          companyIntroTitle: "Transforming Energy for a Greener & Sustainable Future",
          companyIntroBody:
            "Rejoy Solar Power Private Ltd is a pioneering EPC (Engineering, Procurement, and Construction) company dedicated to transforming the energy landscape with innovative and sustainable solar solutions. We specialize in solar production, installation services, franchise development, and an extensive range of renewable solar products. Our goal is to make clean, renewable energy accessible and affordable, contributing to a greener and more sustainable future.",
          storyTitle: "Our Beginnings",
          storyBody:
            "With the foundation with our first firm Roy Solar Energy, launched in November 2019, just before the pandemic, we faced challenges of COVID-19, which kept us limited dormant until 2021. Post-pandemic, we regained momentum and began executing projects through outsourcing. As we progressed, the team evolved, and by focusing on an approach, the company became capable of installing over 100 kW of rooftop solar systems per month, ensuring efficient and timely project completion.",
          missionTitle: "Our Mission",
          missionBody:
            "To make clean, renewable energy accessible and affordable across India by delivering zero-defect solar engineering and sustainable solar solutions.",
          visionTitle: "Our Vision",
          visionBody:
            "To accelerate Chhattisgarh and Central India's clean energy transition with Tier-1 DCR solar installations, reliable BESS storage, and transparent PM Surya Ghar & CREDA execution.",
          milestones: [
            { year: "2019", title: "Foundation in Chhattisgarh", description: "Launched Roy Solar Energy in Bhilai to deliver residential rooftop solar systems." },
            { year: "2021", title: "Post-Pandemic EPC Expansion", description: "Scaled engineering teams to deliver over 100 kW monthly rooftop solar installations." },
            { year: "2024", title: "CREDA & PM Surya Ghar Empanelment", description: "Registered as an approved EPC vendor processing ₹78,000 residential subsidies & CSPDCL net metering." },
            { year: "2026", title: "100+ MW & 5,000+ Installations", description: "Serving residential, commercial & industrial plants across all 33 districts of Chhattisgarh." },
          ],
          teamMembers: [
            {
              id: "dir-1",
              name: "Abhijeet Roy",
              role: "CEO & MD",
              experience:
                "A commerce graduate with an MBA, Abhijeet also completed a 3-month advanced solar energy training at NISE. He plays a key role in shaping the company's vision and is instrumental in building the company from the ground up, ensuring it remains rooted in innovation and sustainability.",
              photoUrl: "",
              defaultAssetKey: "director_abhijeet",
            },
            {
              id: "dir-2",
              name: "Jyoti Roy Singh",
              role: "CFO & HR Manager",
              experience:
                "With a B.Com degree and certification as a CMA, Jyoti brings a wealth of financial expertise to the company. She has experience managing accounts at Vivo India's Raipur branch and is an expert in Tally. Her dedication ensures that the company maintains strong financial health and an efficient operational backbone.",
              photoUrl: "",
              defaultAssetKey: "director_jyoti",
            },
            {
              id: "dir-3",
              name: "Deepanshu Chandrawanshi",
              role: "Director",
              experience:
                "One of our directors, Deepanshu Chandrawanshi, is a Mechanical Engineer with strong technical expertise and a practical approach to problem-solving. He plays a key role in overseeing project execution and ensuring quality standards are maintained across all installations. His knowledge and leadership contribute significantly to delivering efficient, reliable, and sustainable solar energy solutions.",
              photoUrl: "",
              defaultAssetKey: "director_deepanshu",
            },
          ],
          stats: [
            { value: "100+ MW", label: "Solar Power Installed", sublabel: "Across Chhattisgarh & Central India" },
            { value: "5,000+", label: "Rooftop Solar Systems", sublabel: "Homes, Business & Factories" },
            { value: "₹25 Cr+", label: "Annual Electricity Savings", sublabel: "Delivered to CSPDCL Consumers" },
            { value: "100%", label: "PM Surya Ghar Subsidy Rate", sublabel: "Direct Bank Transfer Up to ₹78,000" },
          ],
          certifications: [
            { title: "CREDA Approved Vendor", issuer: "Chhattisgarh State Renewable Energy Dev Agency", description: "Authorized EPC vendor for state & central subsidized solar installations." },
            { title: "MNRE & PM Surya Ghar Empaneled", issuer: "Ministry of New & Renewable Energy", description: "National portal registered solar vendor for ₹78,000 residential subsidy." },
            { title: "ISO 9001:2025 Certified", issuer: "Quality Management System", description: "Certified engineering, procurement, installation & 24/7 AMC standards." },
          ],
          awards: [
            { year: "2025", title: "Top Regional Rooftop EPC Performer", description: "Recognized for 1,500+ CSPDCL net-metered residential installations across Bhilai, Durg & Raipur." },
            { year: "2024", title: "Excellence in Industrial Solar Commissioning", description: "Delivered sub-3-year ROI megawatt plants for steel and rice mill facilities in Chhattisgarh." },
          ],
          mediaGallery: [],
        }),
      ]
    );
  }

  // 4. Seed Website Pages + SEO Metadata
  const pagesCountRow = await queryOne<{ c: number }>("SELECT COUNT(*) as c FROM website_pages");
  if ((pagesCountRow?.c || 0) === 0) {
    const systemPages: Array<{
      slug: string;
      pageKey: string;
      title: string;
      subtitle: string;
      heroKicker: string;
      seoTitle: string;
      metaDesc: string;
      keywords: string;
      schemaType: string;
      template?: string;
    }> = [
      {
        slug: "/",
        pageKey: "home",
        title: "Rejoy Solar Power | CREDA Approved Solar EPC Company in Chhattisgarh",
        subtitle: "Chhattisgarh's leading CREDA-approved rooftop solar, commercial EPC & PM Surya Ghar subsidy partner.",
        heroKicker: "Chhattisgarh's CREDA Approved Solar EPC Provider",
        seoTitle: "Rejoy Solar Power | Best CREDA Approved Solar Rooftop Company in Chhattisgarh (Bhilai, Raipur, Durg)",
        metaDesc: "Rejoy Solar Power is Chhattisgarh's top CREDA-approved solar EPC company in Risali Bhilai. Get PM Surya Ghar ₹78,000 subsidy, CSPDCL net metering & industrial solar plants.",
        keywords: "Rejoy Solar Power, solar company Chhattisgarh, CREDA approved solar vendor, PM Surya Ghar subsidy, Bhilai, Raipur, Durg",
        schemaType: "SolarEnergyContractor",
      },
      {
        slug: "/about",
        pageKey: "about",
        title: "About Rejoy Solar Power Private Ltd",
        subtitle: "Pioneering EPC company transforming Chhattisgarh's clean energy landscape since 2019.",
        heroKicker: "Engineering Clean Energy Standards",
        seoTitle: "About Rejoy Solar Power | CREDA Registered Clean Energy Engineers in Chhattisgarh",
        metaDesc: "Learn about Rejoy Solar Power, Chhattisgarh's trusted solar EPC engineers with 100+ MW installed capacity and CREDA/CSPDCL empanelment.",
        keywords: "About Rejoy Solar Power, Abhijeet Roy, Bhilai solar company, CREDA EPC",
        schemaType: "Organization",
      },
      {
        slug: "/residential",
        pageKey: "residential",
        title: "Residential Rooftop Solar & Water Heating Solutions",
        subtitle: "Slash home electricity bills by up to 90% with ₹78,000 PM Surya Ghar subsidy.",
        heroKicker: "Residential Solar Systems",
        seoTitle: "Residential Rooftop Solar System in Chhattisgarh | PM Surya Ghar ₹78,000 Subsidy",
        metaDesc: "Slash electricity bills by up to 90% in Chhattisgarh with PM Surya Ghar ₹78,000 direct subsidy, CSPDCL net metering, and Tier-1 bifacial solar panels.",
        keywords: "residential solar Chhattisgarh, PM Surya Ghar 78000 subsidy, on-grid solar home Bhilai Raipur",
        schemaType: "Service",
      },
      {
        slug: "/commercial",
        pageKey: "commercial",
        title: "Commercial & Corporate Solar Energy Systems",
        subtitle: "Lower commercial power tariffs and claim 40% accelerated tax depreciation.",
        heroKicker: "Commercial Solar EPC",
        seoTitle: "Commercial Rooftop Solar Panel Installation Chhattisgarh | 40% Depreciation Benefits",
        metaDesc: "Commercial rooftop solar systems for offices, hospitals, and schools in Raipur, Bhilai, and Bilaspur with 40% accelerated tax depreciation.",
        keywords: "commercial solar Chhattisgarh, hospital solar Raipur, 40% accelerated depreciation solar",
        schemaType: "Service",
      },
      {
        slug: "/industrial",
        pageKey: "industrial",
        title: "Industrial Megawatt Solar EPC Plants",
        subtitle: "High-voltage 11kV/33kV captive solar plants with sub-3-year ROI.",
        heroKicker: "Megawatt Industrial Power Plants",
        seoTitle: "Industrial Megawatt Solar EPC Plants Chhattisgarh | Rejoy Solar Power",
        metaDesc: "Turnkey industrial megawatt solar EPC plants in Chhattisgarh for factories, steel plants, and rice mills with sub-3 year ROI.",
        keywords: "industrial solar EPC Chhattisgarh, megawatt solar plant Bhilai Korba Raigarh",
        schemaType: "Service",
      },
      {
        slug: "/solar-epc",
        pageKey: "solar-epc",
        title: "Turnkey Solar EPC, BESS Battery & O&M AMC Services",
        subtitle: "End-to-end engineering, procurement, construction, lithium battery storage & 24/7 maintenance.",
        heroKicker: "Turnkey Solar EPC & O&M",
        seoTitle: "Turnkey Solar EPC, Battery Storage & O&M Services in Bhilai Raipur Chhattisgarh",
        metaDesc: "Turnkey Engineering, Procurement, Construction, lithium battery energy storage (BESS), and 24/7 AMC maintenance across Chhattisgarh.",
        keywords: "solar EPC Chhattisgarh, lithium BESS solar, solar AMC maintenance",
        schemaType: "Service",
      },
      {
        slug: "/calculator",
        pageKey: "calculator",
        title: "Solar Savings, Net Metering & Bank EMI Calculator",
        subtitle: "Calculate recommended kW capacity, CSPDCL bill savings, PM Surya Ghar subsidy & loan EMI.",
        heroKicker: "Interactive Solar ROI Estimator",
        seoTitle: "Solar Calculator Chhattisgarh | Monthly Savings, Net Metering & EMI Estimator",
        metaDesc: "Calculate recommended solar kW size, CSPDCL net metering savings, PM Surya Ghar subsidy, and bank EMI breakdown for Chhattisgarh.",
        keywords: "solar calculator Chhattisgarh, CSPDCL bill savings calculator, solar EMI calculator",
        schemaType: "WebApplication",
      },
      {
        slug: "/subsidy",
        pageKey: "subsidy",
        title: "PM Surya Ghar & CREDA Solar Subsidy Portal",
        subtitle: "Check direct bank subsidy eligibility up to ₹78,000 in Chhattisgarh.",
        heroKicker: "Government Solar Subsidies",
        seoTitle: "PM Surya Ghar & CREDA Solar Subsidy Portal Chhattisgarh | Live Calculator",
        metaDesc: "Check direct PM Surya Ghar Muft Bijli Yojana subsidy eligibility and CREDA application process in Chhattisgarh.",
        keywords: "PM Surya Ghar subsidy Chhattisgarh, CREDA subsidy portal, solar subsidy 78000",
        schemaType: "Service",
      },
      {
        slug: "/projects",
        pageKey: "projects",
        title: "Solar Case Studies & Project Portfolio",
        subtitle: "Explore commissioned residential, commercial & industrial solar plants across Chhattisgarh.",
        heroKicker: "100+ MW Engineering Portfolio",
        seoTitle: "Solar Projects & Case Studies in Chhattisgarh | Bhilai Raipur Bilaspur Korba",
        metaDesc: "Explore completed solar rooftop installations in Bhilai, Durg, Raipur, Bilaspur, Korba, and Rajnandgaon.",
        keywords: "solar projects Chhattisgarh, solar installations Bhilai Raipur Bilaspur",
        schemaType: "CollectionPage",
      },
      {
        slug: "/gallery",
        pageKey: "gallery",
        title: "Solar Engineering Aerial Drone & Site Gallery",
        subtitle: "High-definition photography of completed rooftop and ground-mounted installations.",
        heroKicker: "High-Definition Media Gallery",
        seoTitle: "Solar Installation Drone Photo Gallery | Rejoy Solar Power Chhattisgarh",
        metaDesc: "High-definition aerial drone photography of completed residential and commercial solar rooftops in Chhattisgarh.",
        keywords: "solar installation photos Chhattisgarh, rooftop solar gallery",
        schemaType: "ImageGallery",
      },
      {
        slug: "/blog",
        pageKey: "blog",
        title: "Solar Technology, Subsidies & Energy Blog",
        subtitle: "Expert insights on PM Surya Ghar subsidies, CSPDCL net metering & solar technology.",
        heroKicker: "Clean Energy Knowledge Hub",
        seoTitle: "Chhattisgarh Clean Energy Blog & 2026 PM Surya Ghar Subsidy Guide",
        metaDesc: "Stay updated with CSPDCL electricity tariffs, CREDA solar policy changes, and PM Surya Ghar application tutorials.",
        keywords: "solar blog Chhattisgarh, PM Surya Ghar guide 2026, CSPDCL net metering blog",
        schemaType: "Blog",
      },
      {
        slug: "/news",
        pageKey: "news",
        title: "Company News, Press Releases & Announcements",
        subtitle: "Latest milestones, subsidy camps, CREDA updates, and project launches from Rejoy Solar Power.",
        heroKicker: "Press & Announcements",
        seoTitle: "News & Announcements | Rejoy Solar Power Chhattisgarh",
        metaDesc: "Latest news, CREDA subsidy camps, and clean energy announcements from Rejoy Solar Power Pvt. Ltd. in Chhattisgarh.",
        keywords: "Rejoy Solar Power news, Chhattisgarh solar updates, CREDA solar news",
        schemaType: "CollectionPage",
      },
      {
        slug: "/faq",
        pageKey: "faq",
        title: "Solar Energy Questions & Technical Answers",
        subtitle: "Answers on PM Surya Ghar subsidy, CSPDCL net metering, warranties & solar financing.",
        heroKicker: "Knowledge Base",
        seoTitle: "Chhattisgarh Solar FAQs, CSPDCL Net Metering & CREDA Approvals",
        metaDesc: "Expert answers on solar cost in Chhattisgarh, CSPDCL net meter approval timeline, and 25-year panel performance warranties.",
        keywords: "solar FAQ Chhattisgarh, CSPDCL net metering FAQ, solar panel warranty",
        schemaType: "FAQPage",
      },
      {
        slug: "/contact",
        pageKey: "contact",
        title: "Contact Rejoy Solar Power",
        subtitle: "Book a free rooftop site survey in Bhilai, Raipur, Durg, Bilaspur & across Chhattisgarh.",
        heroKicker: "24/7 Clean Energy Support",
        seoTitle: "Contact Rejoy Solar Power Risali Bhilai | Schedule Free Site Visit in Chhattisgarh",
        metaDesc: "Get in touch with Rejoy Solar engineers in Risali Bhilai. Call +91 97705 77527 or book a free site survey anywhere in Chhattisgarh.",
        keywords: "contact Rejoy Solar Power, solar company Risali Bhilai phone number",
        schemaType: "LocalBusiness",
      },
      {
        slug: "/locations",
        pageKey: "locations",
        title: "Solar Installation Locations Across All 33 Districts of Chhattisgarh",
        subtitle: "Local engineering, CREDA liaisoning & CSPDCL net metering across every district.",
        heroKicker: "Chhattisgarh District Coverage",
        seoTitle: "Solar System Installation Locations in Chhattisgarh | Bhilai, Raipur, Durg, Bilaspur, Korba",
        metaDesc: "Explore solar rooftop installation services in Bhilai, Durg, Raipur, Bilaspur, Korba, Rajnandgaon, Jagdalpur, and Raigarh in Chhattisgarh.",
        keywords: "solar company Raipur, solar Bhilai, solar Durg, solar Bilaspur, solar Korba",
        schemaType: "LocalBusiness",
      },
      {
        slug: "/privacy",
        pageKey: "privacy",
        title: "Privacy Policy & Data Governance",
        subtitle: "How Rejoy Solar Power collects, protects, and uses customer energy survey data.",
        heroKicker: "Data Privacy & Security",
        seoTitle: "Privacy Policy & Data Security | Rejoy Solar Power Chhattisgarh",
        metaDesc: "Privacy policy and data compliance terms for Rejoy Solar Power Pvt. Ltd. Chhattisgarh.",
        keywords: "Rejoy Solar Power privacy policy",
        schemaType: "WebPage",
      },
      {
        slug: "/terms",
        pageKey: "terms",
        title: "Terms & Conditions",
        subtitle: "Engineering service terms, warranty coverage, and subsidy processing guidelines.",
        heroKicker: "Legal & Compliance",
        seoTitle: "Terms & Conditions | Rejoy Solar Power Private Limited",
        metaDesc: "Standard service terms, solar EPC warranties, and PM Surya Ghar subsidy terms for Rejoy Solar Power customers.",
        keywords: "Rejoy Solar Power terms and conditions, solar EPC warranty terms",
        schemaType: "WebPage",
        template: "custom",
      },
      {
        slug: "/sitemap",
        pageKey: "sitemap",
        title: "HTML Sitemap & Navigation Index",
        subtitle: "Complete directory of Rejoy Solar Power pages, calculators & feeds.",
        heroKicker: "Website Structure",
        seoTitle: "Sitemap & Navigation Index | Rejoy Solar Power Chhattisgarh",
        metaDesc: "Full HTML sitemap and page directory for Rejoy Solar Power Pvt. Ltd., Chhattisgarh.",
        keywords: "Rejoy Solar Power sitemap",
        schemaType: "WebPage",
      },
      {
        slug: "/llms",
        pageKey: "llms",
        title: "AI Search Knowledge Index (llms.txt)",
        subtitle: "Generative Engine Optimization manifest for AI search engines.",
        heroKicker: "GEO & AI Index",
        seoTitle: "AI Search Knowledge Index & Generative Engine Optimization (llms.txt) | Rejoy Solar",
        metaDesc: "Generative Engine Optimization (GEO) knowledge manifest and machine-readable llms.txt specs for AI search engines.",
        keywords: "Rejoy Solar llms.txt, Chhattisgarh solar GEO",
        schemaType: "WebPage",
      },
    ];

    for (const pg of systemPages) {
      const res = await execute(
        `INSERT INTO website_pages (slug, page_key, title, subtitle, hero_kicker, status, is_system, template, published_at)
         VALUES (?, ?, ?, ?, ?, 'published', 1, ?, NOW())`,
        [pg.slug, pg.pageKey, pg.title, pg.subtitle, pg.heroKicker, pg.template || "standard"]
      );
      const pageId = Number(res.insertId);

      if (pg.pageKey === "terms") {
        await execute(
          `INSERT INTO page_sections (page_id, section_type, title, content_json, sort_order, is_visible)
           VALUES (?, ?, ?, ?, ?, 1)`,
          [
            pageId,
            "rich_text",
            "Service & EPC Terms",
            JSON.stringify({
              bodyHtml:
                "<h3>1. Solar EPC Engineering & Installation</h3><p>Rejoy Solar Power Private Limited executes residential, commercial, and industrial solar installations in compliance with CREDA, MNRE, and CSPDCL technical guidelines.</p><h3>2. Subsidy & Net Metering Approvals</h3><p>PM Surya Ghar Muft Bijli Yojana subsidy disbursement is subject to National Portal eligibility and verification by DISCOM (CSPDCL) officials. Rejoy Solar Power assists with complete documentation and portal tracking.</p><h3>3. Equipment & Performance Warranties</h3><p>Solar PV modules carry up to 25-year linear performance warranties as per Tier-1 manufacturer terms, and inverters carry standard 5 to 10-year manufacturer warranties.</p>",
            }),
            1,
          ]
        );
      }

      await execute(
        `INSERT IGNORE INTO seo_metadata (entity_type, entity_id, slug, seo_title, meta_description, focus_keywords, canonical_url, og_title, og_description, og_image, robots, schema_type, schema_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'index, follow', ?, '{}')`,
        [
          "page",
          pageId,
          pg.slug,
          pg.seoTitle,
          pg.metaDesc,
          pg.keywords,
          `https://rejoysolarpower.in${pg.slug === "/" ? "/" : pg.slug}`,
          pg.seoTitle,
          pg.metaDesc,
          "https://erp.rejoysolarpower.com/logo-dark.png",
          pg.schemaType,
        ]
      );
    }
  }

  // 5. Seed Blog Categories & Initial Blog Articles
  const catCountRow = await queryOne<{ c: number }>("SELECT COUNT(*) as c FROM blog_categories");
  if ((catCountRow?.c || 0) === 0) {
    const catGov = Number(
      (
        await execute(
          "INSERT INTO blog_categories (name, slug, description) VALUES (?, ?, ?)",
          ["Government Policies", "government-policies", "PM Surya Ghar, CREDA & CSPDCL solar policy updates"]
        )
      ).insertId
    );
    const catTech = Number(
      (
        await execute(
          "INSERT INTO blog_categories (name, slug, description) VALUES (?, ?, ?)",
          ["Technology & Innovation", "technology-innovation", "Bifacial, TopCon & Mono PERC solar module engineering"]
        )
      ).insertId
    );
    const catStorage = Number(
      (
        await execute(
          "INSERT INTO blog_categories (name, slug, description) VALUES (?, ?, ?)",
          ["Energy Storage", "energy-storage", "Lithium LFP battery backup & hybrid inverters"]
        )
      ).insertId
    );

    for (const tag of ["Solar Subsidy", "Net Metering", "PM Surya Ghar", "Bifacial Solar", "LFP Battery", "Chhattisgarh"]) {
      await execute(
        "INSERT IGNORE INTO blog_tags (name, slug) VALUES (?, ?)",
        [tag, tag.toLowerCase().replace(/[^a-z0-9]+/g, "-")]
      );
    }

    const insertBlogSql = `
      INSERT INTO blog_articles (title, slug, category_id, excerpt, content_html, featured_image, gallery_json, author_name, read_time, tags_json, status, is_featured, published_at)
      VALUES (?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, 'published', ?, NOW())
    `;
    const insertSeoSql = `
      INSERT IGNORE INTO seo_metadata (entity_type, entity_id, slug, seo_title, meta_description, focus_keywords, canonical_url, og_title, og_description, og_image, robots, schema_type, schema_json)
      VALUES ('blog', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'index, follow', 'Article', '{}')
    `;

    const b1 = Number(
      (
        await execute(insertBlogSql, [
          "The Complete 2026 Guide to Solar Tax Credits, Government Subsidies, and Net Metering",
          "2026-guide-solar-subsidies-tax-credits",
          catGov,
          "Learn how to claim up to ₹78,000 PM Surya Ghar subsidy, CREDA approvals, and CSPDCL net metering for your residential or commercial solar installation.",
          "<p>Solar energy adoption across Chhattisgarh has accelerated rapidly thanks to the <strong>PM Surya Ghar: Muft Bijli Yojana</strong> and streamlined CSPDCL bi-directional net metering.</p><h3>Direct Bank Subsidy Tiers</h3><ul><li><strong>1 kW System:</strong> ₹30,000 direct subsidy</li><li><strong>2 kW System:</strong> ₹60,000 direct subsidy</li><li><strong>3 kW to 10 kW System:</strong> ₹78,000 maximum subsidy</li></ul><p>For commercial and industrial consumers, businesses can also claim <strong>40% Accelerated Depreciation</strong> under Section 32 of the Income Tax Act, accelerating capital payback to under 3 years.</p>",
          "",
          "Abhijeet Roy, Clean Energy Consultant",
          "6 min read",
          JSON.stringify(["Solar Subsidy", "Net Metering", "PM Surya Ghar", "Chhattisgarh"]),
          1,
        ])
      ).insertId
    );
    await execute(insertSeoSql, [
      b1,
      "/blog/2026-guide-solar-subsidies-tax-credits",
      "The Complete 2026 Guide to Solar Subsidies & Net Metering | Rejoy Solar Power",
      "Learn how to claim ₹78,000 PM Surya Ghar subsidy and CSPDCL net metering in Chhattisgarh.",
      "PM Surya Ghar subsidy, CSPDCL net metering, Chhattisgarh solar guide",
      "https://rejoysolarpower.in/blog/2026-guide-solar-subsidies-tax-credits",
      "The Complete 2026 Guide to Solar Subsidies & Net Metering",
      "Claim up to ₹78,000 PM Surya Ghar subsidy in Chhattisgarh.",
      "https://erp.rejoysolarpower.com/logo-dark.png",
    ]);

    const b2 = Number(
      (
        await execute(insertBlogSql, [
          "Bifacial Solar Panels vs Monofacial Panels: Which Yields Higher ROI for Commercial Rooftops?",
          "bifacial-vs-monofacial-solar-panels-roi",
          catTech,
          "Bifacial solar technology absorbs light from both front and rear surfaces, boosting energy generation by up to 28% on reflective roof surfaces.",
          "<p>When planning a commercial or industrial rooftop solar power plant in Raipur, Bhilai, or Korba, selecting module architecture directly impacts your 25-year levelized cost of energy (LCOE).</p><h3>Why N-Type TopCon Bifacial Modules Win</h3><p>By capturing reflected albedo sunlight off cool white roof coatings or galvanized sheds, bifacial arrays generate 10% to 25% more kWh per square meter compared to traditional monofacial modules.</p>",
          "",
          "Deepanshu Chandrawanshi, Technical Director",
          "8 min read",
          JSON.stringify(["Bifacial Solar", "Commercial ROI", "Chhattisgarh"]),
          0,
        ])
      ).insertId
    );
    await execute(insertSeoSql, [
      b2,
      "/blog/bifacial-vs-monofacial-solar-panels-roi",
      "Bifacial vs Monofacial Solar Panels ROI | Rejoy Solar Power",
      "Compare bifacial vs monofacial solar panels for commercial rooftops in Chhattisgarh.",
      "bifacial solar panels, commercial rooftop ROI",
      "https://rejoysolarpower.in/blog/bifacial-vs-monofacial-solar-panels-roi",
      "Bifacial Solar Panels vs Monofacial Panels ROI",
      "Maximize commercial rooftop yield with N-Type TopCon bifacial solar panels.",
      "https://erp.rejoysolarpower.com/logo-dark.png",
    ]);

    const b3 = Number(
      (
        await execute(insertBlogSql, [
          "How Lithium LFP Smart Battery Storage Enables 24/7 Off-Grid Power & Peak Tariff Shaving",
          "lithium-lfp-battery-storage-guide",
          catStorage,
          "Explore how modern high-voltage LFP batteries integrate with hybrid inverters to protect your property against outages and eliminate peak grid pricing.",
          "<p>Energy storage is no longer just a backup luxury—it is a core pillar of modern smart energy management for homes, clinics, and agricultural estates.</p><h3>Key Advantages of LiFePO4 Chemistry</h3><ul><li>6,000+ deep charge/discharge cycles (10+ years lifespan)</li><li>Zero acid fumes or distilled water maintenance</li><li>Rapid 20ms UPS-grade switchover during grid outages</li></ul>",
          "",
          "Rejoy Engineering Team",
          "5 min read",
          JSON.stringify(["LFP Battery", "Energy Storage", "Off-Grid Solar"]),
          0,
        ])
      ).insertId
    );
    await execute(insertSeoSql, [
      b3,
      "/blog/lithium-lfp-battery-storage-guide",
      "Lithium LFP Smart Battery Storage Guide | Rejoy Solar Power",
      "Discover how Lithium LFP batteries power 24/7 off-grid and hybrid solar systems.",
      "LFP battery storage, hybrid solar inverter Chhattisgarh",
      "https://rejoysolarpower.in/blog/lithium-lfp-battery-storage-guide",
      "Lithium LFP Smart Battery Storage Guide",
      "24/7 off-grid and hybrid solar storage solutions.",
      "https://erp.rejoysolarpower.com/logo-dark.png",
    ]);
  }

  // 6. Seed News & Updates
  const newsCountRow = await queryOne<{ c: number }>("SELECT COUNT(*) as c FROM news_articles");
  if ((newsCountRow?.c || 0) === 0) {
    const insertNewsSql = `
      INSERT INTO news_articles (title, slug, category, short_description, content_html, featured_image, author_name, status, published_at)
      VALUES (?, ?, ?, ?, ?, '', ?, 'published', NOW())
    `;
    const insertNewsSeoSql = `
      INSERT IGNORE INTO seo_metadata (entity_type, entity_id, slug, seo_title, meta_description, focus_keywords, canonical_url, og_title, og_description, og_image, robots, schema_type, schema_json)
      VALUES ('news', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'index, follow', 'NewsArticle', '{}')
    `;

    const n1 = Number(
      (
        await execute(insertNewsSql, [
          "Rejoy Solar Power Crosses 5,000+ Rooftop Solar Installations Across Chhattisgarh",
          "rejoy-solar-crosses-5000-installations-chhattisgarh",
          "Company Milestone",
          "Rejoy Solar Power Pvt. Ltd. celebrates 5,000+ commissioned residential, commercial, and industrial solar plants across Bhilai, Durg, Raipur, and Bilaspur.",
          "<p>Rejoy Solar Power Private Limited has officially surpassed <strong>5,000+ solar installations</strong> and <strong>100+ MW</strong> of clean energy deployed across Chhattisgarh.</p><p>Our Bhilai and Raipur engineering teams continue to lead CREDA and PM Surya Ghar Yojana executions with rapid 5-to-7 day residential commissioning and end-to-end CSPDCL net-metering support.</p>",
          "Rejoy Solar Press Desk",
        ])
      ).insertId
    );
    await execute(insertNewsSeoSql, [
      n1,
      "/news/rejoy-solar-crosses-5000-installations-chhattisgarh",
      "Rejoy Solar Crosses 5,000+ Installations in Chhattisgarh | News",
      "Rejoy Solar Power celebrates 5,000+ rooftop solar installations across Chhattisgarh.",
      "Rejoy Solar Power milestone, 5000 installations Chhattisgarh",
      "https://rejoysolarpower.in/news/rejoy-solar-crosses-5000-installations-chhattisgarh",
      "Rejoy Solar Crosses 5,000+ Rooftop Installations",
      "Over 100+ MW deployed across Chhattisgarh.",
      "https://erp.rejoysolarpower.com/logo-dark.png",
    ]);

    const n2 = Number(
      (
        await execute(insertNewsSql, [
          "Special PM Surya Ghar ₹78,000 Subsidy Awareness Camps in Bhilai, Durg & Raipur",
          "pm-surya-ghar-subsidy-camps-bhilai-durg-raipur",
          "Subsidy Update",
          "Homeowners can get instant portal registration, CSPDCL bill assessment, and SBI Surya Ghar loan pre-approval at our Risali Bhilai office.",
          "<p>To help families across Durg, Bhilai, and Raipur claim the full <strong>₹78,000 PM Surya Ghar subsidy</strong>, Rejoy Solar Power is hosting weekly technical consultation drives at our Risali headquarters.</p><p>Bring your latest CSPDCL electricity bill for a complimentary 3D shadow audit and subsidy filing.</p>",
          "CREDA Liaison Team",
        ])
      ).insertId
    );
    await execute(insertNewsSeoSql, [
      n2,
      "/news/pm-surya-ghar-subsidy-camps-bhilai-durg-raipur",
      "PM Surya Ghar ₹78,000 Subsidy Camps in Bhilai, Durg & Raipur | Rejoy Solar",
      "Claim ₹78,000 PM Surya Ghar subsidy with free CSPDCL assessment in Bhilai & Raipur.",
      "PM Surya Ghar camp Bhilai, Durg solar subsidy",
      "https://rejoysolarpower.in/news/pm-surya-ghar-subsidy-camps-bhilai-durg-raipur",
      "PM Surya Ghar ₹78,000 Subsidy Camps",
      "Instant registration & CSPDCL bill assessment.",
      "https://erp.rejoysolarpower.com/logo-dark.png",
    ]);
  }

  // 7. Seed Media Folders & Initial Logo Entry
  const folderCountRow = await queryOne<{ c: number }>("SELECT COUNT(*) as c FROM media_folders");
  if ((folderCountRow?.c || 0) === 0) {
    const generalId = Number(
      (await execute("INSERT INTO media_folders (name, parent_id) VALUES (?, NULL)", ["General"])).insertId
    );
    await execute("INSERT INTO media_folders (name, parent_id) VALUES (?, NULL)", ["Solar Projects"]);
    await execute("INSERT INTO media_folders (name, parent_id) VALUES (?, NULL)", ["Directors & Team"]);
    await execute("INSERT INTO media_folders (name, parent_id) VALUES (?, NULL)", ["Blog & News"]);

    await execute(
      `INSERT INTO media_library (folder_id, filename, original_name, mime_type, media_type, url, webp_url, file_size, width, height, alt_text, title, description)
       VALUES (?, ?, ?, ?, 'image', ?, NULL, ?, ?, ?, ?, ?, ?)`,
      [
        generalId,
        "logo-dark.png",
        "logo-dark.png",
        "image/png",
        "/logo-dark.png",
        156000,
        1600,
        644,
        "Rejoy Solar Power Official Logo",
        "Rejoy Solar Power Brand Logo",
        "Official primary brand logo stored in public directory.",
      ]
    );
  }
}
