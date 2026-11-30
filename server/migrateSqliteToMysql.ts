import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
dotenv.config();

import {
  BACKUPS_DIR,
  SQLITE_LEGACY_PATH,
  closeDbPool,
  execute,
  getMysqlConfig,
  queryOne,
  runMysqlSchemaMigrations,
  toMysqlDateTime,
  withTransaction,
} from "./db.js";

const SQLITE_MIGRATION_MARKER = "sqlite_migrated_v1";

interface TableMigrationDef {
  table: string;
  autoIncrement: boolean;
  columns: string[];
  dateTimeCols: Set<string>;
  nonNullDateTimeCols?: Set<string>;
  nonNullStringCols?: Set<string>;
}

const TABLE_MIGRATION_DEFS: TableMigrationDef[] = [
  {
    table: "roles",
    autoIncrement: true,
    columns: ["id", "name", "label", "permissions_json"],
    dateTimeCols: new Set(),
    nonNullStringCols: new Set(["name", "label", "permissions_json"]),
  },
  {
    table: "admin_users",
    autoIncrement: true,
    columns: ["id", "name", "email", "password_hash", "role_id", "is_active", "last_login_at", "created_at", "updated_at"],
    dateTimeCols: new Set(["last_login_at", "created_at", "updated_at"]),
    nonNullDateTimeCols: new Set(["created_at", "updated_at"]),
    nonNullStringCols: new Set(["name", "email", "password_hash"]),
  },
  {
    table: "admin_sessions",
    autoIncrement: false,
    columns: ["id", "user_id", "csrf_token", "ip_address", "user_agent", "expires_at", "created_at"],
    dateTimeCols: new Set(["expires_at", "created_at"]),
    nonNullDateTimeCols: new Set(["expires_at", "created_at"]),
    nonNullStringCols: new Set(["id", "csrf_token"]),
  },
  {
    table: "password_resets",
    autoIncrement: true,
    columns: ["id", "user_id", "token_hash", "expires_at", "used_at", "created_at"],
    dateTimeCols: new Set(["expires_at", "used_at", "created_at"]),
    nonNullDateTimeCols: new Set(["expires_at", "created_at"]),
    nonNullStringCols: new Set(["token_hash"]),
  },
  {
    table: "navigation_menus",
    autoIncrement: true,
    columns: ["id", "location", "name", "updated_at"],
    dateTimeCols: new Set(["updated_at"]),
    nonNullDateTimeCols: new Set(["updated_at"]),
    nonNullStringCols: new Set(["location", "name"]),
  },
  {
    table: "menu_items",
    autoIncrement: true,
    columns: [
      "id",
      "menu_id",
      "parent_id",
      "label",
      "url",
      "page_key",
      "target",
      "item_type",
      "style_variant",
      "sort_order",
      "is_enabled",
      "updated_at",
    ],
    dateTimeCols: new Set(["updated_at"]),
    nonNullDateTimeCols: new Set(["updated_at"]),
    nonNullStringCols: new Set(["label", "url", "target", "item_type", "style_variant"]),
  },
  {
    table: "website_pages",
    autoIncrement: true,
    columns: [
      "id",
      "slug",
      "page_key",
      "title",
      "subtitle",
      "hero_kicker",
      "status",
      "is_system",
      "template",
      "author_id",
      "published_at",
      "created_at",
      "updated_at",
    ],
    dateTimeCols: new Set(["published_at", "created_at", "updated_at"]),
    nonNullDateTimeCols: new Set(["created_at", "updated_at"]),
    nonNullStringCols: new Set(["slug", "title", "subtitle", "hero_kicker", "status", "template"]),
  },
  {
    table: "page_sections",
    autoIncrement: true,
    columns: ["id", "page_id", "section_type", "title", "content_json", "sort_order", "is_visible", "updated_at"],
    dateTimeCols: new Set(["updated_at"]),
    nonNullDateTimeCols: new Set(["updated_at"]),
    nonNullStringCols: new Set(["section_type", "title", "content_json"]),
  },
  {
    table: "blog_categories",
    autoIncrement: true,
    columns: ["id", "name", "slug", "description"],
    dateTimeCols: new Set(),
    nonNullStringCols: new Set(["name", "slug", "description"]),
  },
  {
    table: "blog_tags",
    autoIncrement: true,
    columns: ["id", "name", "slug"],
    dateTimeCols: new Set(),
    nonNullStringCols: new Set(["name", "slug"]),
  },
  {
    table: "blog_articles",
    autoIncrement: true,
    columns: [
      "id",
      "title",
      "slug",
      "category_id",
      "excerpt",
      "content_html",
      "featured_image",
      "gallery_json",
      "author_name",
      "author_id",
      "read_time",
      "tags_json",
      "status",
      "is_featured",
      "published_at",
      "scheduled_at",
      "created_at",
      "updated_at",
    ],
    dateTimeCols: new Set(["published_at", "scheduled_at", "created_at", "updated_at"]),
    nonNullDateTimeCols: new Set(["created_at", "updated_at"]),
    nonNullStringCols: new Set([
      "title",
      "slug",
      "excerpt",
      "content_html",
      "featured_image",
      "gallery_json",
      "author_name",
      "read_time",
      "tags_json",
      "status",
    ]),
  },
  {
    table: "news_articles",
    autoIncrement: true,
    columns: [
      "id",
      "title",
      "slug",
      "category",
      "short_description",
      "content_html",
      "featured_image",
      "author_name",
      "author_id",
      "status",
      "published_at",
      "created_at",
      "updated_at",
    ],
    dateTimeCols: new Set(["published_at", "created_at", "updated_at"]),
    nonNullDateTimeCols: new Set(["created_at", "updated_at"]),
    nonNullStringCols: new Set(["title", "slug", "category", "short_description", "content_html", "featured_image", "author_name", "status"]),
  },
  {
    table: "media_folders",
    autoIncrement: true,
    columns: ["id", "name", "parent_id", "created_at"],
    dateTimeCols: new Set(["created_at"]),
    nonNullDateTimeCols: new Set(["created_at"]),
    nonNullStringCols: new Set(["name"]),
  },
  {
    table: "media_library",
    autoIncrement: true,
    columns: [
      "id",
      "folder_id",
      "filename",
      "original_name",
      "mime_type",
      "media_type",
      "url",
      "webp_url",
      "file_size",
      "width",
      "height",
      "alt_text",
      "title",
      "description",
      "uploaded_by",
      "created_at",
      "updated_at",
    ],
    dateTimeCols: new Set(["created_at", "updated_at"]),
    nonNullDateTimeCols: new Set(["created_at", "updated_at"]),
    nonNullStringCols: new Set(["filename", "original_name", "mime_type", "media_type", "url", "alt_text", "title", "description"]),
  },
  {
    table: "website_settings",
    autoIncrement: false,
    columns: ["key", "value_json", "updated_at"],
    dateTimeCols: new Set(["updated_at"]),
    nonNullDateTimeCols: new Set(["updated_at"]),
    nonNullStringCols: new Set(["key", "value_json"]),
  },
  {
    table: "seo_metadata",
    autoIncrement: true,
    columns: [
      "id",
      "entity_type",
      "entity_id",
      "slug",
      "seo_title",
      "meta_description",
      "focus_keywords",
      "canonical_url",
      "og_title",
      "og_description",
      "og_image",
      "robots",
      "schema_type",
      "schema_json",
      "updated_at",
    ],
    dateTimeCols: new Set(["updated_at"]),
    nonNullDateTimeCols: new Set(["updated_at"]),
    nonNullStringCols: new Set([
      "entity_type",
      "slug",
      "seo_title",
      "meta_description",
      "focus_keywords",
      "canonical_url",
      "og_title",
      "og_description",
      "og_image",
      "robots",
      "schema_type",
      "schema_json",
    ]),
  },
  {
    table: "content_revisions",
    autoIncrement: true,
    columns: ["id", "entity_type", "entity_id", "version_number", "snapshot_json", "change_summary", "author_id", "author_name", "created_at"],
    dateTimeCols: new Set(["created_at"]),
    nonNullDateTimeCols: new Set(["created_at"]),
    nonNullStringCols: new Set(["entity_type", "snapshot_json", "change_summary", "author_name"]),
  },
  {
    table: "activity_logs",
    autoIncrement: true,
    columns: ["id", "user_id", "user_name", "user_role", "action", "entity_type", "entity_id", "details", "ip_address", "created_at"],
    dateTimeCols: new Set(["created_at"]),
    nonNullDateTimeCols: new Set(["created_at"]),
    nonNullStringCols: new Set(["user_name", "user_role", "action", "entity_type", "entity_id", "details", "ip_address"]),
  },
  {
    table: "slug_redirects",
    autoIncrement: true,
    columns: ["id", "old_slug", "new_slug", "status_code", "created_at"],
    dateTimeCols: new Set(["created_at"]),
    nonNullDateTimeCols: new Set(["created_at"]),
    nonNullStringCols: new Set(["old_slug", "new_slug"]),
  },
  {
    table: "contact_leads",
    autoIncrement: true,
    columns: ["id", "full_name", "email", "phone", "city", "service_type", "property_type", "message", "source", "status", "created_at"],
    dateTimeCols: new Set(["created_at"]),
    nonNullDateTimeCols: new Set(["created_at"]),
    nonNullStringCols: new Set(["full_name", "email", "phone", "city", "service_type", "property_type", "message", "source", "status"]),
  },
];

export interface MigrationTableReport {
  table: string;
  sqliteRows: number;
  mysqlRows: number;
  migratedRows: number;
  status: "ok" | "mismatch" | "skipped";
}

export interface SqliteToMysqlResult {
  executed: boolean;
  reason: string;
  preMigrationBackupPath: string | null;
  tables: MigrationTableReport[];
  verified: boolean;
}

function formatUtcStamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
}

function backupLegacySqliteFile(sqlitePath: string): string {
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
  const backupName = `rejoy_cms_${formatUtcStamp()}_pre-mysql-migration.db`;
  const backupPath = path.join(BACKUPS_DIR, backupName);
  fs.copyFileSync(sqlitePath, backupPath);
  return backupPath;
}

function normalizeCellValue(def: TableMigrationDef, col: string, raw: unknown): unknown {
  if (def.dateTimeCols.has(col)) {
    const dt = toMysqlDateTime(raw as string | Date | null | undefined);
    if (!dt && def.nonNullDateTimeCols?.has(col)) {
      return toMysqlDateTime(new Date());
    }
    return dt;
  }
  if (def.nonNullStringCols?.has(col)) {
    return raw === null || raw === undefined ? "" : String(raw);
  }
  return raw === undefined ? null : raw;
}

export async function inspectLegacySqliteSummary(): Promise<{
  exists: boolean;
  path: string;
  counts: Record<string, number>;
}> {
  if (!fs.existsSync(SQLITE_LEGACY_PATH)) {
    return { exists: false, path: SQLITE_LEGACY_PATH, counts: {} };
  }
  const { DatabaseSync } = await import("node:sqlite");
  const sqlite = new DatabaseSync(SQLITE_LEGACY_PATH, { readOnly: true });
  try {
    const existingTables = new Set(
      (sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>).map((t) => t.name)
    );
    const counts: Record<string, number> = {};
    for (const def of TABLE_MIGRATION_DEFS) {
      if (!existingTables.has(def.table)) {
        counts[def.table] = 0;
        continue;
      }
      const row = sqlite.prepare(`SELECT COUNT(*) as c FROM ${def.table}`).get() as { c: number };
      counts[def.table] = Number(row?.c || 0);
    }
    return { exists: true, path: SQLITE_LEGACY_PATH, counts };
  } finally {
    sqlite.close();
  }
}

export async function migrateSqliteToMysql(options?: {
  force?: boolean;
  verifyOnly?: boolean;
}): Promise<SqliteToMysqlResult> {
  const cfg = getMysqlConfig();
  if (!cfg.configured) {
    throw new Error("Cannot migrate to MySQL: DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD must be configured.");
  }

  await runMysqlSchemaMigrations();

  if (!fs.existsSync(SQLITE_LEGACY_PATH)) {
    return {
      executed: false,
      reason: `Legacy SQLite database not found at ${SQLITE_LEGACY_PATH}. Skipping migration.`,
      preMigrationBackupPath: null,
      tables: [],
      verified: true,
    };
  }

  const { DatabaseSync } = await import("node:sqlite");
  const sqlite = new DatabaseSync(SQLITE_LEGACY_PATH, { readOnly: true });

  try {
    const sqliteTables = new Set(
      (sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>).map((t) => t.name)
    );

    const migrationRow = await queryOne<{ id: string }>(
      "SELECT id FROM schema_migrations WHERE id = ?",
      [SQLITE_MIGRATION_MARKER]
    );

    const existingPagesRow = await queryOne<{ c: number }>("SELECT COUNT(*) as c FROM website_pages");
    const existingSettingsRow = await queryOne<{ c: number }>("SELECT COUNT(*) as c FROM website_settings");
    const mysqlAlreadyPopulated = (existingPagesRow?.c || 0) > 0 || (existingSettingsRow?.c || 0) > 0;

    let preBackupPath: string | null = null;

    if (!options?.verifyOnly && !options?.force && (migrationRow || mysqlAlreadyPopulated)) {
      const report: MigrationTableReport[] = [];
      for (const def of TABLE_MIGRATION_DEFS) {
        const sqliteCount = sqliteTables.has(def.table)
          ? Number((sqlite.prepare(`SELECT COUNT(*) as c FROM ${def.table}`).get() as { c: number }).c || 0)
          : 0;
        const mysqlRow = await queryOne<{ c: number }>(`SELECT COUNT(*) as c FROM \`${def.table}\``);
        const mysqlCount = Number(mysqlRow?.c || 0);
        report.push({
          table: def.table,
          sqliteRows: sqliteCount,
          mysqlRows: mysqlCount,
          migratedRows: 0,
          status: mysqlCount >= sqliteCount ? "ok" : "skipped",
        });
      }
      return {
        executed: false,
        reason: migrationRow
          ? "SQLite-to-MySQL migration already completed previously."
          : "MySQL database already contains production CMS data; skipping automatic overwrite (use --force to override).",
        preMigrationBackupPath: null,
        tables: report,
        verified: true,
      };
    }

    if (!options?.verifyOnly) {
      // Create a safe copy of the legacy SQLite database before migrating (and NEVER delete SQLITE_LEGACY_PATH)
      preBackupPath = backupLegacySqliteFile(SQLITE_LEGACY_PATH);
    }

    const migratedCounts = new Map<string, number>();

    if (!options?.verifyOnly) {
      await withTransaction(async (conn) => {
        await conn.query("SET FOREIGN_KEY_CHECKS = 0");
        try {
          if (options?.force) {
            for (let i = TABLE_MIGRATION_DEFS.length - 1; i >= 0; i--) {
              await conn.query(`DELETE FROM \`${TABLE_MIGRATION_DEFS[i].table}\``);
            }
          }

          for (const def of TABLE_MIGRATION_DEFS) {
            if (!sqliteTables.has(def.table)) {
              migratedCounts.set(def.table, 0);
              continue;
            }

            const pragmaCols = new Set(
              (sqlite.prepare(`PRAGMA table_info(${def.table})`).all() as Array<{ name: string }>).map((c) => c.name)
            );
            const activeCols = def.columns.filter((c) => pragmaCols.has(c));
            if (activeCols.length === 0) {
              migratedCounts.set(def.table, 0);
              continue;
            }

            const selectSql = `SELECT ${activeCols.map((c) => `"${c}"`).join(", ")} FROM ${def.table}`;
            const rows = sqlite.prepare(selectSql).all() as Array<Record<string, unknown>>;
            if (rows.length === 0) {
              migratedCounts.set(def.table, 0);
              continue;
            }

            const colList = activeCols.map((c) => `\`${c}\``).join(", ");
            const placeholders = activeCols.map(() => "?").join(", ");
            const insertSql = `INSERT IGNORE INTO \`${def.table}\` (${colList}) VALUES (${placeholders})`;

            let inserted = 0;
            for (const row of rows) {
              const vals = activeCols.map((c) => normalizeCellValue(def, c, row[c]));
              const res = await execute(insertSql, vals, conn);
              inserted += res.affectedRows || 0;
            }
            migratedCounts.set(def.table, inserted);
          }

          await conn.execute("INSERT IGNORE INTO schema_migrations (id) VALUES (?)", [SQLITE_MIGRATION_MARKER]);
        } finally {
          await conn.query("SET FOREIGN_KEY_CHECKS = 1");
        }
      });

      // Align AUTO_INCREMENT sequences outside the transaction
      for (const def of TABLE_MIGRATION_DEFS) {
        if (!def.autoIncrement) continue;
        const maxRow = await queryOne<{ m: number | null }>(`SELECT COALESCE(MAX(id), 0) as m FROM \`${def.table}\``);
        const nextId = Number(maxRow?.m || 0) + 1;
        await execute(`ALTER TABLE \`${def.table}\` AUTO_INCREMENT = ${nextId}`);
      }
    }

    // Integrity verification: compare SQLite vs MySQL row counts
    const report: MigrationTableReport[] = [];
    let allMatched = true;
    for (const def of TABLE_MIGRATION_DEFS) {
      const sqliteCount = sqliteTables.has(def.table)
        ? Number((sqlite.prepare(`SELECT COUNT(*) as c FROM ${def.table}`).get() as { c: number }).c || 0)
        : 0;
      const mysqlRow = await queryOne<{ c: number }>(`SELECT COUNT(*) as c FROM \`${def.table}\``);
      const mysqlCount = Number(mysqlRow?.c || 0);
      const status: "ok" | "mismatch" = mysqlCount >= sqliteCount ? "ok" : "mismatch";
      if (status === "mismatch") allMatched = false;

      report.push({
        table: def.table,
        sqliteRows: sqliteCount,
        mysqlRows: mysqlCount,
        migratedRows: migratedCounts.get(def.table) ?? 0,
        status,
      });
    }

    return {
      executed: !options?.verifyOnly,
      reason: options?.verifyOnly
        ? "Verification check completed against MySQL."
        : allMatched
          ? "All SQLite CMS data migrated and verified in MySQL."
          : "Migration finished with row-count mismatches; inspect table report.",
      preMigrationBackupPath: preBackupPath,
      tables: report,
      verified: allMatched,
    };
  } finally {
    sqlite.close();
  }
}

export async function autoMigrateFromSqliteIfNeeded(): Promise<void> {
  if (!fs.existsSync(SQLITE_LEGACY_PATH)) return;
  const result = await migrateSqliteToMysql({ force: false, verifyOnly: false });
  if (result.executed) {
    console.log(
      `[MySQL Migration] Migrated legacy SQLite data into MySQL. Backup created at ${result.preMigrationBackupPath}. Verified=${result.verified}`
    );
  }
}

async function runCli(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const force = args.has("--force");
  const verifyOnly = args.has("--verify-only");
  const inspectOnly = args.has("--inspect-sqlite");

  if (inspectOnly) {
    const info = await inspectLegacySqliteSummary();
    console.log(JSON.stringify(info, null, 2));
    return;
  }

  try {
    const result = await migrateSqliteToMysql({ force, verifyOnly });
    console.log(JSON.stringify(result, null, 2));
    if (!result.verified) {
      process.exitCode = 1;
    }
  } finally {
    await closeDbPool();
  }
}

const invokedScript = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedScript.endsWith("migrateSqliteToMysql.ts") || invokedScript.endsWith("migrateSqliteToMysql.js")) {
  runCli().catch((err) => {
    console.error("[MySQL Migration Error]", err?.message || err);
    process.exit(1);
  });
}
