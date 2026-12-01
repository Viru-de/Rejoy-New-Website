import crypto from "node:crypto";
import net from "node:net";
import tls from "node:tls";
import type { Express, NextFunction, Request, RequestHandler, Response } from "express";
import type { PoolConnection } from "mysql2/promise";
import { getEnvBool, getEnvString } from "./env.js";
import { execute, getMysqlConfig, isDbReady, queryOne, toIsoString, toMysqlDateTime, withTransaction } from "./db.js";
import { ensureLegacySchemaColumns } from "./sqlMigrations.js";
import type { AdminRoleName, AdminUser } from "../src/types/cms.js";

export const SESSION_COOKIE_NAME = "rejoy_admin_sid";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const RESET_TTL_MS = 30 * 60 * 1000; // 30 minutes

export interface AuthenticatedRequest extends Request {
  adminUser?: AdminUser;
  adminSession?: {
    id: string;
    csrfToken: string;
  };
}

export function asyncHandler(
  fn: (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<unknown>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req as AuthenticatedRequest, res, next)).catch(next);
  };
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const loginAttempts = new Map<string, RateLimitEntry>();
const MAX_LOGIN_ATTEMPTS = 8;
const RATE_WINDOW_MS = 15 * 60 * 1000;

function getClientIp(req: Request): string {
  const xff = req.headers["x-forwarded-for"];
  if (typeof xff === "string" && xff.trim()) {
    return xff.split(",")[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || "unknown";
}

function checkRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= MAX_LOGIN_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  if (loginAttempts.size > 2000) {
    for (const [k, v] of loginAttempts.entries()) {
      if (now > v.resetAt) loginAttempts.delete(k);
    }
  }
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearRateLimit(key: string): void {
  loginAttempts.delete(key);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith("scrypt:")) {
    return false;
  }
  const parts = storedHash.split(":");
  if (parts.length !== 3) return false;
  const [, salt, hexKey] = parts;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(hexKey, "hex");
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  const proto = req.headers["x-forwarded-proto"];
  if (typeof proto === "string") {
    return proto.split(",")[0].trim().toLowerCase() === "https";
  }
  return Boolean(req.secure);
}

export function setSessionCookie(res: Response, req: Request, sessionId: string): void {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionId)}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

export function clearSessionCookie(res: Response, req: Request): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "Max-Age=0",
  ];
  if (isHttpsRequest(req)) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

export async function logAdminActivity(
  userId: number | null,
  userName: string,
  userRole: string,
  action: string,
  entityType: string,
  entityId: string | number,
  details: string,
  ipAddress = ""
): Promise<void> {
  try {
    if (!isDbReady()) return;
    await execute(
      `INSERT INTO activity_logs (user_id, user_name, user_role, action, entity_type, entity_id, details, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, userName, userRole, action, entityType, String(entityId), details, ipAddress]
    );
  } catch (err) {
    console.warn("Failed to log admin activity:", err);
  }
}

export interface AdminProvisionResult {
  status: "created" | "skipped" | "error";
  reason: string;
  roleId?: number;
}

export async function syncEnvAdmin(): Promise<AdminProvisionResult> {
  const dbCfg = getMysqlConfig();
  if (!dbCfg.configured) {
    console.warn("[CMS Auth] Skipping Super Admin provisioning: MySQL environment variables are not configured.");
    return { status: "skipped", reason: "db_not_configured" };
  }

  const envPassword = getEnvString("ADMIN_PASSWORD");
  if (!envPassword || envPassword === "CHANGE_ME") {
    console.info("[CMS Auth] Skipping automatic Super Admin provisioning: ADMIN_PASSWORD is not configured.");
    return { status: "skipped", reason: "admin_password_unset" };
  }
  if (envPassword.length < 8) {
    console.warn("[CMS Auth] ADMIN_PASSWORD is shorter than 8 characters and was ignored.");
    return { status: "skipped", reason: "admin_password_too_short" };
  }

  const envEmail = getEnvString("ADMIN_EMAIL", "admin@rejoysolarpower.in").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(envEmail)) {
    console.warn("[CMS Auth] ADMIN_EMAIL is invalid and was ignored.");
    return { status: "skipped", reason: "admin_email_invalid" };
  }

  const requirePwChange = getEnvBool("ADMIN_REQUIRE_PASSWORD_CHANGE", false) ? 1 : 0;

  try {
    const result = await withTransaction<AdminProvisionResult>(async (conn) => {
      // Ensure pre-existing admin_users tables have must_change_password before inserting
      await ensureLegacySchemaColumns(conn);

      let roleRow = await queryOne<{ id: number }>(
        "SELECT id FROM roles WHERE name = 'super_admin' LIMIT 1",
        [],
        conn
      );

      if (!roleRow) {
        const idOneRow = await queryOne<{ id: number; name: string }>(
          "SELECT id, name FROM roles WHERE id = 1 LIMIT 1",
          [],
          conn
        );
        if (!idOneRow) {
          await execute(
            "INSERT IGNORE INTO roles (id, name, label, permissions_json) VALUES (1, ?, ?, ?)",
            ["super_admin", "Super Admin", JSON.stringify(["*"])],
            conn
          );
        } else {
          await execute(
            "INSERT IGNORE INTO roles (name, label, permissions_json) VALUES (?, ?, ?)",
            ["super_admin", "Super Admin", JSON.stringify(["*"])],
            conn
          );
        }
        await execute(
          "INSERT IGNORE INTO roles (name, label, permissions_json) VALUES (?, ?, ?)",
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
          ],
          conn
        );
        roleRow = await queryOne<{ id: number }>(
          "SELECT id FROM roles WHERE name = 'super_admin' LIMIT 1",
          [],
          conn
        );
        if (!roleRow) {
          throw new Error("Could not resolve or create 'super_admin' role in roles table.");
        }
        console.info(`[CMS Auth] Seeded missing 'super_admin' role (role_id=${roleRow.id}).`);
      }

      const existingSuperAdmin = await queryOne<{ id: number }>(
        `SELECT u.id
         FROM admin_users u
         JOIN roles r ON r.id = u.role_id
         WHERE r.name = 'super_admin'
         LIMIT 1
         FOR UPDATE`,
        [],
        conn
      );
      if (existingSuperAdmin) {
        return {
          status: "skipped",
          reason: "super_admin_already_exists",
          roleId: roleRow.id,
        };
      }

      const existingByEmail = await queryOne<{ id: number }>(
        "SELECT id FROM admin_users WHERE LOWER(email) = ? LIMIT 1 FOR UPDATE",
        [envEmail],
        conn
      );
      if (existingByEmail) {
        return {
          status: "skipped",
          reason: "email_already_exists",
          roleId: roleRow.id,
        };
      }

      const pwHash = hashPassword(envPassword);
      const insertRes = await execute(
        `INSERT INTO admin_users (name, email, password_hash, role_id, is_active, must_change_password)
         VALUES (?, ?, ?, ?, 1, ?)`,
        ["Super Admin", envEmail, pwHash, roleRow.id, requirePwChange],
        conn
      );

      await execute(
        `INSERT INTO activity_logs (user_id, user_name, user_role, action, entity_type, entity_id, details, ip_address)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          Number(insertRes.insertId) || null,
          "System",
          "system",
          "provision",
          "admin_user",
          String(insertRes.insertId || ""),
          `Initial Super Admin provisioned for ${envEmail} (must_change_password=${Boolean(requirePwChange)})`,
          "127.0.0.1",
        ],
        conn
      );

      return {
        status: "created",
        reason: "provisioned_from_env",
        roleId: roleRow.id,
      };
    });

    if (result.status === "created") {
      console.info(
        `[CMS Auth] Initial Super Admin provisioned for ${envEmail} (role_id=${result.roleId}, must_change_password=${Boolean(requirePwChange)}).`
      );
    } else if (result.reason === "super_admin_already_exists") {
      console.info("[CMS Auth] Super Admin account already exists; skipping provisioning and preserving existing accounts.");
    } else if (result.reason === "email_already_exists") {
      console.info(`[CMS Auth] Admin user for ${envEmail} already exists; skipping provisioning without overwriting.`);
    }

    return result;
  } catch (err: any) {
    if (err?.code === "ER_DUP_ENTRY") {
      console.info("[CMS Auth] Super Admin account already exists (concurrent check); preserving existing account.");
      return { status: "skipped", reason: "super_admin_already_exists" };
    }
    const errCode = err?.code ? ` [${err.code}]` : "";
    const errMsg = err?.sqlMessage || err?.message || "Unknown database error";
    console.error(`[CMS Auth] Super Admin provisioning failed${errCode}: ${errMsg}`);
    return { status: "error", reason: errMsg };
  }
}

async function getNeedsBootstrap(conn?: PoolConnection): Promise<boolean> {
  const envPassword = getEnvString("ADMIN_PASSWORD");
  if (envPassword && envPassword !== "CHANGE_ME" && envPassword.length >= 8) return false;
  const sql = conn
    ? "SELECT COUNT(*) as c FROM admin_users FOR UPDATE"
    : "SELECT COUNT(*) as c FROM admin_users";
  const row = await queryOne<{ c: number }>(sql, [], conn);
  return Number(row?.c || 0) === 0;
}

async function createSessionForUser(
  userId: number,
  req: Request
): Promise<{ sessionId: string; csrfToken: string }> {
  const sessionId = crypto.randomBytes(32).toString("hex");
  const csrfToken = crypto.randomBytes(24).toString("hex");
  const expiresAt = toMysqlDateTime(new Date(Date.now() + SESSION_TTL_MS))!;
  await execute(
    `INSERT INTO admin_sessions (id, user_id, csrf_token, ip_address, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      sessionId,
      userId,
      csrfToken,
      getClientIp(req),
      String(req.headers["user-agent"] || "").slice(0, 255),
      expiresAt,
    ]
  );
  // Cleanup expired sessions opportunistically
  await execute("DELETE FROM admin_sessions WHERE expires_at < NOW()");
  return { sessionId, csrfToken };
}

function mapUserRow(row: any): AdminUser {
  return {
    id: Number(row.id),
    name: String(row.name),
    email: String(row.email),
    role: row.role_name as AdminRoleName,
    roleLabel: String(row.role_label),
    isActive: Boolean(row.is_active),
    mustChangePassword: Boolean(row.must_change_password),
    lastLoginAt: toIsoString(row.last_login_at) || null,
    createdAt: toIsoString(row.created_at),
  };
}

export async function getAuthenticatedSessionFromRequest(req: Request): Promise<{
  user: AdminUser;
  session: { id: string; csrfToken: string };
} | null> {
  if (!isDbReady()) return null;
  const cookies = parseCookies(req);
  const sid = cookies[SESSION_COOKIE_NAME];
  if (!sid) return null;

  const row = await queryOne<any>(
    `SELECT s.id as sid, s.csrf_token, s.expires_at,
            u.id, u.name, u.email, u.is_active, u.must_change_password, u.last_login_at, u.created_at,
            r.name as role_name, r.label as role_label
     FROM admin_sessions s
     JOIN admin_users u ON u.id = s.user_id
     JOIN roles r ON r.id = u.role_id
     WHERE s.id = ?`,
    [sid]
  );

  if (!row) return null;
  const expMs = new Date(toIsoString(row.expires_at) || row.expires_at).getTime();
  if (Number.isNaN(expMs) || expMs < Date.now() || !row.is_active) {
    await execute("DELETE FROM admin_sessions WHERE id = ?", [sid]);
    return null;
  }

  return {
    user: mapUserRow(row),
    session: {
      id: String(row.sid),
      csrfToken: String(row.csrf_token),
    },
  };
}

export const requireAuth: RequestHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authReq = req as AuthenticatedRequest;
    const auth = await getAuthenticatedSessionFromRequest(req);
    if (!auth) {
      res.status(401).json({ error: "Authentication required. Please log in to continue." });
      return;
    }
    authReq.adminUser = auth.user;
    authReq.adminSession = auth.session;
    next();
  } catch (err) {
    next(err);
  }
};

export function requireSuperAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.adminUser || req.adminUser.role !== "super_admin") {
    res.status(403).json({ error: "Forbidden: Super Admin privileges are required for this action." });
    return;
  }
  next();
}

export function verifyCsrfAndOrigin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    next();
    return;
  }

  const origin = req.headers.origin;
  const forwardedHost = req.headers["x-forwarded-host"];
  const host = (typeof forwardedHost === "string" ? forwardedHost.split(",")[0].trim() : req.headers.host) || "";

  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        res.status(403).json({ error: "Cross-origin request rejected." });
        return;
      }
    } catch {
      res.status(403).json({ error: "Invalid request origin." });
      return;
    }
  }

  const headerCsrf = String(req.headers["x-csrf-token"] || "");
  if (!req.adminSession || !headerCsrf || headerCsrf !== req.adminSession.csrfToken) {
    res.status(403).json({ error: "Invalid or missing CSRF token." });
    return;
  }

  next();
}

async function trySendResetEmail(toEmail: string, resetUrl: string): Promise<boolean> {
  const host = (process.env.SMTP_HOST || "").trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = (process.env.SMTP_USER || "").trim();
  const pass = (process.env.SMTP_PASS || "").trim();
  const from = (process.env.SMTP_FROM || user || "no-reply@rejoysolarpower.in").trim();

  if (!host || !user || !pass) {
    return false;
  }

  return new Promise((resolve) => {
    const useTls = port === 465;
    const socket: net.Socket | tls.TLSSocket = useTls
      ? tls.connect({ host, port, rejectUnauthorized: true })
      : net.connect({ host, port });

    let step = 0;
    let buffer = "";
    const authPayload = Buffer.from(`\u0000${user}\u0000${pass}`).toString("base64");
    const mailBody = [
      `From: Rejoy Solar Power CMS <${from}>`,
      `To: <${toEmail}>`,
      "Subject: Rejoy Solar CMS Password Reset Request",
      "Content-Type: text/plain; charset=utf-8",
      "",
      "You requested a password reset for the Rejoy Solar Power Admin Panel.",
      `Open the following link within 30 minutes to reset your password:`,
      resetUrl,
      "",
      "If you did not request this, you can safely ignore this email.",
      ".",
    ].join("\r\n");

    const commands = [
      `EHLO rejoysolarpower.in\r\n`,
      `AUTH PLAIN ${authPayload}\r\n`,
      `MAIL FROM:<${from}>\r\n`,
      `RCPT TO:<${toEmail}>\r\n`,
      `DATA\r\n`,
      `${mailBody}\r\n`,
      `QUIT\r\n`,
    ];

    const cleanup = (ok: boolean) => {
      try {
        socket.destroy();
      } catch {
        // ignore
      }
      resolve(ok);
    };

    socket.setTimeout(6000, () => cleanup(false));
    socket.on("error", () => cleanup(false));
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      if (!buffer.includes("\n")) return;
      const lines = buffer.trim().split(/\r?\n/);
      const last = lines[lines.length - 1];
      if (!/^\d{3}\s/.test(last)) return;
      buffer = "";
      const code = Number(last.slice(0, 3));
      if (code >= 400) {
        cleanup(false);
        return;
      }
      if (step < commands.length) {
        socket.write(commands[step++]);
      } else {
        cleanup(true);
      }
    });
  });
}

export function registerAuthRoutes(app: Express): void {
  // Auth session status & bootstrap check
  app.get(
    "/api/admin/auth/status",
    asyncHandler(async (req, res) => {
      const auth = await getAuthenticatedSessionFromRequest(req);
      if (!auth) {
        const countRow = await queryOne<{ c: number }>("SELECT COUNT(*) as c FROM admin_users");
        if (Number(countRow?.c || 0) === 0 && getEnvString("ADMIN_PASSWORD").length >= 8) {
          await syncEnvAdmin();
        }
        const needsBootstrap = await getNeedsBootstrap();
        res.json({
          authenticated: false,
          needsBootstrap,
          user: null,
          csrfToken: null,
        });
        return;
      }
      res.json({
        authenticated: true,
        needsBootstrap: false,
        user: auth.user,
        csrfToken: auth.session.csrfToken,
      });
    })
  );

  // First-run Super Admin setup (only when no admin exists and valid ADMIN_PASSWORD env is unset)
  app.post(
    "/api/admin/auth/bootstrap",
    asyncHandler(async (req, res) => {
      const name = String(req.body?.name || "").trim();
      const email = String(req.body?.email || "").trim().toLowerCase();
      const password = String(req.body?.password || "");

      if (!name || name.length < 2) {
        res.status(400).json({ error: "Full name is required." });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: "Valid email address is required." });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: "Password must be at least 8 characters long." });
        return;
      }

      const roleRow = await queryOne<{ id: number; name: AdminRoleName; label: string }>(
        "SELECT id, name, label FROM roles WHERE name = 'super_admin'"
      );
      if (!roleRow) {
        res.status(500).json({ error: "Super Admin role is not seeded in database." });
        return;
      }

      const pwHash = hashPassword(password);
      const userId = await withTransaction(async (conn) => {
        const canBootstrap = await getNeedsBootstrap(conn);
        if (!canBootstrap) {
          return -1;
        }
        const info = await execute(
          "INSERT INTO admin_users (name, email, password_hash, role_id, is_active, last_login_at) VALUES (?, ?, ?, ?, 1, NOW())",
          [name, email, pwHash, roleRow.id],
          conn
        );
        return Number(info.insertId);
      });

      if (userId <= 0) {
        res.status(403).json({ error: "Admin bootstrap is already completed." });
        return;
      }

      const { sessionId, csrfToken } = await createSessionForUser(userId, req);
      setSessionCookie(res, req, sessionId);

      const userRow = await queryOne<any>(
        `SELECT u.*, r.name as role_name, r.label as role_label
         FROM admin_users u JOIN roles r ON r.id = u.role_id
         WHERE u.id = ?`,
        [userId]
      );

      await logAdminActivity(
        userId,
        name,
        roleRow.name,
        "bootstrap",
        "admin_user",
        userId,
        "Initial Super Admin created",
        getClientIp(req)
      );
      res.status(201).json({
        user: mapUserRow(userRow),
        csrfToken,
      });
    })
  );

  // Admin Login with rate limiting
  app.post(
    "/api/admin/auth/login",
    asyncHandler(async (req, res) => {
      const email = String(req.body?.email || "").trim().toLowerCase();
      const password = String(req.body?.password || "");
      const ip = getClientIp(req);
      const limitKey = `login:${ip}:${email}`;

      const limit = checkRateLimit(limitKey);
      if (!limit.allowed) {
        res.status(429).json({
          error: `Too many failed login attempts. Try again in ${limit.retryAfterSec} seconds.`,
        });
        return;
      }

      if (!email || !password) {
        res.status(400).json({ error: "Email and password are required." });
        return;
      }

      const row = await queryOne<any>(
        `SELECT u.*, r.name as role_name, r.label as role_label
         FROM admin_users u
         JOIN roles r ON r.id = u.role_id
         WHERE LOWER(u.email) = ?`,
        [email]
      );

      if (!row || !row.is_active || !verifyPassword(password, row.password_hash)) {
        recordFailedAttempt(limitKey);
        res.status(401).json({ error: "Invalid email or password." });
        return;
      }

      clearRateLimit(limitKey);
      await execute("UPDATE admin_users SET last_login_at = NOW() WHERE id = ?", [row.id]);

      const { sessionId, csrfToken } = await createSessionForUser(Number(row.id), req);
      setSessionCookie(res, req, sessionId);
      const user = mapUserRow({ ...row, last_login_at: new Date().toISOString() });

      await logAdminActivity(
        user.id,
        user.name,
        user.role,
        "login",
        "admin_session",
        sessionId.slice(0, 8),
        "Admin signed in",
        ip
      );
      res.json({ user, csrfToken });
    })
  );

  // Admin Logout
  app.post(
    "/api/admin/auth/logout",
    requireAuth,
    verifyCsrfAndOrigin,
    asyncHandler(async (req, res) => {
      if (req.adminSession) {
        await execute("DELETE FROM admin_sessions WHERE id = ?", [req.adminSession.id]);
      }
      if (req.adminUser) {
        await logAdminActivity(
          req.adminUser.id,
          req.adminUser.name,
          req.adminUser.role,
          "logout",
          "admin_session",
          "",
          "Admin signed out",
          getClientIp(req)
        );
      }
      clearSessionCookie(res, req);
      res.json({ ok: true });
    })
  );

  // Change Password (Authenticated)
  app.post(
    "/api/admin/auth/change-password",
    requireAuth,
    verifyCsrfAndOrigin,
    asyncHandler(async (req, res) => {
      const currentPassword = String(req.body?.currentPassword || "");
      const newPassword = String(req.body?.newPassword || "");

      if (!currentPassword || newPassword.length < 8) {
        res.status(400).json({ error: "Current password and a new password (min 8 chars) are required." });
        return;
      }

      const userRow = await queryOne<{ id: number; password_hash: string }>(
        "SELECT id, password_hash FROM admin_users WHERE id = ?",
        [req.adminUser!.id]
      );
      if (!userRow || !verifyPassword(currentPassword, userRow.password_hash)) {
        res.status(400).json({ error: "Current password is incorrect." });
        return;
      }

      const nextHash = hashPassword(newPassword);
      await execute(
        "UPDATE admin_users SET password_hash = ?, must_change_password = 0, updated_at = NOW() WHERE id = ?",
        [nextHash, userRow.id]
      );
      await execute(
        "DELETE FROM admin_sessions WHERE user_id = ? AND id != ?",
        [userRow.id, req.adminSession!.id]
      );

      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "change_password",
        "admin_user",
        userRow.id,
        "Password updated",
        getClientIp(req)
      );
      res.json({ ok: true, message: "Password updated successfully." });
    })
  );

  // Forgot Password
  app.post(
    "/api/admin/auth/forgot-password",
    asyncHandler(async (req, res) => {
      const email = String(req.body?.email || "").trim().toLowerCase();
      const ip = getClientIp(req);
      const limit = checkRateLimit(`forgot:${ip}`);
      if (!limit.allowed) {
        res.status(429).json({ error: `Too many requests. Please wait ${limit.retryAfterSec} seconds.` });
        return;
      }
      recordFailedAttempt(`forgot:${ip}`);

      const userRow = await queryOne<{ id: number; email: string; is_active: number }>(
        "SELECT id, email, is_active FROM admin_users WHERE LOWER(email) = ?",
        [email]
      );

      if (userRow && userRow.is_active) {
        const rawToken = crypto.randomBytes(32).toString("hex");
        const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
        const expiresAt = toMysqlDateTime(new Date(Date.now() + RESET_TTL_MS))!;

        await execute("DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL", [userRow.id]);
        await execute(
          "INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)",
          [userRow.id, tokenHash, expiresAt]
        );

        const baseUrl = (
          process.env.APP_URL || `${isHttpsRequest(req) ? "https" : "http"}://${req.headers.host || "localhost:3000"}`
        ).replace(/\/$/, "");
        const resetUrl = `${baseUrl}/admin/login?resetToken=${rawToken}`;
        const sent = await trySendResetEmail(userRow.email, resetUrl);
        if (!sent) {
          console.info(
            `[CMS Password Reset] SMTP not configured. Single-use reset token generated for ${userRow.email}: ${resetUrl}`
          );
        }
        await logAdminActivity(
          userRow.id,
          userRow.email,
          "system",
          "forgot_password",
          "admin_user",
          userRow.id,
          sent ? "Reset email dispatched" : "Reset token generated (server log)",
          ip
        );
      }

      res.json({
        ok: true,
        message: "If an active admin account matches that email, a reset link has been issued.",
      });
    })
  );

  // Reset Password using token
  app.post(
    "/api/admin/auth/reset-password",
    asyncHandler(async (req, res) => {
      const token = String(req.body?.token || "").trim();
      const newPassword = String(req.body?.newPassword || "");

      if (!token || newPassword.length < 8) {
        res.status(400).json({ error: "Valid reset token and new password (min 8 chars) are required." });
        return;
      }

      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      const resetRow = await queryOne<any>(
        "SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL",
        [tokenHash]
      );

      const expMs = resetRow ? new Date(toIsoString(resetRow.expires_at) || resetRow.expires_at).getTime() : 0;
      if (!resetRow || Number.isNaN(expMs) || expMs < Date.now()) {
        res.status(400).json({ error: "Reset token is invalid or has expired." });
        return;
      }

      const pwHash = hashPassword(newPassword);
      await withTransaction(async (conn) => {
        await execute(
          "UPDATE admin_users SET password_hash = ?, must_change_password = 0, updated_at = NOW() WHERE id = ?",
          [pwHash, resetRow.user_id],
          conn
        );
        await execute("UPDATE password_resets SET used_at = NOW() WHERE id = ?", [resetRow.id], conn);
        await execute("DELETE FROM admin_sessions WHERE user_id = ?", [resetRow.user_id], conn);
      });

      await logAdminActivity(
        resetRow.user_id,
        "Admin",
        "system",
        "reset_password",
        "admin_user",
        resetRow.user_id,
        "Password reset via token",
        getClientIp(req)
      );
      res.json({ ok: true, message: "Password has been reset. You may now sign in." });
    })
  );
}
