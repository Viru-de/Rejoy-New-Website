import crypto from "node:crypto";
import { getEnvString } from "./env.js";

const CIPHER_ALGORITHM = "aes-256-gcm";
const CIPHER_VERSION = "v1";
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;

function resolveEncryptionKeyBuffer(): Buffer | null {
  const raw =
    getEnvString("SMTP_ENCRYPTION_KEY", "") ||
    getEnvString("APP_ENCRYPTION_KEY", "");

  if (!raw) {
    return null;
  }

  // Exact 64-character hex string -> 32 raw bytes
  if (/^[0-9a-f]{64}$/i.test(raw)) {
    return Buffer.from(raw, "hex");
  }

  // Base64-encoded 32-byte key
  try {
    const b64 = Buffer.from(raw, "base64");
    if (b64.length === 32 && b64.toString("base64").replace(/=+$/, "") === raw.replace(/=+$/, "")) {
      return b64;
    }
  } catch {
    // Fall through to length check / SHA-256 derivation
  }

  if (raw.length < 16) {
    throw new Error(
      "SMTP_ENCRYPTION_KEY must be at least 16 characters (recommended: 64-character hex string generated via crypto.randomBytes(32).toString('hex'))."
    );
  }

  return crypto.createHash("sha256").update(raw, "utf8").digest();
}

export function hasSmtpEncryptionKey(): boolean {
  try {
    return resolveEncryptionKeyBuffer() !== null;
  } catch {
    return false;
  }
}

export function encryptSmtpPassword(plaintext: string): string {
  const key = resolveEncryptionKeyBuffer();
  if (!key) {
    throw new Error(
      "SMTP_ENCRYPTION_KEY environment variable is not configured on the server. Set SMTP_ENCRYPTION_KEY before saving an SMTP App Password."
    );
  }

  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(CIPHER_ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${CIPHER_VERSION}:${iv.toString("base64")}:${authTag.toString("base64")}:${ciphertext.toString("base64")}`;
}

export function decryptSmtpPassword(payload: string): string {
  const key = resolveEncryptionKeyBuffer();
  if (!key) {
    throw new Error(
      "SMTP_ENCRYPTION_KEY environment variable is missing; stored SMTP password cannot be decrypted."
    );
  }

  const parts = String(payload || "").split(":");
  if (parts.length !== 4 || parts[0] !== CIPHER_VERSION) {
    throw new Error("Stored SMTP password format is invalid or corrupted.");
  }

  const iv = Buffer.from(parts[1], "base64");
  const authTag = Buffer.from(parts[2], "base64");
  const ciphertext = Buffer.from(parts[3], "base64");

  if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES) {
    throw new Error("Stored SMTP password authentication metadata is invalid.");
  }

  try {
    const decipher = crypto.createDecipheriv(CIPHER_ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return plaintext.toString("utf8");
  } catch {
    throw new Error(
      "Failed to decrypt stored SMTP password (verify SMTP_ENCRYPTION_KEY matches the key used when saving)."
    );
  }
}
