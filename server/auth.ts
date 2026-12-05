import crypto from "node:crypto";
import net from "node:net";
import tls from "node:tls";
import type { Express, NextFunction, Request, RequestHandler, Response } from "express";
import type { PoolConnection } from "mysql2/promise";
import { getEnvBool, getEnvString } from "./env.js";
import {
  execute,
  getDbStatus,
  getMysqlConfig,
  initDatabase,
  isDbReady,
  queryOne,
  runMysqlSchemaMigrations,
  toIsoString,
  toMysqlDateTime,
  withTransaction,
} from "./db.js";
import { ensureLegacySchemaColumns } from "./sqlMigrations.js";
import type { AdminRoleName, AdminUser } from "../src/types/cms.js";

export const SESSION_COOKIE_NAME = "rejoy_admin_sid";
export const SETUP_COOKIE_NAME = "rejoy_setup_sid";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const SETUP_TTL_MS = 15 * 60 * 1000; // 15 minutes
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
const MAX_PROVISION_ATTEMPTS = 5;
const RATE_WINDOW_MS = 15 * 60 * 1000;

interface SetupChallenge {
  csrfToken: string;
  ip: string;
  expiresAt: number;
}

const setupChallenges = new Map<string, SetupChallenge>();

function getClientIp(req: Request): string {
  const xff = req.headers["x-forwarded-for"];
  if (typeof xff === "string" && xff.trim()) {
    return xff.split(",")[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || "unknown";
}

function checkRateLimit(key: string, maxAttempts = MAX_LOGIN_ATTEMPTS): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= maxAttempts) {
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

function constantTimeEquals(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function validateStrongPassword(password: string): string | null {
  if (password.length < 12 || password.length > 128) {
    return "Password must be between 12 and 128 characters long.";
  }
  if (!/[A-Z]/.test(password)) {
    return "Password must include at least one uppercase letter.";
  }
  if (!/[a-z]/.test(password)) {
    return "Password must include at least one lowercase letter.";
  }
  if (!/[0-9]/.test(password)) {
    return "Password must include at least one number.";
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return "Password must include at least one special character.";
  }
  return null;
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

function buildCookieString(name: string, value: string, req: Request, maxAgeSec: number): string {
  const parts = [
    `${name}=${value}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  return parts.join("; ");
}

export function setSessionCookie(res: Response, req: Request, sessionId: string): void {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  res.append("Set-Cookie", buildCookieString(SESSION_COOKIE_NAME, encodeURIComponent(sessionId), req, maxAgeSec));
}

export function clearSessionCookie(res: Response, req: Request): void {
  res.append("Set-Cookie", buildCookieString(SESSION_COOKIE_NAME, "", req, 0));
}

function setSetupCookie(res: Response, req: Request, setupSid: string): void {
  const maxAgeSec = Math.floor(SETUP_TTL_MS / 1000);
  res.append("Set-Cookie", buildCookieString(SETUP_COOKIE_NAME, encodeURIComponent(setupSid), req, maxAgeSec));
}

function clearSetupCookie(res: Response, req: Request): void {
  res.append("Set-Cookie", buildCookieString(SETUP_COOKIE_NAME, "", req, 0));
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
  if (getEnvString("ADMIN_AUTO_PROVISION").toLowerCase() === "false") {
    console.info("[CMS Auth] Startup Super Admin auto-provisioning disabled (ADMIN_AUTO_PROVISION=false).");
    return { status: "skipped", reason: "auto_provision_disabled" };
  }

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

export function getProvisionEnvConfig(): {
  envEmail: string;
  envPassword: string;
  validEmail: boolean;
  validSecret: boolean;
  envConfigured: boolean;
} {
  const envEmail = getEnvString("ADMIN_EMAIL").toLowerCase();
  const envPassword = getEnvString("ADMIN_PASSWORD");
  const validEmail = Boolean(envEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(envEmail));
  const validSecret = Boolean(envPassword && envPassword !== "CHANGE_ME" && envPassword.length >= 8);
  return {
    envEmail,
    envPassword,
    validEmail,
    validSecret,
    envConfigured: validEmail && validSecret,
  };
}

export function logProvisionEnvDiagnostics(context: string): void {
  const cfg = getProvisionEnvConfig();
  const dbCfg = getMysqlConfig();
  const setupToken = getEnvString("ADMIN_SETUP_TOKEN");
  console.info(`[CMS Auth] Env diagnostics (${context}):`, {
    hasAdminSetupToken: Boolean(setupToken),
    validAdminSetupToken: Boolean(setupToken && setupToken !== "CHANGE_ME" && setupToken.length >= 8),
    hasAdminEmail: Boolean(cfg.envEmail),
    validAdminEmail: cfg.validEmail,
    hasAdminPassword: Boolean(cfg.envPassword),
    validAdminPassword: cfg.validSecret,
    hasDbHost: Boolean(dbCfg.host),
    hasDbName: Boolean(dbCfg.database),
    hasDbUser: Boolean(dbCfg.user),
    hasDbPassword: Boolean(dbCfg.password && dbCfg.password.length > 0),
  });
}

async function hasExistingSuperAdmin(conn?: PoolConnection): Promise<boolean> {
  const row = await queryOne<{ id: number }>(
    `SELECT u.id
     FROM admin_users u
     LEFT JOIN roles r ON r.id = u.role_id
     WHERE r.name = 'super_admin' OR u.role_id = 1
     LIMIT 1`,
    [],
    conn
  );
  return Boolean(row);
}

function issueSetupChallenge(req: Request, res: Response): string {
  const now = Date.now();
  if (setupChallenges.size > 500) {
    for (const [sid, entry] of setupChallenges.entries()) {
      if (now > entry.expiresAt) setupChallenges.delete(sid);
    }
  }
  const setupSid = crypto.randomBytes(32).toString("hex");
  const csrfToken = crypto.randomBytes(24).toString("hex");
  setupChallenges.set(setupSid, {
    csrfToken,
    ip: getClientIp(req),
    expiresAt: now + SETUP_TTL_MS,
  });
  setSetupCookie(res, req, setupSid);
  return csrfToken;
}

function verifyRequestOrigin(req: Request, res: Response): boolean {
  const origin = req.headers.origin;
  const forwardedHost = req.headers["x-forwarded-host"];
  const host = (typeof forwardedHost === "string" ? forwardedHost.split(",")[0].trim() : req.headers.host) || "";

  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        res.status(403).json({ error: "Cross-origin request rejected." });
        return false;
      }
    } catch {
      res.status(403).json({ error: "Invalid request origin." });
      return false;
    }
  }
  return true;
}

function verifySetupCsrfAndOrigin(req: Request, res: Response): string | null {
  if (!verifyRequestOrigin(req, res)) {
    return null;
  }
  const cookies = parseCookies(req);
  const setupSid = cookies[SETUP_COOKIE_NAME];
  const headerCsrf = String(req.headers["x-csrf-token"] || "");
  if (!setupSid || !headerCsrf) {
    res.status(403).json({ error: "Missing setup CSRF verification token or session cookie." });
    return null;
  }
  const challenge = setupChallenges.get(setupSid);
  if (!challenge || Date.now() > challenge.expiresAt) {
    if (challenge) setupChallenges.delete(setupSid);
    res.status(403).json({ error: "Setup session expired. Refresh the page and try again." });
    return null;
  }
  if (!constantTimeEquals(headerCsrf, challenge.csrfToken)) {
    res.status(403).json({ error: "Invalid setup CSRF token." });
    return null;
  }
  return setupSid;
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
  // Auth session status & read-only provisioning availability check
  app.get(
    "/api/admin/auth/status",
    asyncHandler(async (req, res) => {
      const auth = await getAuthenticatedSessionFromRequest(req);
      if (!auth) {
        const [hasSuperAdmin, cfg] = await Promise.all([
          hasExistingSuperAdmin(),
          Promise.resolve(getProvisionEnvConfig()),
        ]);
        const setupToken = getEnvString("ADMIN_SETUP_TOKEN");
        const hasSetupToken = Boolean(setupToken && setupToken !== "CHANGE_ME" && setupToken.length >= 8);
        res.json({
          authenticated: false,
          needsBootstrap: false,
          canProvision: !hasSuperAdmin && (cfg.envConfigured || hasSetupToken),
          hasSuperAdmin,
          envConfigured: cfg.envConfigured || hasSetupToken,
          user: null,
          csrfToken: null,
        });
        return;
      }
      res.json({
        authenticated: true,
        needsBootstrap: false,
        canProvision: false,
        hasSuperAdmin: true,
        envConfigured: true,
        user: auth.user,
        csrfToken: auth.session.csrfToken,
      });
    })
  );

  // Protected Setup Status (issues HttpOnly setup cookie + CSRF token ONLY while no Super Admin exists)
  app.get(
    "/api/admin/auth/provision-status",
    asyncHandler(async (req, res) => {
      const [hasSuperAdmin, cfg] = await Promise.all([
        hasExistingSuperAdmin(),
        Promise.resolve(getProvisionEnvConfig()),
      ]);

      if (!hasSuperAdmin && !cfg.envConfigured) {
        logProvisionEnvDiagnostics("GET /api/admin/auth/provision-status");
      }

      if (hasSuperAdmin || !cfg.envConfigured) {
        clearSetupCookie(res, req);
        res.json({
          canProvision: false,
          hasSuperAdmin,
          envConfigured: cfg.envConfigured,
          csrfToken: null,
        });
        return;
      }

      const csrfToken = issueSetupChallenge(req, res);
      res.json({
        canProvision: true,
        hasSuperAdmin: false,
        envConfigured: true,
        csrfToken,
      });
    })
  );

  // Protected One-Time Super Admin Provisioning (requires ADMIN_EMAIL + ADMIN_PASSWORD verification, CSRF, and rate limiting)
  app.post(
    "/api/admin/auth/provision",
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      const limitKey = `provision:${ip}`;
      const limit = checkRateLimit(limitKey, MAX_PROVISION_ATTEMPTS);
      if (!limit.allowed) {
        res.setHeader("Retry-After", String(limit.retryAfterSec));
        res.status(429).json({
          error: `Too many provisioning attempts. Try again in ${limit.retryAfterSec} seconds.`,
        });
        return;
      }

      const setupSid = verifySetupCsrfAndOrigin(req, res);
      if (!setupSid) {
        recordFailedAttempt(limitKey);
        return;
      }

      const cfg = getProvisionEnvConfig();
      if (!cfg.envConfigured) {
        res.status(503).json({
          error: "Super Admin provisioning requires valid ADMIN_EMAIL and ADMIN_PASSWORD environment variables on the server.",
        });
        return;
      }

      const submittedEmail = String(req.body?.email || "").trim().toLowerCase();
      const setupPassword = String(req.body?.setupPassword || "");
      const name = String(req.body?.name || "Super Admin").trim() || "Super Admin";
      const newPassword = String(req.body?.newPassword || "");
      const confirmPassword = String(req.body?.confirmPassword || "");

      if (!submittedEmail || !setupPassword) {
        recordFailedAttempt(limitKey);
        res.status(400).json({ error: "Configured admin email and setup verification password are required." });
        return;
      }

      // Authenticate caller against server-side ADMIN_EMAIL and ADMIN_PASSWORD using constant-time comparison
      const emailMatches = constantTimeEquals(submittedEmail, cfg.envEmail);
      const secretMatches = constantTimeEquals(setupPassword, cfg.envPassword);
      if (!emailMatches || !secretMatches) {
        recordFailedAttempt(limitKey);
        res.status(401).json({ error: "Verification failed: configured admin email or setup password is incorrect." });
        return;
      }

      if (name.length < 2 || name.length > 120) {
        res.status(400).json({ error: "Display name must be between 2 and 120 characters." });
        return;
      }

      const passwordError = validateStrongPassword(newPassword);
      if (passwordError) {
        res.status(400).json({ error: passwordError });
        return;
      }
      if (newPassword !== confirmPassword) {
        res.status(400).json({ error: "New password and confirmation do not match." });
        return;
      }

      const pwHash = hashPassword(newPassword);
      if (!verifyPassword(newPassword, pwHash)) {
        res.status(500).json({ error: "Password verification failed during hashing." });
        return;
      }

      let createdUserId = 0;
      try {
        createdUserId = await withTransaction(async (conn) => {
          const existingSuper = await queryOne<{ id: number }>(
            `SELECT u.id
             FROM admin_users u
             LEFT JOIN roles r ON r.id = u.role_id
             WHERE r.name = 'super_admin' OR u.role_id = 1
             LIMIT 1
             FOR UPDATE`,
            [],
            conn
          );
          if (existingSuper) {
            const err: any = new Error("Super Admin provisioning is permanently disabled because a Super Admin already exists.");
            err.status = 403;
            throw err;
          }

          const roleRow = await queryOne<{ id: number; name: string }>(
            "SELECT id, name FROM roles WHERE id = 1 LIMIT 1",
            [],
            conn
          );
          if (!roleRow || roleRow.name !== "super_admin") {
            const err: any = new Error("Required Super Admin role (role_id = 1) is not seeded in the roles table.");
            err.status = 500;
            throw err;
          }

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
            const err: any = new Error("Database schema requires admin_users.must_change_password column.");
            err.status = 500;
            throw err;
          }

          const duplicateEmail = await queryOne<{ id: number }>(
            "SELECT id FROM admin_users WHERE LOWER(email) = ? LIMIT 1 FOR UPDATE",
            [cfg.envEmail],
            conn
          );
          if (duplicateEmail) {
            const err: any = new Error("An account with the configured ADMIN_EMAIL already exists.");
            err.status = 409;
            throw err;
          }

          const info = await execute(
            `INSERT INTO admin_users (name, email, password_hash, role_id, is_active, must_change_password)
             VALUES (?, ?, ?, 1, 1, 1)`,
            [name, cfg.envEmail, pwHash],
            conn
          );
          return Number(info.insertId);
        });
      } catch (err: any) {
        if (err?.status) {
          res.status(err.status).json({ error: err.message });
          return;
        }
        if (err?.code === "ER_DUP_ENTRY") {
          res.status(409).json({ error: "Super Admin provisioning has already been completed." });
          return;
        }
        throw err;
      }

      // Permanently invalidate all active setup challenges & clear setup cookie
      setupChallenges.clear();
      clearSetupCookie(res, req);
      clearRateLimit(limitKey);

      const { sessionId, csrfToken } = await createSessionForUser(createdUserId, req);
      setSessionCookie(res, req, sessionId);

      const userRow = await queryOne<any>(
        `SELECT u.*, r.name as role_name, r.label as role_label
         FROM admin_users u JOIN roles r ON r.id = u.role_id
         WHERE u.id = ?`,
        [createdUserId]
      );

      await logAdminActivity(
        createdUserId,
        name,
        "super_admin",
        "provision",
        "admin_user",
        createdUserId,
        `Super Admin provisioned via protected setup for ${cfg.envEmail}`,
        ip
      );

      res.status(201).json({
        user: mapUserRow(userRow),
        csrfToken,
      });
    })
  );

  // Independent First-Time Super Admin Initialization via ADMIN_SETUP_TOKEN
  app.post(
    "/api/admin/auth/initialize",
    asyncHandler(async (req, res) => {
      const ip = getClientIp(req);
      const limitKey = `initialize:${ip}`;
      const limit = checkRateLimit(limitKey, MAX_PROVISION_ATTEMPTS);
      if (!limit.allowed) {
        res.setHeader("Retry-After", String(limit.retryAfterSec));
        res.status(429).json({
          error: `Too many initialization attempts. Try again in ${limit.retryAfterSec} seconds.`,
        });
        return;
      }

      if (!verifyRequestOrigin(req, res)) {
        recordFailedAttempt(limitKey);
        return;
      }

      const setupTokenEnv = getEnvString("ADMIN_SETUP_TOKEN");
      if (!setupTokenEnv || setupTokenEnv === "CHANGE_ME" || setupTokenEnv.length < 8) {
        res.status(503).json({
          error: "Server initialization requires a valid ADMIN_SETUP_TOKEN environment variable (min 8 characters).",
        });
        return;
      }

      const name = String(req.body?.name || "").trim();
      const email = String(req.body?.email || "").trim().toLowerCase();
      const password = String(req.body?.password || "");
      const confirmPassword = String(req.body?.confirmPassword || "");
      const submittedToken = String(req.body?.setupToken || "").trim();

      if (!submittedToken) {
        recordFailedAttempt(limitKey);
        res.status(400).json({ error: "One-time setup token is required." });
        return;
      }

      if (!constantTimeEquals(submittedToken, setupTokenEnv)) {
        recordFailedAttempt(limitKey);
        res.status(401).json({ error: "Invalid one-time setup token." });
        return;
      }

      if (name.length < 2 || name.length > 120) {
        res.status(400).json({ error: "Full name must be between 2 and 120 characters." });
        return;
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: "Please provide a valid email address." });
        return;
      }

      const passwordError = validateStrongPassword(password);
      if (passwordError) {
        res.status(400).json({ error: passwordError });
        return;
      }
      if (password !== confirmPassword) {
        res.status(400).json({ error: "Password and confirmation do not match." });
        return;
      }

      if (!isDbReady()) {
        const dbCfg = getMysqlConfig();
        if (dbCfg.configured) {
          await initDatabase({ skipAutoMigrate: true });
        }
        if (!isDbReady()) {
          const dbStatus = getDbStatus();
          res.status(503).json({
            error: "MySQL database is unavailable. Verify DB_HOST, DB_PORT, DB_NAME, DB_USER, and DB_PASSWORD.",
            errorCode: dbStatus.errorCode || "DB_UNAVAILABLE",
            dbStatus,
          });
          return;
        }
      }

      const pwHash = hashPassword(password);
      if (!verifyPassword(password, pwHash)) {
        res.status(500).json({ error: "Password verification failed during hashing." });
        return;
      }

      try {
        await runMysqlSchemaMigrations();
      } catch (migErr: any) {
        console.error("[CMS Auth] Schema migration error during initialization:", migErr?.code || "DB_MIGRATION_ERROR");
        res.status(503).json({
          error: "Database schema migration failed. Verify MySQL permissions and connectivity.",
          errorCode: migErr?.code || "DB_MIGRATION_ERROR",
        });
        return;
      }

      let createdUserId = 0;
      try {
        createdUserId = await withTransaction(async (conn) => {
          const existingSuper = await queryOne<{ id: number }>(
            `SELECT u.id
             FROM admin_users u
             LEFT JOIN roles r ON r.id = u.role_id
             WHERE r.name = 'super_admin' OR u.role_id = 1
             LIMIT 1
             FOR UPDATE`,
            [],
            conn
          );
          if (existingSuper) {
            const err: any = new Error("Super Admin initialization is permanently locked because a Super Admin already exists.");
            err.status = 403;
            throw err;
          }

          let roleRow = await queryOne<{ id: number; name: string }>(
            "SELECT id, name FROM roles WHERE id = 1 LIMIT 1",
            [],
            conn
          );
          if (!roleRow) {
            await execute(
              "INSERT IGNORE INTO roles (id, name, label, permissions_json) VALUES (1, ?, ?, ?)",
              ["super_admin", "Super Admin", JSON.stringify(["*"])],
              conn
            );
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
            roleRow = await queryOne<{ id: number; name: string }>(
              "SELECT id, name FROM roles WHERE id = 1 LIMIT 1",
              [],
              conn
            );
          }
          if (!roleRow || roleRow.name !== "super_admin") {
            const err: any = new Error("Required Super Admin role (role_id = 1) is not seeded in the roles table.");
            err.status = 500;
            throw err;
          }

          const duplicateEmail = await queryOne<{ id: number }>(
            "SELECT id FROM admin_users WHERE LOWER(email) = ? LIMIT 1 FOR UPDATE",
            [email],
            conn
          );
          if (duplicateEmail) {
            const err: any = new Error("An account with this email already exists.");
            err.status = 409;
            throw err;
          }

          const info = await execute(
            `INSERT INTO admin_users (name, email, password_hash, role_id, is_active, must_change_password)
             VALUES (?, ?, ?, 1, 1, 0)`,
            [name, email, pwHash],
            conn
          );
          return Number(info.insertId);
        });
      } catch (err: any) {
        if (err?.status) {
          res.status(err.status).json({ error: err.message });
          return;
        }
        if (err?.code === "ER_DUP_ENTRY") {
          res.status(409).json({ error: "Super Admin initialization has already been completed." });
          return;
        }
        throw err;
      }

      setupChallenges.clear();
      clearSetupCookie(res, req);
      clearRateLimit(limitKey);

      const { sessionId, csrfToken } = await createSessionForUser(createdUserId, req);
      setSessionCookie(res, req, sessionId);

      const userRow = await queryOne<any>(
        `SELECT u.*, r.name as role_name, r.label as role_label
         FROM admin_users u JOIN roles r ON r.id = u.role_id
         WHERE u.id = ?`,
        [createdUserId]
      );

      await logAdminActivity(
        createdUserId,
        name,
        "super_admin",
        "initialize",
        "admin_user",
        createdUserId,
        `Initial Super Admin created via /admin/setup for ${email}`,
        ip
      );

      res.status(201).json({
        user: mapUserRow(userRow),
        csrfToken,
      });
    })
  );

  // Legacy unauthenticated bootstrap endpoint is permanently disabled
  app.post(
    "/api/admin/auth/bootstrap",
    asyncHandler(async (_req, res) => {
      res.status(403).json({
        error: "Unauthenticated bootstrap is disabled. Use the protected /admin/setup provisioning flow.",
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
