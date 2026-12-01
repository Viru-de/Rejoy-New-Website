import "./env.js";
import readline from "node:readline";
import { getEnvString } from "./env.js";
import { hashPassword, verifyPassword } from "./auth.js";
import { closeDbPool, execute, getMysqlConfig, queryOne, withTransaction } from "./db.js";

function parseCliArgs(argv: string[]): { email?: string; name?: string } {
  const parsed: { email?: string; name?: string } = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--email" && argv[i + 1]) {
      parsed.email = argv[++i];
    } else if (arg.startsWith("--email=")) {
      parsed.email = arg.slice("--email=".length);
    } else if (arg === "--name" && argv[i + 1]) {
      parsed.name = argv[++i];
    } else if (arg.startsWith("--name=")) {
      parsed.name = arg.slice("--name=".length);
    }
  }
  return parsed;
}

async function promptHidden(question: string): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error(
      "Password was not provided in environment (CREATE_ADMIN_PASSWORD / ADMIN_PASSWORD) and stdin is not interactive."
    );
  }
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });
    const stdin = process.stdin;
    const onData = (buf: Buffer) => {
      const ch = buf.toString("utf8");
      if (ch === "\n" || ch === "\r" || ch === "\u0004") {
        stdin.removeListener("data", onData);
      } else {
        // Mask typed characters cleanly without echoing plaintext
        readline.clearLine(process.stdout, 0);
        readline.cursorTo(process.stdout, 0);
        process.stdout.write(question);
      }
    };
    stdin.on("data", onData);
    rl.question(question, (answer) => {
      stdin.removeListener("data", onData);
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    rl.on("error", (err) => {
      stdin.removeListener("data", onData);
      rl.close();
      reject(err);
    });
  });
}

async function main() {
  const cfg = getMysqlConfig();
  if (!cfg.configured) {
    console.error("[Create Super Admin] Missing DB_HOST, DB_NAME, DB_USER, or DB_PASSWORD environment variables.");
    process.exit(1);
  }

  const cli = parseCliArgs(process.argv.slice(2));
  const explicitEmail = (cli.email || getEnvString("CREATE_ADMIN_EMAIL")).trim().toLowerCase();
  const email = (explicitEmail || getEnvString("ADMIN_EMAIL")).trim().toLowerCase();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error(
      "[Create Super Admin] A valid target email is required (--email <email> or CREATE_ADMIN_EMAIL)."
    );
    process.exit(1);
  }

  const name = (cli.name || getEnvString("CREATE_ADMIN_NAME") || "Super Admin").trim();
  if (name.length < 2) {
    console.error("[Create Super Admin] Name must be at least 2 characters.");
    process.exit(1);
  }

  let password = getEnvString("CREATE_ADMIN_PASSWORD");
  if (!password && !explicitEmail) {
    password = getEnvString("ADMIN_PASSWORD");
  }
  if (!password) {
    password = (await promptHidden(`Enter temporary password for ${email}: `)).trim();
  }

  if (!password || password.length < 8) {
    console.error("[Create Super Admin] Password must be at least 8 characters long.");
    process.exit(1);
  }

  // Generate hash using the exact existing scrypt implementation
  const passwordHash = hashPassword(password);
  if (!verifyPassword(password, passwordHash)) {
    console.error("[Create Super Admin] Password hash self-verification failed.");
    process.exit(1);
  }

  const createdUserId = await withTransaction(async (conn) => {
    // 1. Verify role_id = 1 exists (read-only check; never modifies roles)
    const roleRow = await queryOne<{ id: number; name: string; label: string }>(
      "SELECT id, name, label FROM roles WHERE id = ? LIMIT 1",
      [1],
      conn
    );
    if (!roleRow) {
      throw new Error("Role with role_id = 1 does not exist in roles table.");
    }

    // 2. Verify required must_change_password column exists on admin_users
    const colRow = await queryOne<{ c: number }>(
      `SELECT COUNT(*) AS c
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'admin_users'
         AND COLUMN_NAME = 'must_change_password'`,
      [],
      conn
    );
    if (Number(colRow?.c || 0) === 0) {
      throw new Error("Column must_change_password is missing on admin_users. Run database migrations first.");
    }

    // 3. Refuse duplicate email (atomic row lock check; never modifies/deletes existing rows)
    const existing = await queryOne<{ id: number; email: string }>(
      "SELECT id, email FROM admin_users WHERE LOWER(email) = ? LIMIT 1 FOR UPDATE",
      [email],
      conn
    );
    if (existing) {
      throw new Error(`Duplicate email refused: an admin account already exists for ${email} (id=${existing.id}).`);
    }

    // 4. Insert new Super Admin via parameterized SQL
    const insertRes = await execute(
      `INSERT INTO admin_users (name, email, password_hash, role_id, is_active, must_change_password)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name, email, passwordHash, 1, 1, 1],
      conn
    );
    return Number(insertRes.insertId);
  });

  // 5. Verify created account matches the exact login query and verifies with existing verifyPassword()
  const loginCheckRow = await queryOne<{
    id: number;
    name: string;
    email: string;
    password_hash: string;
    role_id: number;
    is_active: number;
    must_change_password: number;
    role_name: string;
    role_label: string;
  }>(
    `SELECT u.id, u.name, u.email, u.password_hash, u.role_id, u.is_active, u.must_change_password,
            r.name AS role_name, r.label AS role_label
     FROM admin_users u
     JOIN roles r ON r.id = u.role_id
     WHERE LOWER(u.email) = ?
     LIMIT 1`,
    [email]
  );

  const authVerified = Boolean(
    loginCheckRow &&
      loginCheckRow.id === createdUserId &&
      loginCheckRow.role_id === 1 &&
      Boolean(loginCheckRow.is_active) &&
      Boolean(loginCheckRow.must_change_password) &&
      verifyPassword(password, loginCheckRow.password_hash)
  );

  if (!authVerified) {
    throw new Error("Post-insert login verification check failed.");
  }

  console.log(
    `[Create Super Admin] Success: id=${loginCheckRow!.id}, email=${loginCheckRow!.email}, role=${loginCheckRow!.role_name} (role_id=${loginCheckRow!.role_id}), is_active=1, must_change_password=1, login_verified=true`
  );
  await closeDbPool();
}

main().catch(async (err: any) => {
  console.error("[Create Super Admin] Aborted:", err?.message || "Unknown error");
  await closeDbPool().catch(() => undefined);
  process.exit(1);
});
