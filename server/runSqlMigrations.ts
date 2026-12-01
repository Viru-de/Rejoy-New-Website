import "./env.js";
import { syncEnvAdmin } from "./auth.js";
import { closeDbPool, getDbPool, getMysqlConfig, queryOne, seedInitialData, setDbReady } from "./db.js";
import { applySqlMigrationsFromDirectory } from "./sqlMigrations.js";

async function main() {
  const cfg = getMysqlConfig();
  if (!cfg.configured) {
    console.error("[SQL Migrate] Missing DB_HOST, DB_NAME, DB_USER, or DB_PASSWORD environment variables.");
    process.exit(1);
  }

  const pool = getDbPool();
  const conn = await pool.getConnection();
  try {
    console.log(`[SQL Migrate] Connected to ${cfg.host}:${cfg.port}/${cfg.database}`);
    const results = await applySqlMigrationsFromDirectory(conn);
    for (const r of results) {
      console.log(`  - ${r.id}: ${r.status}${r.status === "applied" ? ` (${r.durationMs}ms)` : ""}`);
    }
  } finally {
    conn.release();
  }

  await seedInitialData();
  setDbReady(true);

  const adminProvision = await syncEnvAdmin();
  if (adminProvision.status === "error") {
    throw new Error(`Super Admin provisioning failed: ${adminProvision.reason}`);
  }

  const counts = await Promise.all([
    queryOne<{ c: number }>("SELECT COUNT(*) as c FROM website_pages"),
    queryOne<{ c: number }>("SELECT COUNT(*) as c FROM services"),
    queryOne<{ c: number }>("SELECT COUNT(*) as c FROM district_locations"),
    queryOne<{ c: number }>("SELECT COUNT(*) as c FROM blog_articles"),
    queryOne<{ c: number }>("SELECT COUNT(*) as c FROM news_articles"),
    queryOne<{ c: number }>("SELECT COUNT(*) as c FROM admin_users"),
  ]);
  console.log(
    `[SQL Migrate] Complete. Pages=${counts[0]?.c || 0}, Services=${counts[1]?.c || 0}, Districts=${counts[2]?.c || 0}, Blogs=${counts[3]?.c || 0}, News=${counts[4]?.c || 0}, Admins=${counts[5]?.c || 0}`
  );
  await closeDbPool();
}

main().catch(async (err) => {
  console.error("[SQL Migrate] Failed:", err?.message || err);
  await closeDbPool().catch(() => undefined);
  process.exit(1);
});
