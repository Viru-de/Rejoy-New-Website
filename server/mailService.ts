import crypto from "node:crypto";
import nodemailer, { type Transporter } from "nodemailer";
import { getEnvBool, getEnvString } from "./env.js";
import { execute, isDbReady, queryOne, toIsoString } from "./db.js";
import {
  decryptSmtpPassword,
  encryptSmtpPassword,
  hasSmtpEncryptionKey,
} from "./cryptoService.js";

const DEFAULT_APP_NAME = "Rejoy ERP";
const DEFAULT_PROVIDER = "Gmail";
const DEFAULT_SMTP_HOST = "smtp.gmail.com";
const DEFAULT_SMTP_PORT = 587;
export const OFFICIAL_CONTACT_EMAIL = "rejoysolarpower@gmail.com";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface MailConfig {
  provider: string;
  appName: string;
  host: string;
  port: number;
  secure: boolean;
  starttls: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromEmail: string;
  source: "database" | "env" | "unconfigured";
  isEnabled: boolean;
}

export interface MailConfigValidation {
  configured: boolean;
  appName: string;
  host: string;
  port: number;
  secure: boolean;
  starttls: boolean;
  hasUser: boolean;
  hasPass: boolean;
  hasFromEmail: boolean;
  fromName: string;
  missingEnvVars: string[];
  warnings: string[];
}

export interface MailSendResult {
  ok: boolean;
  configured: boolean;
  messageId?: string;
  errorCode?: string;
  error?: string;
}

export interface LeadNotificationPayload {
  leadId?: number;
  recipientEmail: string;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  serviceType: string;
  propertyType: string;
  message: string;
  source: string;
}

export interface EmailSettingsAdminView {
  id: number | null;
  provider: string;
  appName: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpSecurity: "STARTTLS" | "SSL/TLS";
  smtpUsername: string;
  hasPassword: boolean;
  passwordMask: string;
  senderName: string;
  senderEmail: string;
  isEnabled: boolean;
  lastTestStatus: "success" | "failed" | null;
  lastTestError: string | null;
  lastTestedAt: string | null;
  lastSuccessfulTestAt: string | null;
  updatedAt: string | null;
}

export interface EmailSettingsRuntimeStatus {
  source: "database" | "env" | "unconfigured";
  hasEncryptionKey: boolean;
  envFallbackConfigured: boolean;
  connectionStatus: "connected" | "error" | "not_tested" | "disabled";
  passwordDecryptable: boolean;
  passwordWarning: string | null;
}

export interface SaveEmailSettingsInput {
  provider?: string;
  appName?: string;
  smtpHost?: string;
  smtpPort?: number | string;
  smtpSecure?: boolean;
  smtpSecurity?: string;
  smtpUsername?: string;
  smtpPassword?: string;
  clearPassword?: boolean;
  senderName?: string;
  senderEmail?: string;
  isEnabled?: boolean;
}

export interface TestEmailResult {
  ok: boolean;
  messageId?: string;
  errorCode?: string;
  error?: string;
  testedAt: string;
  lastSuccessfulTestAt: string | null;
}

interface EmailSettingsDbRow {
  id: number;
  provider: string;
  app_name: string;
  smtp_host: string;
  smtp_port: number;
  smtp_secure: number;
  smtp_username: string;
  smtp_password_encrypted: string | null;
  sender_name: string;
  sender_email: string;
  is_enabled: number;
  last_test_status: string | null;
  last_test_error: string | null;
  last_tested_at: string | Date | null;
  last_successful_test_at: string | Date | null;
  created_at: string | Date | null;
  updated_at: string | Date | null;
}

let cachedTransporterKey = "";
let cachedTransporter: Transporter | null = null;

export function getAppName(): string {
  return getEnvString("APP_NAME", DEFAULT_APP_NAME);
}

function isValidEmail(value: string): boolean {
  return Boolean(value && EMAIL_REGEX.test(value.trim()));
}

function sanitizeHeaderValue(value: string): string {
  return String(value || "")
    .replace(/[\r\n]+/g, " ")
    .trim();
}

function escapeHtml(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function maskEmail(email: string): string {
  const clean = email.trim();
  const atIndex = clean.indexOf("@");
  if (atIndex <= 1) return clean ? "***" : "";
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex);
  return `${local.slice(0, 2)}***${domain}`;
}

function normalizeSmtpPasswordForAuth(rawPassword: string): string {
  return String(rawPassword || "").replace(/\s+/g, "");
}

function sanitizeMailErrorMessage(err: unknown, secretPass: string): {
  code: string;
  responseCode?: number;
  command?: string;
  message: string;
} {
  const anyErr = err as any;
  const rawCode = typeof anyErr?.code === "string" ? anyErr.code : "SMTP_ERROR";
  const responseCode = typeof anyErr?.responseCode === "number" ? anyErr.responseCode : undefined;
  const command = typeof anyErr?.command === "string" ? anyErr.command : undefined;

  let msg = typeof anyErr?.message === "string" ? anyErr.message : String(err || "Unknown SMTP error");

  const secretVariants = Array.from(
    new Set([secretPass, normalizeSmtpPasswordForAuth(secretPass)].filter(Boolean))
  );
  for (const variant of secretVariants) {
    msg = msg.split(variant).join("[REDACTED]");
    const base64Pass = Buffer.from(variant, "utf8").toString("base64");
    if (base64Pass) {
      msg = msg.split(base64Pass).join("[REDACTED]");
    }
  }

  msg = msg.replace(/(AUTH\s+(?:PLAIN|LOGIN)\s+)[A-Za-z0-9+/=]+/gi, "$1[REDACTED]");

  const upperMsg = msg.toUpperCase();
  const upperCode = rawCode.toUpperCase();

  let friendlyMessage = msg;
  let normalizedCode = rawCode;

  if (responseCode === 535 || upperMsg.includes("535 5.7.8") || upperMsg.includes("535-5.7.8")) {
    normalizedCode = "535 5.7.8";
    friendlyMessage =
      "Gmail rejected username or App Password (535 5.7.8). Use your full Gmail address as SMTP Username and a 16-character Google App Password (not your regular Google Account password).";
  } else if (responseCode === 534 || upperMsg.includes("534 5.7.9") || upperMsg.includes("534-5.7.9")) {
    normalizedCode = "534 5.7.9";
    friendlyMessage =
      "Google account security or App Password requirements failed (534 5.7.9). Enable 2-Step Verification on your Google Account and generate an App Password at https://myaccount.google.com/apppasswords.";
  } else if (upperCode === "EAUTH") {
    normalizedCode = "EAUTH";
    friendlyMessage = `SMTP authentication failed (EAUTH). Verify your Gmail username and App Password. (${msg})`;
  } else if (upperCode === "ETIMEDOUT") {
    normalizedCode = "ETIMEDOUT";
    friendlyMessage =
      "SMTP connection timed out (ETIMEDOUT). Verify outbound port 587 (STARTTLS) connectivity to smtp.gmail.com on your server.";
  } else if (upperCode === "ESOCKET" || upperCode === "ECONNECTION" || upperCode === "ECONNREFUSED") {
    normalizedCode = "ESOCKET";
    friendlyMessage = `SMTP connection or TLS error (ESOCKET). Verify SMTP Host (smtp.gmail.com), Port (587), and STARTTLS security (SMTP_SECURE=false). (${msg})`;
  }

  return { code: normalizedCode, responseCode, command, message: friendlyMessage };
}

export function getMailConfig(): MailConfig {
  const appName = getAppName();
  const host = getEnvString("SMTP_HOST", DEFAULT_SMTP_HOST);
  const rawPort = getEnvString("SMTP_PORT", String(DEFAULT_SMTP_PORT));
  const parsedPort = Number(rawPort);
  const port =
    Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535
      ? parsedPort
      : DEFAULT_SMTP_PORT;

  const secure = getEnvBool("SMTP_SECURE", false);
  const starttls = !secure && port === 587;
  const user = getEnvString("SMTP_USER", "").trim();
  const pass = getEnvString("SMTP_PASS", "").trim();
  const cleanPass = normalizeSmtpPasswordForAuth(pass);
  const fromName = sanitizeHeaderValue(getEnvString("MAIL_FROM_NAME", appName)) || appName;
  const fromEmail = sanitizeHeaderValue(
    getEnvString("MAIL_FROM", "") || getEnvString("SMTP_FROM", "") || user
  );

  const envReady = Boolean(host && port > 0 && isValidEmail(user) && cleanPass && isValidEmail(fromEmail));

  return {
    provider: DEFAULT_PROVIDER,
    appName,
    host,
    port,
    secure,
    starttls,
    user,
    pass,
    fromName,
    fromEmail,
    source: envReady ? "env" : "unconfigured",
    isEnabled: envReady,
  };
}

export function validateMailConfig(): MailConfigValidation {
  const cfg = getMailConfig();
  const missingEnvVars: string[] = [];
  const warnings: string[] = [];

  const rawHost = getEnvString("SMTP_HOST", "");
  const rawPort = getEnvString("SMTP_PORT", "");

  if (!rawHost) {
    warnings.push(`SMTP_HOST is unset; defaulting to ${DEFAULT_SMTP_HOST}.`);
  }
  if (!rawPort) {
    warnings.push(`SMTP_PORT is unset; defaulting to ${DEFAULT_SMTP_PORT}.`);
  } else {
    const parsed = Number(rawPort);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
      warnings.push(`SMTP_PORT ("${rawPort}") is invalid; falling back to ${DEFAULT_SMTP_PORT}.`);
    }
  }

  if (cfg.port === 587 && cfg.secure) {
    warnings.push("SMTP_PORT=587 expects SMTP_SECURE=false so STARTTLS can upgrade the connection.");
  }

  if (!cfg.user) {
    missingEnvVars.push("SMTP_USER");
  } else if (!isValidEmail(cfg.user)) {
    warnings.push("SMTP_USER is not a valid email address.");
  }

  if (!cfg.pass) {
    missingEnvVars.push("SMTP_PASS");
  }

  if (!cfg.fromEmail) {
    missingEnvVars.push("MAIL_FROM");
  } else if (!isValidEmail(cfg.fromEmail)) {
    warnings.push("MAIL_FROM is not a valid email address.");
  } else if (cfg.user && isValidEmail(cfg.user) && cfg.fromEmail.toLowerCase() !== cfg.user.toLowerCase()) {
    warnings.push(
      "MAIL_FROM differs from SMTP_USER; Gmail SMTP requires MAIL_FROM to match SMTP_USER or a verified Send-As alias."
    );
  }

  const configured = Boolean(
    cfg.host &&
      cfg.port > 0 &&
      isValidEmail(cfg.user) &&
      cfg.pass &&
      isValidEmail(cfg.fromEmail)
  );

  return {
    configured,
    appName: cfg.appName,
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    starttls: cfg.starttls,
    hasUser: Boolean(cfg.user),
    hasPass: Boolean(cfg.pass),
    hasFromEmail: Boolean(cfg.fromEmail),
    fromName: cfg.fromName,
    missingEnvVars,
    warnings,
  };
}

export function validateMailConfigOnStartup(): MailConfigValidation {
  const status = validateMailConfig();
  const cfg = getMailConfig();

  if (!status.configured) {
    console.info("[Mail Config] Env SMTP fallback inactive (checking database email_settings when MySQL connects):", {
      appName: status.appName,
      host: status.host,
      port: status.port,
      secure: status.secure,
      starttls: status.starttls,
      fromName: status.fromName,
      missingEnvVars: status.missingEnvVars,
      hasEncryptionKey: hasSmtpEncryptionKey(),
    });
  } else {
    console.info("[Mail Config] Env Gmail SMTP configured:", {
      appName: status.appName,
      host: status.host,
      port: status.port,
      secure: status.secure,
      starttls: status.starttls,
      user: maskEmail(cfg.user),
      fromName: status.fromName,
      fromEmail: maskEmail(cfg.fromEmail),
      passConfigured: true,
      hasEncryptionKey: hasSmtpEncryptionKey(),
      warnings: status.warnings,
    });
  }

  return status;
}

async function fetchEmailSettingsRow(): Promise<EmailSettingsDbRow | null> {
  if (!isDbReady()) return null;
  try {
    const row = await queryOne<EmailSettingsDbRow>(
      "SELECT * FROM email_settings ORDER BY id ASC LIMIT 1"
    );
    return row || null;
  } catch (err: any) {
    if (err?.code === "ER_NO_SUCH_TABLE") {
      return null;
    }
    throw err;
  }
}

function decryptDbRowPassword(row: EmailSettingsDbRow, envFallbackCfg: MailConfig): string {
  if (row.smtp_password_encrypted) {
    return decryptSmtpPassword(row.smtp_password_encrypted);
  }
  if (
    envFallbackCfg.pass &&
    (!row.smtp_username ||
      row.smtp_username.trim().toLowerCase() === envFallbackCfg.user.trim().toLowerCase())
  ) {
    return envFallbackCfg.pass;
  }
  return "";
}

export async function resolveEffectiveMailConfig(): Promise<{
  config: MailConfig;
  configured: boolean;
  error?: string;
}> {
  const envCfg = getMailConfig();
  const dbRow = await fetchEmailSettingsRow();

  if (!dbRow) {
    return {
      config: envCfg,
      configured: envCfg.source === "env",
    };
  }

  const port =
    Number.isInteger(Number(dbRow.smtp_port)) && Number(dbRow.smtp_port) > 0 && Number(dbRow.smtp_port) <= 65535
      ? Number(dbRow.smtp_port)
      : DEFAULT_SMTP_PORT;
  const secure = Boolean(dbRow.smtp_secure);
  const starttls = !secure && port === 587;
  const isEnabled = Boolean(dbRow.is_enabled);
  const user = String(dbRow.smtp_username || "").trim();
  const fromEmail = sanitizeHeaderValue(String(dbRow.sender_email || "").trim() || user);
  const appName = sanitizeHeaderValue(String(dbRow.app_name || "").trim()) || envCfg.appName;
  const fromName = sanitizeHeaderValue(String(dbRow.sender_name || "").trim()) || appName;

  if (!isEnabled) {
    return {
      config: {
        provider: String(dbRow.provider || DEFAULT_PROVIDER),
        appName,
        host: String(dbRow.smtp_host || DEFAULT_SMTP_HOST).trim(),
        port,
        secure,
        starttls,
        user,
        pass: "",
        fromName,
        fromEmail,
        source: "database",
        isEnabled: false,
      },
      configured: false,
      error: "Email notifications are disabled in Admin Settings -> Email Configuration (SMTP).",
    };
  }

  let pass = "";
  try {
    pass = decryptDbRowPassword(dbRow, envCfg);
  } catch (err: any) {
    return {
      config: {
        provider: String(dbRow.provider || DEFAULT_PROVIDER),
        appName,
        host: String(dbRow.smtp_host || DEFAULT_SMTP_HOST).trim(),
        port,
        secure,
        starttls,
        user,
        pass: "",
        fromName,
        fromEmail,
        source: "database",
        isEnabled: true,
      },
      configured: false,
      error: err?.message || "Stored SMTP password could not be decrypted.",
    };
  }

  const host = String(dbRow.smtp_host || DEFAULT_SMTP_HOST).trim();
  const cleanPass = normalizeSmtpPasswordForAuth(pass);
  const configured = Boolean(host && port > 0 && isValidEmail(user) && cleanPass && isValidEmail(fromEmail));

  return {
    config: {
      provider: String(dbRow.provider || DEFAULT_PROVIDER),
      appName,
      host,
      port,
      secure,
      starttls,
      user,
      pass,
      fromName,
      fromEmail,
      source: "database",
      isEnabled: true,
    },
    configured,
    error: configured ? undefined : "Saved SMTP configuration is incomplete (check host, username, App Password, and sender email).",
  };
}

export async function getAdminEmailSettingsView(): Promise<{
  settings: EmailSettingsAdminView;
  runtime: EmailSettingsRuntimeStatus;
}> {
  const envCfg = getMailConfig();
  const row = await fetchEmailSettingsRow();
  const envFallbackConfigured = envCfg.source === "env";
  const hasEncKey = hasSmtpEncryptionKey();

  if (!row) {
    const envHasPass = Boolean(normalizeSmtpPasswordForAuth(envCfg.pass));
    return {
      settings: {
        id: null,
        provider: DEFAULT_PROVIDER,
        appName: envCfg.appName,
        smtpHost: envCfg.host,
        smtpPort: envCfg.port,
        smtpSecure: envCfg.secure,
        smtpSecurity: envCfg.secure ? "SSL/TLS" : "STARTTLS",
        smtpUsername: envCfg.user,
        hasPassword: envHasPass,
        passwordMask: envHasPass ? "••••••••••••••••" : "",
        senderName: envCfg.fromName,
        senderEmail: envCfg.fromEmail,
        isEnabled: envFallbackConfigured,
        lastTestStatus: null,
        lastTestError: null,
        lastTestedAt: null,
        lastSuccessfulTestAt: null,
        updatedAt: null,
      },
      runtime: {
        source: envFallbackConfigured ? "env" : "unconfigured",
        hasEncryptionKey: hasEncKey,
        envFallbackConfigured,
        connectionStatus: envFallbackConfigured ? "not_tested" : "disabled",
        passwordDecryptable: envHasPass,
        passwordWarning: envHasPass
          ? null
          : "No Gmail App Password is saved yet. Enter your 16-character Google App Password and save.",
      },
    };
  }

  const secure = Boolean(row.smtp_secure);
  const isEnabled = Boolean(row.is_enabled);
  const hasStoredEncryptedPassword = Boolean(row.smtp_password_encrypted);
  const hasEnvPasswordMatch = Boolean(
    !hasStoredEncryptedPassword &&
      normalizeSmtpPasswordForAuth(envCfg.pass) &&
      (!row.smtp_username ||
        row.smtp_username.trim().toLowerCase() === envCfg.user.trim().toLowerCase())
  );
  const hasPassword = hasStoredEncryptedPassword || hasEnvPasswordMatch;

  let passwordDecryptable = false;
  let passwordWarning: string | null = null;

  if (hasStoredEncryptedPassword) {
    try {
      const decrypted = decryptSmtpPassword(row.smtp_password_encrypted!);
      if (normalizeSmtpPasswordForAuth(decrypted)) {
        passwordDecryptable = true;
      } else {
        passwordWarning = "Saved SMTP password is empty after decryption. Enter a new Gmail App Password and save.";
      }
    } catch (err: any) {
      passwordDecryptable = false;
      passwordWarning =
        err?.message ||
        "Saved SMTP password cannot be decrypted. Verify SMTP_ENCRYPTION_KEY or re-enter your Gmail App Password.";
    }
  } else if (hasEnvPasswordMatch) {
    passwordDecryptable = true;
  } else {
    passwordWarning = "No Gmail App Password is saved in the database. Enter your 16-character Google App Password and save.";
  }

  const lastTestStatus =
    row.last_test_status === "success" || row.last_test_status === "failed"
      ? row.last_test_status
      : null;

  let connectionStatus: EmailSettingsRuntimeStatus["connectionStatus"] = "not_tested";
  if (!isEnabled) {
    connectionStatus = "disabled";
  } else if (!passwordDecryptable) {
    connectionStatus = "error";
  } else if (lastTestStatus === "success") {
    connectionStatus = "connected";
  } else if (lastTestStatus === "failed") {
    connectionStatus = "error";
  }

  return {
    settings: {
      id: Number(row.id),
      provider: String(row.provider || DEFAULT_PROVIDER),
      appName: String(row.app_name || DEFAULT_APP_NAME),
      smtpHost: String(row.smtp_host || DEFAULT_SMTP_HOST),
      smtpPort: Number(row.smtp_port || DEFAULT_SMTP_PORT),
      smtpSecure: secure,
      smtpSecurity: secure ? "SSL/TLS" : "STARTTLS",
      smtpUsername: String(row.smtp_username || ""),
      hasPassword,
      passwordMask: hasPassword ? "••••••••••••••••" : "",
      senderName: String(row.sender_name || DEFAULT_APP_NAME),
      senderEmail: String(row.sender_email || ""),
      isEnabled,
      lastTestStatus,
      lastTestError: row.last_test_error ? String(row.last_test_error) : null,
      lastTestedAt: toIsoString(row.last_tested_at) || null,
      lastSuccessfulTestAt: toIsoString(row.last_successful_test_at) || null,
      updatedAt: toIsoString(row.updated_at) || null,
    },
    runtime: {
      source: "database",
      hasEncryptionKey: hasEncKey,
      envFallbackConfigured,
      connectionStatus,
      passwordDecryptable,
      passwordWarning,
    },
  };
}

function normalizeEmailSettingsPayload(input: SaveEmailSettingsInput): {
  provider: string;
  appName: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUsername: string;
  senderName: string;
  senderEmail: string;
  isEnabled: boolean;
  newPassword: string;
  clearPassword: boolean;
} {
  const provider = sanitizeHeaderValue(input.provider || DEFAULT_PROVIDER) || DEFAULT_PROVIDER;
  const appName = sanitizeHeaderValue(input.appName || DEFAULT_APP_NAME) || DEFAULT_APP_NAME;
  const smtpHost = sanitizeHeaderValue(input.smtpHost || DEFAULT_SMTP_HOST) || DEFAULT_SMTP_HOST;
  const parsedPort = Number(input.smtpPort ?? DEFAULT_SMTP_PORT);
  const smtpPort = Number.isInteger(parsedPort) ? parsedPort : DEFAULT_SMTP_PORT;

  let smtpSecure = Boolean(input.smtpSecure);
  if (typeof input.smtpSecurity === "string") {
    const secUpper = input.smtpSecurity.trim().toUpperCase();
    if (secUpper === "SSL/TLS" || secUpper === "SSL" || secUpper === "TLS") {
      smtpSecure = true;
    } else if (secUpper === "STARTTLS") {
      smtpSecure = false;
    }
  }

  const smtpUsername = sanitizeHeaderValue(input.smtpUsername || "");
  const senderName = sanitizeHeaderValue(input.senderName || appName) || appName;
  const senderEmail = sanitizeHeaderValue(input.senderEmail || smtpUsername);
  const isEnabled = input.isEnabled !== undefined ? Boolean(input.isEnabled) : true;
  const newPassword = typeof input.smtpPassword === "string" ? input.smtpPassword.trim() : "";
  const clearPassword = Boolean(input.clearPassword);

  return {
    provider,
    appName,
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUsername,
    senderName,
    senderEmail,
    isEnabled,
    newPassword,
    clearPassword,
  };
}

function validateSettingsFields(
  normalized: ReturnType<typeof normalizeEmailSettingsPayload>,
  requireCredentials: boolean,
  hasEffectivePassword: boolean
): string | null {
  if (!normalized.smtpHost || /[\s<>]/.test(normalized.smtpHost)) {
    return "Please provide a valid SMTP Host (e.g., smtp.gmail.com).";
  }
  if (!Number.isInteger(normalized.smtpPort) || normalized.smtpPort < 1 || normalized.smtpPort > 65535) {
    return "SMTP Port must be a valid number between 1 and 65535 (587 for Gmail STARTTLS).";
  }
  if (normalized.smtpPort === 587 && normalized.smtpSecure) {
    return "Port 587 uses STARTTLS encryption. Select STARTTLS (or use port 465 for SSL/TLS).";
  }
  if (normalized.smtpUsername && !isValidEmail(normalized.smtpUsername)) {
    return "SMTP Username must be a valid email address.";
  }
  if (normalized.senderEmail && !isValidEmail(normalized.senderEmail)) {
    return "Sender Email must be a valid email address.";
  }
  if (requireCredentials) {
    if (!normalized.smtpUsername || !isValidEmail(normalized.smtpUsername)) {
      return "A valid Gmail / SMTP Username email address is required.";
    }
    if (!hasEffectivePassword) {
      return "SMTP App Password is required.";
    }
    if (!normalized.senderEmail || !isValidEmail(normalized.senderEmail)) {
      return "A valid Sender Email address is required.";
    }
  }
  return null;
}

export async function saveEmailSettingsToDb(input: SaveEmailSettingsInput): Promise<{
  settings: EmailSettingsAdminView;
  runtime: EmailSettingsRuntimeStatus;
}> {
  const existing = await fetchEmailSettingsRow();
  const normalized = normalizeEmailSettingsPayload(input);

  let encryptedPassword: string | null = existing?.smtp_password_encrypted ?? null;

  if (normalized.clearPassword) {
    encryptedPassword = null;
  } else if (normalized.newPassword) {
    const cleanedForAuth = normalizeSmtpPasswordForAuth(normalized.newPassword);
    if (!cleanedForAuth) {
      throw new Error("SMTP App Password cannot be empty or whitespace only.");
    }
    // Preserve trimmed original password in AES-256-GCM encrypted storage, then verify decryption immediately
    encryptedPassword = encryptSmtpPassword(normalized.newPassword);
    const verifiedPlain = decryptSmtpPassword(encryptedPassword);
    if (verifiedPlain !== normalized.newPassword) {
      throw new Error("AES-256-GCM password encryption round-trip verification failed.");
    }
  } else if (existing?.smtp_password_encrypted && normalized.isEnabled) {
    // Verify existing encrypted password can still be decrypted before enabling
    const existingDecrypted = decryptSmtpPassword(existing.smtp_password_encrypted);
    if (!normalizeSmtpPasswordForAuth(existingDecrypted)) {
      throw new Error("Saved SMTP password is empty. Enter your Gmail App Password and save.");
    }
  }

  const validationError = validateSettingsFields(
    normalized,
    normalized.isEnabled,
    Boolean(encryptedPassword)
  );
  if (validationError) {
    throw new Error(validationError);
  }

  if (existing) {
    await execute(
      `UPDATE email_settings
       SET provider = ?,
           app_name = ?,
           smtp_host = ?,
           smtp_port = ?,
           smtp_secure = ?,
           smtp_username = ?,
           smtp_password_encrypted = ?,
           sender_name = ?,
           sender_email = ?,
           is_enabled = ?,
           updated_at = NOW()
       WHERE id = ?`,
      [
        normalized.provider,
        normalized.appName,
        normalized.smtpHost,
        normalized.smtpPort,
        normalized.smtpSecure ? 1 : 0,
        normalized.smtpUsername,
        encryptedPassword,
        normalized.senderName,
        normalized.senderEmail,
        normalized.isEnabled ? 1 : 0,
        existing.id,
      ]
    );
  } else {
    await execute(
      `INSERT INTO email_settings (
        provider, app_name, smtp_host, smtp_port, smtp_secure,
        smtp_username, smtp_password_encrypted, sender_name, sender_email, is_enabled
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        normalized.provider,
        normalized.appName,
        normalized.smtpHost,
        normalized.smtpPort,
        normalized.smtpSecure ? 1 : 0,
        normalized.smtpUsername,
        encryptedPassword,
        normalized.senderName,
        normalized.senderEmail,
        normalized.isEnabled ? 1 : 0,
      ]
    );
  }

  // Invalidate cached Nodemailer transporter so subsequent sends pick up saved credentials
  cachedTransporter = null;
  cachedTransporterKey = "";

  return getAdminEmailSettingsView();
}

function createSmtpTransporter(cfg: MailConfig): Transporter {
  const cleanUser = cfg.user.trim();
  const cleanPass = normalizeSmtpPasswordForAuth(cfg.pass);

  return nodemailer.createTransport({
    host: cfg.host.trim(),
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cleanUser,
      pass: cleanPass,
    },
    requireTLS: !cfg.secure,
    connectionTimeout: 20000,
    greetingTimeout: 20000,
    socketTimeout: 30000,
    tls: {
      minVersion: "TLSv1.2",
      rejectUnauthorized: true,
    },
  });
}

function getOrCreateTransporter(cfg: MailConfig): Transporter {
  const cleanUser = cfg.user.trim();
  const cleanPass = normalizeSmtpPasswordForAuth(cfg.pass);
  const passDigest = crypto.createHash("sha256").update(cleanPass).digest("hex").slice(0, 12);
  const key = `${cfg.host.trim()}|${cfg.port}|${cfg.secure}|${cleanUser}|${passDigest}`;
  if (cachedTransporter && cachedTransporterKey === key) {
    return cachedTransporter;
  }

  cachedTransporter = createSmtpTransporter(cfg);
  cachedTransporterKey = key;
  return cachedTransporter;
}

export async function verifySmtpConnection(): Promise<{
  ok: boolean;
  configured: boolean;
  errorCode?: string;
  error?: string;
}> {
  const resolved = await resolveEffectiveMailConfig();
  if (!resolved.configured) {
    return {
      ok: false,
      configured: false,
      errorCode: resolved.config.isEnabled ? "SMTP_NOT_CONFIGURED" : "SMTP_DISABLED",
      error: resolved.error || "SMTP configuration is incomplete.",
    };
  }

  const cfg = resolved.config;
  try {
    const transporter = getOrCreateTransporter(cfg);
    await transporter.verify();
    console.info(`[Mail Config] SMTP handshake/STARTTLS verification succeeded (${cfg.host}:${cfg.port}).`);
    return { ok: true, configured: true };
  } catch (err) {
    const safeErr = sanitizeMailErrorMessage(err, cfg.pass);
    console.error("[Mail Error] SMTP verification failed:", {
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      starttls: cfg.starttls,
      user: maskEmail(cfg.user),
      code: safeErr.code,
      responseCode: safeErr.responseCode,
      command: safeErr.command,
      message: safeErr.message,
    });
    return {
      ok: false,
      configured: true,
      errorCode: safeErr.code,
      error: safeErr.message,
    };
  }
}

export async function sendTestSmtpEmail(params: {
  recipientEmail: string;
  override?: SaveEmailSettingsInput;
}): Promise<TestEmailResult> {
  const testedAtIso = new Date().toISOString();
  const recipient = sanitizeHeaderValue(params.recipientEmail);

  if (!isValidEmail(recipient)) {
    return {
      ok: false,
      errorCode: "INVALID_RECIPIENT",
      error: "Please enter a valid test recipient email address.",
      testedAt: testedAtIso,
      lastSuccessfulTestAt: null,
    };
  }

  const existingRow = await fetchEmailSettingsRow();
  const envCfg = getMailConfig();

  let testCfg: MailConfig;
  if (params.override) {
    const normalized = normalizeEmailSettingsPayload(params.override);
    let pass = normalized.newPassword;
    if (!pass && existingRow) {
      try {
        pass = decryptDbRowPassword(existingRow, envCfg);
      } catch (err: any) {
        return {
          ok: false,
          errorCode: "DECRYPT_FAILED",
          error: err?.message || "Failed to decrypt saved SMTP password.",
          testedAt: testedAtIso,
          lastSuccessfulTestAt: toIsoString(existingRow.last_successful_test_at) || null,
        };
      }
    } else if (!pass && !existingRow) {
      pass = envCfg.pass;
    }

    const validationError = validateSettingsFields(normalized, true, Boolean(pass));
    if (validationError) {
      return {
        ok: false,
        errorCode: "VALIDATION_ERROR",
        error: validationError,
        testedAt: testedAtIso,
        lastSuccessfulTestAt: existingRow ? toIsoString(existingRow.last_successful_test_at) || null : null,
      };
    }

    testCfg = {
      provider: normalized.provider,
      appName: normalized.appName,
      host: normalized.smtpHost,
      port: normalized.smtpPort,
      secure: normalized.smtpSecure,
      starttls: !normalized.smtpSecure && normalized.smtpPort === 587,
      user: normalized.smtpUsername,
      pass,
      fromName: normalized.senderName,
      fromEmail: normalized.senderEmail,
      source: "database",
      isEnabled: true,
    };
  } else if (existingRow) {
    let pass = "";
    try {
      pass = decryptDbRowPassword(existingRow, envCfg);
    } catch (err: any) {
      return {
        ok: false,
        errorCode: "DECRYPT_FAILED",
        error: err?.message || "Failed to decrypt saved SMTP password.",
        testedAt: testedAtIso,
        lastSuccessfulTestAt: toIsoString(existingRow.last_successful_test_at) || null,
      };
    }

    const port = Number(existingRow.smtp_port || DEFAULT_SMTP_PORT);
    const secure = Boolean(existingRow.smtp_secure);
    testCfg = {
      provider: String(existingRow.provider || DEFAULT_PROVIDER),
      appName: String(existingRow.app_name || DEFAULT_APP_NAME),
      host: String(existingRow.smtp_host || DEFAULT_SMTP_HOST).trim(),
      port,
      secure,
      starttls: !secure && port === 587,
      user: String(existingRow.smtp_username || "").trim(),
      pass,
      fromName: sanitizeHeaderValue(String(existingRow.sender_name || DEFAULT_APP_NAME)),
      fromEmail: sanitizeHeaderValue(String(existingRow.sender_email || existingRow.smtp_username || "")),
      source: "database",
      isEnabled: true,
    };
  } else {
    testCfg = envCfg;
  }

  const cleanTestUser = testCfg.user.trim();
  const cleanTestPass = normalizeSmtpPasswordForAuth(testCfg.pass);

  if (!testCfg.host || !testCfg.port) {
    return {
      ok: false,
      errorCode: "SMTP_NOT_CONFIGURED",
      error: "SMTP Host and Port are required before testing.",
      testedAt: testedAtIso,
      lastSuccessfulTestAt: existingRow ? toIsoString(existingRow.last_successful_test_at) || null : null,
    };
  }
  if (!cleanTestUser || !isValidEmail(cleanTestUser)) {
    return {
      ok: false,
      errorCode: "INVALID_USERNAME",
      error: "Enter a complete, valid Gmail address as SMTP Username (for example, name@gmail.com).",
      testedAt: testedAtIso,
      lastSuccessfulTestAt: existingRow ? toIsoString(existingRow.last_successful_test_at) || null : null,
    };
  }
  if (!cleanTestPass) {
    return {
      ok: false,
      errorCode: "MISSING_PASSWORD",
      error: "SMTP App Password is not configured. Enter your 16-character Google App Password before testing.",
      testedAt: testedAtIso,
      lastSuccessfulTestAt: existingRow ? toIsoString(existingRow.last_successful_test_at) || null : null,
    };
  }
  if (!isValidEmail(testCfg.fromEmail)) {
    return {
      ok: false,
      errorCode: "INVALID_SENDER_EMAIL",
      error: "Enter a valid Sender Email address before testing.",
      testedAt: testedAtIso,
      lastSuccessfulTestAt: existingRow ? toIsoString(existingRow.last_successful_test_at) || null : null,
    };
  }

  const transporter = createSmtpTransporter({
    ...testCfg,
    user: cleanTestUser,
    pass: cleanTestPass,
  });

  try {
    // Step 4: Explicitly verify SMTP connection & STARTTLS authentication before attempting delivery
    await transporter.verify();

    const appName = testCfg.appName || DEFAULT_APP_NAME;
    const subject = `${appName} - SMTP Configuration Test`;
    const bodyText = `Your ${appName} email configuration is working successfully.`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: linear-gradient(90deg, #0B132B, #0B4F6C); color: #ffffff; padding: 20px 24px;">
          <h2 style="margin: 0; font-size: 18px;">${escapeHtml(appName)}</h2>
          <p style="margin: 4px 0 0; font-size: 12px; color: #FDB813;">SMTP Configuration Test</p>
        </div>
        <div style="padding: 24px; font-size: 14px; line-height: 1.6;">
          <p>${escapeHtml(bodyText)}</p>
          <p style="margin-top: 16px; font-size: 12px; color: #475569;">
            Provider: ${escapeHtml(testCfg.provider)} (${escapeHtml(testCfg.host)}:${testCfg.port}, ${testCfg.secure ? "SSL/TLS" : "STARTTLS"})
          </p>
        </div>
      </div>
    `.trim();

    const info = await transporter.sendMail({
      from: {
        name: testCfg.fromName,
        address: testCfg.fromEmail,
      },
      to: recipient,
      subject: sanitizeHeaderValue(subject),
      text: bodyText,
      html,
      headers: {
        "X-Application-Name": sanitizeHeaderValue(appName),
      },
    });

    if (Array.isArray(info.rejected) && info.rejected.length > 0) {
      throw new Error(`SMTP server rejected recipient: ${info.rejected.join(", ")}`);
    }

    if (existingRow) {
      await execute(
        `UPDATE email_settings
         SET last_test_status = 'success',
             last_test_error = NULL,
             last_tested_at = NOW(),
             last_successful_test_at = NOW()
         WHERE id = ?`,
        [existingRow.id]
      );
    }

    console.info("[Mail] SMTP test email dispatched", {
      appName,
      host: testCfg.host,
      port: testCfg.port,
      fromName: testCfg.fromName,
      fromEmail: maskEmail(testCfg.fromEmail),
      to: maskEmail(recipient),
      messageId: info.messageId,
    });

    return {
      ok: true,
      messageId: info.messageId,
      testedAt: testedAtIso,
      lastSuccessfulTestAt: testedAtIso,
    };
  } catch (err) {
    const safeErr = sanitizeMailErrorMessage(err, testCfg.pass);

    if (existingRow) {
      await execute(
        `UPDATE email_settings
         SET last_test_status = 'failed',
             last_test_error = ?,
             last_tested_at = NOW()
         WHERE id = ?`,
        [safeErr.message.slice(0, 1000), existingRow.id]
      );
    }

    console.error("[Mail Error] SMTP test email failed:", {
      host: testCfg.host,
      port: testCfg.port,
      secure: testCfg.secure,
      starttls: testCfg.starttls,
      user: maskEmail(testCfg.user),
      to: maskEmail(recipient),
      code: safeErr.code,
      responseCode: safeErr.responseCode,
      command: safeErr.command,
      message: safeErr.message,
    });

    return {
      ok: false,
      errorCode: safeErr.code,
      error: safeErr.message,
      testedAt: testedAtIso,
      lastSuccessfulTestAt: existingRow ? toIsoString(existingRow.last_successful_test_at) || null : null,
    };
  }
}

export async function sendApplicationEmail(params: {
  context: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}): Promise<MailSendResult> {
  const resolved = await resolveEffectiveMailConfig();
  const cfg = resolved.config;

  if (!resolved.configured) {
    console.warn(`[Mail Warning] Cannot send ${params.context}: ${resolved.error || "SMTP not configured"}`);
    return {
      ok: false,
      configured: false,
      errorCode: cfg.isEnabled ? "SMTP_NOT_CONFIGURED" : "SMTP_DISABLED",
      error: resolved.error || "SMTP email delivery is not configured.",
    };
  }

  const toAddress = sanitizeHeaderValue(params.to);
  if (!isValidEmail(toAddress)) {
    console.error(`[Mail Error] Invalid recipient email for ${params.context}`);
    return {
      ok: false,
      configured: true,
      errorCode: "INVALID_RECIPIENT",
      error: "Recipient email address is invalid.",
    };
  }

  const replyToClean = params.replyTo ? sanitizeHeaderValue(params.replyTo) : "";
  const safeReplyTo = isValidEmail(replyToClean) ? replyToClean : undefined;

  try {
    const transporter = getOrCreateTransporter(cfg);
    const info = await transporter.sendMail({
      from: {
        name: cfg.fromName,
        address: cfg.fromEmail,
      },
      to: toAddress,
      replyTo: safeReplyTo,
      subject: sanitizeHeaderValue(params.subject),
      text: params.text,
      html: params.html,
      headers: {
        "X-Application-Name": sanitizeHeaderValue(cfg.appName),
      },
    });

    console.info(`[Mail] ${params.context} dispatched`, {
      source: cfg.source,
      appName: cfg.appName,
      fromName: cfg.fromName,
      fromEmail: maskEmail(cfg.fromEmail),
      to: maskEmail(toAddress),
      messageId: info.messageId,
    });

    return {
      ok: true,
      configured: true,
      messageId: info.messageId,
    };
  } catch (err) {
    const safeErr = sanitizeMailErrorMessage(err, cfg.pass);
    console.error(`[Mail Error] Failed to send ${params.context}:`, {
      source: cfg.source,
      appName: cfg.appName,
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      starttls: cfg.starttls,
      user: maskEmail(cfg.user),
      to: maskEmail(toAddress),
      code: safeErr.code,
      responseCode: safeErr.responseCode,
      command: safeErr.command,
      message: safeErr.message,
    });

    return {
      ok: false,
      configured: true,
      errorCode: safeErr.code,
      error: safeErr.message,
    };
  }
}

export async function sendPasswordResetEmail(toEmail: string, resetUrl: string): Promise<MailSendResult> {
  const resolved = await resolveEffectiveMailConfig();
  const appName = resolved.config.appName || DEFAULT_APP_NAME;
  const safeUrl = escapeHtml(resetUrl);

  const text = [
    `${appName} - Password Reset`,
    "",
    `You requested a password reset for ${appName}.`,
    "Open the following link within 30 minutes to set a new password:",
    resetUrl,
    "",
    "If you did not request this reset, you can safely ignore this email.",
  ].join("\n");

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #0B132B; color: #ffffff; padding: 20px 24px;">
        <h2 style="margin: 0; font-size: 18px;">${escapeHtml(appName)}</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #cbd5e1;">${escapeHtml(appName)} Security Notification</p>
      </div>
      <div style="padding: 24px; line-height: 1.6; font-size: 14px;">
        <p>You requested a password reset for <strong>${escapeHtml(appName)}</strong>.</p>
        <p>Use the button below within <strong>30 minutes</strong> to reset your password:</p>
        <p style="margin: 20px 0;">
          <a href="${safeUrl}" style="display: inline-block; background: #0B4F6C; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 20px; border-radius: 8px;">Reset ${escapeHtml(appName)} Password</a>
        </p>
        <p style="font-size: 12px; color: #475569; word-break: break-all;">Direct link: ${safeUrl}</p>
        <p style="font-size: 12px; color: #64748b; margin-top: 20px;">If you did not request this, you can safely ignore this email.</p>
      </div>
    </div>
  `.trim();

  return sendApplicationEmail({
    context: "admin_password_reset",
    to: toEmail,
    subject: `${appName} Admin Password Reset Request`,
    text,
    html,
  });
}

export async function sendLeadNotificationEmail(lead: LeadNotificationPayload): Promise<MailSendResult> {
  const resolved = await resolveEffectiveMailConfig();
  const cfg = resolved.config;
  const appName = cfg.appName || DEFAULT_APP_NAME;
  const recipient = sanitizeHeaderValue(lead.recipientEmail) || cfg.fromEmail || cfg.user || OFFICIAL_CONTACT_EMAIL;

  if (!recipient) {
    return {
      ok: false,
      configured: false,
      errorCode: "NO_RECIPIENT",
      error: "No notification recipient email configured.",
    };
  }

  const isNewsletter = lead.source === "footer_newsletter";
  const subject = isNewsletter
    ? `[${appName}] New Newsletter Subscription: ${lead.email}`
    : `[${appName}] New ${lead.propertyType || "Solar"} Inquiry from ${lead.fullName}`;

  const text = [
    `${appName} - Lead Notification`,
    "----------------------------------------",
    ...(lead.leadId ? [`Lead ID: #${lead.leadId}`] : []),
    `Source: ${lead.source || "website"}`,
    `Full Name: ${lead.fullName}`,
    `Email: ${lead.email}`,
    `Phone: ${lead.phone}`,
    `City / Address: ${lead.city || "N/A"}`,
    `Service Type: ${lead.serviceType || "General Inquiry"}`,
    `Property Type: ${lead.propertyType || "Residential"}`,
    "",
    "Message:",
    lead.message || "(No additional message)",
  ].join("\n");

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(90deg, #0B132B, #0B4F6C); color: #ffffff; padding: 20px 24px;">
        <h2 style="margin: 0; font-size: 18px;">${escapeHtml(appName)}</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #FDB813;">${isNewsletter ? "New Newsletter Subscriber" : "New Solar Consultation Request"}</p>
      </div>
      <div style="padding: 24px; font-size: 14px; line-height: 1.55;">
        <table style="width: 100%; border-collapse: collapse;">
          ${lead.leadId ? `<tr><td style="padding: 8px 0; font-weight: bold; width: 150px; color: #475569;">Lead ID</td><td style="padding: 8px 0;">#${lead.leadId}</td></tr>` : ""}
          <tr><td style="padding: 8px 0; font-weight: bold; width: 150px; color: #475569;">Source</td><td style="padding: 8px 0;">${escapeHtml(lead.source || "website")}</td></tr>
          <tr><td style="padding: 8px 0; font-weight: bold; color: #475569;">Name</td><td style="padding: 8px 0;">${escapeHtml(lead.fullName)}</td></tr>
          <tr><td style="padding: 8px 0; font-weight: bold; color: #475569;">Email</td><td style="padding: 8px 0;"><a href="mailto:${escapeHtml(lead.email)}">${escapeHtml(lead.email)}</a></td></tr>
          <tr><td style="padding: 8px 0; font-weight: bold; color: #475569;">Phone</td><td style="padding: 8px 0;">${escapeHtml(lead.phone)}</td></tr>
          <tr><td style="padding: 8px 0; font-weight: bold; color: #475569;">City / Location</td><td style="padding: 8px 0;">${escapeHtml(lead.city || "N/A")}</td></tr>
          <tr><td style="padding: 8px 0; font-weight: bold; color: #475569;">Service</td><td style="padding: 8px 0;">${escapeHtml(lead.serviceType || "General")}</td></tr>
          <tr><td style="padding: 8px 0; font-weight: bold; color: #475569;">Property Type</td><td style="padding: 8px 0;">${escapeHtml(lead.propertyType || "Residential")}</td></tr>
        </table>
        <div style="margin-top: 16px; padding: 14px; background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">
          <div style="font-size: 12px; font-weight: bold; color: #475569; margin-bottom: 6px;">Message / Inquiry Notes</div>
          <div style="white-space: pre-wrap;">${escapeHtml(lead.message || "(No additional message)")}</div>
        </div>
      </div>
      <div style="background: #f8fafc; padding: 12px 24px; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0;">
        Sent automatically by ${escapeHtml(appName)} notification service.
      </div>
    </div>
  `.trim();

  return sendApplicationEmail({
    context: `lead_notification(${lead.source || "website"})`,
    to: recipient,
    replyTo: lead.email,
    subject,
    text,
    html,
  });
}
