import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";

export interface AppliedMigrationResult {
  id: string;
  status: "applied" | "skipped";
  durationMs: number;
}

export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = "";
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    const next = i + 1 < sql.length ? sql[i + 1] : "";

    if (inLineComment) {
      if (ch === "\n") {
        inLineComment = false;
        current += ch;
      }
      continue;
    }

    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }

    if (!inSingleQuote && !inDoubleQuote && !inBacktick) {
      if (ch === "-" && next === "-" && (i + 2 >= sql.length || /\s/.test(sql[i + 2]))) {
        inLineComment = true;
        i += 1;
        continue;
      }
      if (ch === "#") {
        inLineComment = true;
        continue;
      }
      if (ch === "/" && next === "*") {
        inBlockComment = true;
        i += 1;
        continue;
      }
    }

    if (ch === "'" && !inDoubleQuote && !inBacktick) {
      if (inSingleQuote && next === "\\") {
        // Not an escaped quote here; handled by backslash branch below
      }
      if (inSingleQuote && next === "'") {
        current += "''";
        i += 1;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      current += ch;
      continue;
    }

    if (ch === "\\" && (inSingleQuote || inDoubleQuote)) {
      current += ch;
      if (next) {
        current += next;
        i += 1;
      }
      continue;
    }

    if (ch === '"' && !inSingleQuote && !inBacktick) {
      inDoubleQuote = !inDoubleQuote;
      current += ch;
      continue;
    }

    if (ch === "`" && !inSingleQuote && !inDoubleQuote) {
      inBacktick = !inBacktick;
      current += ch;
      continue;
    }

    if (ch === ";" && !inSingleQuote && !inDoubleQuote && !inBacktick) {
      const trimmed = current.trim();
      if (trimmed) {
        statements.push(trimmed);
      }
      current = "";
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) {
    statements.push(tail);
  }
  return statements;
}

async function columnExists(conn: PoolConnection, tableName: string, columnName: string): Promise<boolean> {
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS c
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?`,
    [tableName, columnName]
  );
  return Number(rows[0]?.c || 0) > 0;
}

async function tableExists(conn: PoolConnection, tableName: string): Promise<boolean> {
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS c
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?`,
    [tableName]
  );
  return Number(rows[0]?.c || 0) > 0;
}

export async function ensureLegacySchemaColumns(conn: PoolConnection): Promise<void> {
  if (await tableExists(conn, "schema_migrations")) {
    if (!(await columnExists(conn, "schema_migrations", "checksum"))) {
      await conn.query("ALTER TABLE `schema_migrations` ADD COLUMN `checksum` VARCHAR(64) NULL AFTER `id`");
    }
    if (!(await columnExists(conn, "schema_migrations", "execution_ms"))) {
      await conn.query("ALTER TABLE `schema_migrations` ADD COLUMN `execution_ms` INT NULL AFTER `checksum`");
    }
    if (!(await columnExists(conn, "schema_migrations", "notes"))) {
      await conn.query("ALTER TABLE `schema_migrations` ADD COLUMN `notes` VARCHAR(255) NULL AFTER `execution_ms`");
    }
  }

  if (await tableExists(conn, "admin_users")) {
    if (!(await columnExists(conn, "admin_users", "must_change_password"))) {
      await conn.query(
        "ALTER TABLE `admin_users` ADD COLUMN `must_change_password` TINYINT(1) NOT NULL DEFAULT 0 AFTER `is_active`"
      );
    }
  }
}

export function resolveMigrationsDir(customDir?: string): string {
  if (customDir) return path.resolve(customDir);
  const entryDir = process.argv[1] ? path.dirname(path.resolve(process.argv[1])) : process.cwd();
  const candidates = [
    path.resolve(process.cwd(), "database", "migrations"),
    path.resolve(entryDir, "database", "migrations"),
    path.resolve(entryDir, "..", "database", "migrations"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return candidates[0];
}

export async function applySqlMigrationsFromDirectory(
  conn: PoolConnection,
  customDir?: string
): Promise<AppliedMigrationResult[]> {
  const dirPath = resolveMigrationsDir(customDir);
  if (!fs.existsSync(dirPath)) {
    return [];
  }

  await conn.query(
    `CREATE TABLE IF NOT EXISTS \`schema_migrations\` (
      \`id\` VARCHAR(64) NOT NULL PRIMARY KEY,
      \`checksum\` VARCHAR(64) NULL,
      \`execution_ms\` INT NULL,
      \`notes\` VARCHAR(255) NULL,
      \`applied_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
  );

  await ensureLegacySchemaColumns(conn);

  const files = fs
    .readdirSync(dirPath)
    .filter((f) => /^\d+_.*\.sql$/i.test(f))
    .sort((a, b) => a.localeCompare(b));

  const results: AppliedMigrationResult[] = [];

  for (const filename of files) {
    const filePath = path.join(dirPath, filename);
    const sqlText = fs.readFileSync(filePath, "utf-8");
    const checksum = crypto.createHash("sha256").update(sqlText, "utf-8").digest("hex");

    const [existingRows] = await conn.query<RowDataPacket[]>(
      "SELECT id, checksum, execution_ms FROM `schema_migrations` WHERE `id` = ?",
      [filename]
    );

    if (existingRows.length > 0) {
      if (!existingRows[0].checksum) {
        await conn.execute(
          "UPDATE `schema_migrations` SET `checksum` = ? WHERE `id` = ? AND `checksum` IS NULL",
          [checksum, filename]
        );
      }
      results.push({ id: filename, status: "skipped", durationMs: 0 });
      continue;
    }

    const start = Date.now();
    const statements = splitSqlStatements(sqlText);
    for (const stmt of statements) {
      await conn.query(stmt);
      if (filename.startsWith("001_")) {
        // Ensure pre-existing legacy tables get upgraded columns right after CREATE TABLE IF NOT EXISTS runs
        await ensureLegacySchemaColumns(conn);
      }
    }
    const durationMs = Math.max(1, Date.now() - start);

    await conn.execute(
      `INSERT INTO \`schema_migrations\` (\`id\`, \`checksum\`, \`execution_ms\`)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE \`checksum\` = VALUES(\`checksum\`), \`execution_ms\` = VALUES(\`execution_ms\`)`,
      [filename, checksum, durationMs]
    );

    results.push({ id: filename, status: "applied", durationMs });
  }

  return results;
}
