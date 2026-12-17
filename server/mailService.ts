import crypto from "node:crypto";
import nodemailer, { type Transporter } from "nodemailer";
import { getEnvBool, getEnvString } from "./env.js";

const DEFAULT_APP_NAME = "Rejoy Solar Power";
const DEFAULT_SMTP_HOST = "smtp.gmail.com";
const DEFAULT_SMTP_PORT = 587;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface MailConfig {
  appName: string;
  host: string;
  port: number;
  secure: boolean;
  starttls: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromEmail: string;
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

function sanitizeMailErrorMessage(err: unknown, secretPass: string): {
  code: string;
  responseCode?: number;
  command?: string;
  message: string;
} {
  const anyErr = err as any;
  const code = typeof anyErr?.code === "string" ? anyErr.code : "SMTP_ERROR";
  const responseCode = typeof anyErr?.responseCode === "number" ? anyErr.responseCode : undefined;
  const command = typeof anyErr?.command === "string" ? anyErr.command : undefined;

  let msg = typeof anyErr?.message === "string" ? anyErr.message : String(err || "Unknown SMTP error");

  if (secretPass) {
    msg = msg.split(secretPass).join("[REDACTED]");
    const base64Pass = Buffer.from(secretPass, "utf8").toString("base64");
    if (base64Pass) {
      msg = msg.split(base64Pass).join("[REDACTED]");
    }
  }

  // Also strip AUTH PLAIN/LOGIN base64 tokens if present
  msg = msg.replace(/(AUTH\s+(?:PLAIN|LOGIN)\s+)[A-Za-z0-9+/=]+/gi, "$1[REDACTED]");

  if (code === "EAUTH" || responseCode === 535) {
    msg = `${msg} (Check SMTP_USER and Gmail App Password in SMTP_PASS)`;
  }

  return { code, responseCode, command, message: msg };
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
  const user = getEnvString("SMTP_USER", "");
  const pass = getEnvString("SMTP_PASS", "");
  const fromName = sanitizeHeaderValue(getEnvString("MAIL_FROM_NAME", appName)) || appName;
  const fromEmail = sanitizeHeaderValue(
    getEnvString("MAIL_FROM", "") || getEnvString("SMTP_FROM", "") || user
  );

  return {
    appName,
    host,
    port,
    secure,
    starttls,
    user,
    pass,
    fromName,
    fromEmail,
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
    console.warn("[Mail Config] SMTP email delivery is inactive:", {
      appName: status.appName,
      host: status.host,
      port: status.port,
      secure: status.secure,
      starttls: status.starttls,
      fromName: status.fromName,
      missingEnvVars: status.missingEnvVars,
      warnings: status.warnings,
    });
  } else {
    console.info("[Mail Config] Gmail SMTP ready:", {
      appName: status.appName,
      host: status.host,
      port: status.port,
      secure: status.secure,
      starttls: status.starttls,
      user: maskEmail(cfg.user),
      fromName: cfg.fromName,
      fromEmail: maskEmail(cfg.fromEmail),
      passConfigured: true,
      warnings: status.warnings,
    });
  }

  return status;
}

function getOrCreateTransporter(cfg: MailConfig): Transporter {
  const passDigest = crypto.createHash("sha256").update(cfg.pass).digest("hex").slice(0, 12);
  const key = `${cfg.host}|${cfg.port}|${cfg.secure}|${cfg.user}|${passDigest}`;
  if (cachedTransporter && cachedTransporterKey === key) {
    return cachedTransporter;
  }

  cachedTransporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    requireTLS: cfg.starttls,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    tls: {
      minVersion: "TLSv1.2",
      rejectUnauthorized: true,
    },
  });
  cachedTransporterKey = key;
  return cachedTransporter;
}

export async function verifySmtpConnection(): Promise<{
  ok: boolean;
  configured: boolean;
  errorCode?: string;
  error?: string;
}> {
  const status = validateMailConfig();
  if (!status.configured) {
    return {
      ok: false,
      configured: false,
      errorCode: "SMTP_NOT_CONFIGURED",
      error: `Missing required SMTP configuration: ${status.missingEnvVars.join(", ") || "invalid credentials"}`,
    };
  }

  const cfg = getMailConfig();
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

export async function sendApplicationEmail(params: {
  context: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}): Promise<MailSendResult> {
  const status = validateMailConfig();
  const cfg = getMailConfig();

  if (!status.configured) {
    console.warn(`[Mail Warning] Cannot send ${params.context}: SMTP credentials missing`, {
      missingEnvVars: status.missingEnvVars,
    });
    return {
      ok: false,
      configured: false,
      errorCode: "SMTP_NOT_CONFIGURED",
      error: `SMTP not configured (${status.missingEnvVars.join(", ")})`,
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
  const appName = getAppName();
  const safeUrl = escapeHtml(resetUrl);

  const text = [
    `${appName} - Admin Password Reset`,
    "",
    `You requested a password reset for the ${appName} Admin Panel.`,
    "Open the following link within 30 minutes to set a new password:",
    resetUrl,
    "",
    "If you did not request this reset, you can safely ignore this email.",
  ].join("\n");

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #0B132B; color: #ffffff; padding: 20px 24px;">
        <h2 style="margin: 0; font-size: 18px;">${escapeHtml(appName)}</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #cbd5e1;">Admin Panel Security Notification</p>
      </div>
      <div style="padding: 24px; line-height: 1.6; font-size: 14px;">
        <p>You requested a password reset for the <strong>${escapeHtml(appName)}</strong> Admin Panel.</p>
        <p>Use the button below within <strong>30 minutes</strong> to reset your password:</p>
        <p style="margin: 20px 0;">
          <a href="${safeUrl}" style="display: inline-block; background: #0B4F6C; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 20px; border-radius: 8px;">Reset Admin Password</a>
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
  const cfg = getMailConfig();
  const appName = cfg.appName;
  const recipient = sanitizeHeaderValue(lead.recipientEmail) || cfg.fromEmail || cfg.user;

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
    `${appName} - Website Lead Notification`,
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
        <p style="margin: 4px 0 0; font-size: 12px; color: #FDB813;">${isNewsletter ? "New Newsletter Subscriber" : "New Website Solar Consultation Request"}</p>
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
        Sent automatically by ${escapeHtml(appName)} website notification service.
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
