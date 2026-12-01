import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

let envLoaded = false;

function stripWrappingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function loadServerEnv(): void {
  if (envLoaded) return;
  envLoaded = true;

  const entryDir = process.argv[1] ? path.dirname(path.resolve(process.argv[1])) : process.cwd();
  const candidates = Array.from(
    new Set([
      path.resolve(process.cwd(), ".env"),
      path.resolve(entryDir, ".env"),
      path.resolve(entryDir, "..", ".env"),
    ])
  );

  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    try {
      const parsed = dotenv.parse(fs.readFileSync(envPath, "utf-8"));
      for (const [key, val] of Object.entries(parsed)) {
        const current = process.env[key];
        // Never overwrite non-empty runtime variables injected by Hostinger/shell,
        // but fill missing or empty string placeholders from .env.
        if (current === undefined || current.trim() === "") {
          process.env[key] = val;
        }
      }
      break;
    } catch (err: any) {
      console.warn(`[Env] Could not parse ${envPath}:`, err?.message || err);
    }
  }
}

export function getEnvString(key: string, defaultValue = ""): string {
  loadServerEnv();
  const raw = process.env[key];
  if (raw === undefined || raw === null) return defaultValue;
  const cleaned = stripWrappingQuotes(String(raw));
  return cleaned || defaultValue;
}

export function getEnvBool(key: string, defaultValue = false): boolean {
  const val = getEnvString(key, "");
  if (!val) return defaultValue;
  const lower = val.toLowerCase();
  if (["true", "1", "yes", "on"].includes(lower)) return true;
  if (["false", "0", "no", "off"].includes(lower)) return false;
  return defaultValue;
}

loadServerEnv();
