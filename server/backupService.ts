import fs from "node:fs";
import path from "node:path";
import { BACKUPS_DIR, execute, isDbReady, query, queryOne, toMysqlDateTime, withTransaction } from "./db.js";
import { invalidateCmsCache } from "./cmsService.js";

export interface BackupFileInfo {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  reason: string;
}

interface MysqlJsonSnapshot {
  dialect: "mysql";
  formatVersion: number;
  createdAt: string;
  reason: string;
  tables: Record<string, Array<Record<string, unknown>>>;
}

const REQUIRED_TABLES = [
  "roles",
  "admin_users",
  "website_settings",
  "navigation_menus",
  "menu_items",
  "website_pages",
  "page_sections",
  "blog_categories",
  "blog_tags",
  "blog_articles",
  "news_articles",
  "media_folders",
  "media_library",
  "seo_metadata",
  "slug_redirects",
  "contact_leads",
];

// Order matters for clean deletion/insertion (children first for DELETE, parents first for INSERT)
const RESTORE_TABLE_ORDER: Array<{ table: string; autoIncrement: boolean; dateCols: string[] }> = [
  { table: "roles", autoIncrement: true, dateCols: ["created_at"] },
  { table: "admin_permissions", autoIncrement: true, dateCols: ["created_at"] },
  { table: "admin_role_permissions", autoIncrement: false, dateCols: ["created_at"] },
  { table: "admin_users", autoIncrement: true, dateCols: ["last_login_at", "created_at", "updated_at"] },
  { table: "admin_sessions", autoIncrement: false, dateCols: ["expires_at", "created_at"] },
  { table: "password_resets", autoIncrement: true, dateCols: ["expires_at", "used_at", "created_at"] },
  { table: "activity_logs", autoIncrement: true, dateCols: ["created_at"] },
  { table: "navigation_menus", autoIncrement: true, dateCols: ["updated_at"] },
  { table: "menu_items", autoIncrement: true, dateCols: ["updated_at"] },
  { table: "website_settings", autoIncrement: false, dateCols: ["updated_at"] },
  { table: "website_pages", autoIncrement: true, dateCols: ["published_at", "created_at", "updated_at"] },
  { table: "page_sections", autoIncrement: true, dateCols: ["updated_at"] },
  { table: "blog_categories", autoIncrement: true, dateCols: [] },
  { table: "blog_tags", autoIncrement: true, dateCols: [] },
  { table: "blog_articles", autoIncrement: true, dateCols: ["published_at", "scheduled_at", "created_at", "updated_at"] },
  { table: "blog_post_tags", autoIncrement: false, dateCols: [] },
  { table: "news_articles", autoIncrement: true, dateCols: ["published_at", "created_at", "updated_at"] },
  { table: "content_revisions", autoIncrement: true, dateCols: ["created_at"] },
  { table: "media_folders", autoIncrement: true, dateCols: ["created_at"] },
  { table: "media_library", autoIncrement: true, dateCols: ["created_at", "updated_at"] },
  { table: "seo_metadata", autoIncrement: true, dateCols: ["updated_at"] },
  { table: "slug_redirects", autoIncrement: true, dateCols: ["created_at"] },
  { table: "schema_settings", autoIncrement: true, dateCols: ["updated_at"] },
  { table: "sitemap_settings", autoIncrement: false, dateCols: ["updated_at"] },
  { table: "company_details", autoIncrement: true, dateCols: ["created_at", "updated_at"] },
  { table: "company_statistics", autoIncrement: true, dateCols: ["created_at", "updated_at"] },
  { table: "hero_slides", autoIncrement: true, dateCols: ["created_at", "updated_at"] },
  { table: "services", autoIncrement: true, dateCols: ["created_at", "updated_at"] },
  { table: "team_members", autoIncrement: true, dateCols: ["created_at", "updated_at"] },
  { table: "company_milestones", autoIncrement: true, dateCols: ["created_at", "updated_at"] },
  { table: "projects", autoIncrement: true, dateCols: ["created_at", "updated_at"] },
  { table: "faqs", autoIncrement: true, dateCols: ["created_at", "updated_at"] },
  { table: "solar_subsidy_data", autoIncrement: true, dateCols: ["created_at", "updated_at"] },
  { table: "district_locations", autoIncrement: true, dateCols: ["created_at", "updated_at"] },
  { table: "contact_leads", autoIncrement: true, dateCols: ["created_at"] },
  { table: "solar_recommendations", autoIncrement: true, dateCols: ["created_at"] },
];

function formatTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
}

export function resolveSafeBackupPath(filename: string): string {
  const clean = path.basename(String(filename || "").trim());
  if (!/^[a-zA-Z0-9._-]+\.(json|db)$/.test(clean)) {
    throw new Error("Invalid backup filename.");
  }
  const fullPath = path.resolve(BACKUPS_DIR, clean);
  if (!fullPath.startsWith(BACKUPS_DIR + path.sep)) {
    throw new Error("Invalid backup file path.");
  }
  return fullPath;
}

export async function createDatabaseBackup(
  reason: "manual" | "auto" | "pre-restore" = "manual"
): Promise<BackupFileInfo> {
  if (!isDbReady()) {
    throw new Error("MySQL database is not connected.");
  }
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
  const safeReason = reason.replace(/[^a-z0-9-]/gi, "");
  const suffix = Math.random().toString(36).slice(2, 6);
  const filename = `rejoy_cms_${formatTimestamp()}_${safeReason}_${suffix}.json`;
  const targetPath = resolveSafeBackupPath(filename);

  const tables: Record<string, Array<Record<string, unknown>>> = {};
  for (const def of RESTORE_TABLE_ORDER) {
    const rows = await query<Record<string, unknown>>(`SELECT * FROM \`${def.table}\``);
    tables[def.table] = rows;
  }

  const snapshot: MysqlJsonSnapshot = {
    dialect: "mysql",
    formatVersion: 1,
    createdAt: new Date().toISOString(),
    reason: safeReason,
    tables,
  };

  fs.writeFileSync(targetPath, JSON.stringify(snapshot, null, 2), "utf-8");
  const stat = fs.statSync(targetPath);

  if (reason === "auto") {
    pruneOldAutoBackups(14);
  }

  return {
    filename,
    sizeBytes: stat.size,
    createdAt: stat.mtime.toISOString(),
    reason: safeReason,
  };
}

function pruneOldAutoBackups(keepCount: number): void {
  try {
    const autoFiles = listDatabaseBackups().filter((b) => b.reason === "auto" && b.filename.endsWith(".json"));
    if (autoFiles.length <= keepCount) return;
    for (const old of autoFiles.slice(keepCount)) {
      try {
        fs.unlinkSync(resolveSafeBackupPath(old.filename));
      } catch {
        // ignore cleanup error
      }
    }
  } catch {
    // ignore
  }
}

export function listDatabaseBackups(): BackupFileInfo[] {
  if (!fs.existsSync(BACKUPS_DIR)) return [];
  const entries = fs.readdirSync(BACKUPS_DIR);
  const items: BackupFileInfo[] = [];
  for (const name of entries) {
    if (!name.endsWith(".json") && !name.endsWith(".db")) continue;
    try {
      const fullPath = resolveSafeBackupPath(name);
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) continue;
      let reason = "manual";
      if (name.includes("_auto_")) reason = "auto";
      else if (name.includes("_pre-restore_")) reason = "pre-restore";
      else if (name.includes("_pre-mysql-migration")) reason = "sqlite-archive";
      items.push({
        filename: name,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
        reason,
      });
    } catch {
      // skip invalid entries
    }
  }
  return items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function validateBackupFile(filePath: string): { valid: boolean; error?: string; snapshot?: MysqlJsonSnapshot } {
  try {
    if (!filePath.endsWith(".json")) {
      return {
        valid: false,
        error: "MySQL restore requires a .json CMS snapshot file. Legacy .db files are preserved as read-only SQLite archives.",
      };
    }
    const raw = fs.readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw) as MysqlJsonSnapshot;
    if (!parsed || parsed.dialect !== "mysql" || !parsed.tables || typeof parsed.tables !== "object") {
      return { valid: false, error: "Invalid MySQL backup snapshot format." };
    }
    for (const reqTable of REQUIRED_TABLES) {
      if (!Array.isArray(parsed.tables[reqTable])) {
        return { valid: false, error: `Invalid backup snapshot: missing required CMS table "${reqTable}".` };
      }
    }
    return { valid: true, snapshot: parsed };
  } catch (err: any) {
    return { valid: false, error: `Not a valid JSON CMS backup file: ${err?.message || "parse error"}` };
  }
}

export async function restoreDatabaseFromFile(
  sourceFilePath: string,
  preserveSessionId?: string
): Promise<{ safetyBackup: BackupFileInfo }> {
  const check = validateBackupFile(sourceFilePath);
  if (!check.valid || !check.snapshot) {
    throw new Error(check.error || "Invalid backup file.");
  }
  const snapshot = check.snapshot;

  // Always create a pre-restore safety snapshot before modifying live production data
  const safetyBackup = await createDatabaseBackup("pre-restore");

  // Preserve current admin session row in memory so the active Super Admin isn't unexpectedly locked out
  let activeSessionRow: Record<string, unknown> | undefined;
  if (preserveSessionId) {
    activeSessionRow = await queryOne<Record<string, unknown>>(
      "SELECT * FROM admin_sessions WHERE id = ?",
      [preserveSessionId]
    );
  }

  await withTransaction(async (conn) => {
    await conn.query("SET FOREIGN_KEY_CHECKS = 0");
    try {
      for (let i = RESTORE_TABLE_ORDER.length - 1; i >= 0; i--) {
        const def = RESTORE_TABLE_ORDER[i];
        await conn.query(`DELETE FROM \`${def.table}\``);
      }

      for (const def of RESTORE_TABLE_ORDER) {
        const rows = snapshot.tables[def.table];
        if (!Array.isArray(rows) || rows.length === 0) continue;

        const colsInfo = await query<{ Field: string }>(`SHOW COLUMNS FROM \`${def.table}\``, [], conn);
        const validCols = new Set(colsInfo.map((c) => c.Field));
        const dateSet = new Set(def.dateCols);

        for (const row of rows) {
          const cols = Object.keys(row).filter((k) => validCols.has(k));
          if (cols.length === 0) continue;
          const colList = cols.map((c) => `\`${c}\``).join(", ");
          const placeholders = cols.map(() => "?").join(", ");
          const values = cols.map((c) => {
            const val = row[c];
            if (dateSet.has(c)) {
              return val ? toMysqlDateTime(val as string | Date) : null;
            }
            return val === undefined ? null : val;
          });
          await execute(`INSERT INTO \`${def.table}\` (${colList}) VALUES (${placeholders})`, values, conn);
        }
      }

      if (activeSessionRow) {
        const userStillExists = await queryOne<{ id: number }>(
          "SELECT id FROM admin_users WHERE id = ? AND is_active = 1",
          [activeSessionRow.user_id],
          conn
        );
        if (userStillExists) {
          await execute(
            `INSERT INTO admin_sessions (id, user_id, csrf_token, ip_address, user_agent, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               user_id = VALUES(user_id),
               csrf_token = VALUES(csrf_token),
               ip_address = VALUES(ip_address),
               user_agent = VALUES(user_agent),
               expires_at = VALUES(expires_at)`,
            [
              activeSessionRow.id,
              activeSessionRow.user_id,
              activeSessionRow.csrf_token,
              activeSessionRow.ip_address ?? null,
              activeSessionRow.user_agent ?? null,
              toMysqlDateTime(activeSessionRow.expires_at as string | Date),
              toMysqlDateTime(activeSessionRow.created_at as string | Date) || toMysqlDateTime(new Date()),
            ],
            conn
          );
        }
      }
    } finally {
      await conn.query("SET FOREIGN_KEY_CHECKS = 1");
    }
  });

  // Realign AUTO_INCREMENT counters safely outside the transaction
  for (const def of RESTORE_TABLE_ORDER) {
    if (!def.autoIncrement) continue;
    const maxRow = await queryOne<{ m: number | null }>(`SELECT COALESCE(MAX(id), 0) as m FROM \`${def.table}\``);
    const nextId = Number(maxRow?.m || 0) + 1;
    await execute(`ALTER TABLE \`${def.table}\` AUTO_INCREMENT = ${nextId}`);
  }

  invalidateCmsCache();
  return { safetyBackup };
}

export function deleteDatabaseBackup(filename: string): void {
  const fullPath = resolveSafeBackupPath(filename);
  if (!fs.existsSync(fullPath)) {
    throw new Error("Backup file not found.");
  }
  fs.unlinkSync(fullPath);
}

let backupIntervalStarted = false;

export async function scheduleAutomaticBackups(): Promise<void> {
  if (backupIntervalStarted || !isDbReady()) return;
  backupIntervalStarted = true;

  try {
    const existing = listDatabaseBackups().filter((b) => b.filename.endsWith(".json"));
    const newest = existing[0];
    const twentyFourHoursMs = 24 * 60 * 60 * 1000;
    if (!newest || Date.now() - new Date(newest.createdAt).getTime() > twentyFourHoursMs) {
      await createDatabaseBackup("auto");
    }
  } catch (err) {
    console.warn("Initial auto-backup skipped:", err);
  }

  const timer = setInterval(() => {
    if (!isDbReady()) return;
    createDatabaseBackup("auto").catch((err) => {
      console.warn("Scheduled auto-backup failed:", err);
    });
  }, 24 * 60 * 60 * 1000);
  timer.unref();
}
