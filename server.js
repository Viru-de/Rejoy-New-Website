import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const bundlePath = path.resolve(__dirname, "dist", "server.cjs");
const frontendEntryPath = path.resolve(__dirname, "dist", "index.html");

if (!fs.existsSync(bundlePath)) {
  console.error(
    '[Startup Error] Missing compiled Express server bundle at "dist/server.cjs". Run "npm run build" before starting server.js.'
  );
  process.exit(1);
}

if (!fs.existsSync(frontendEntryPath)) {
  console.warn(
    '[Startup Warning] Missing built frontend at "dist/index.html". Run "npm run build" to generate frontend assets.'
  );
}

if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = "production";
}

const require = createRequire(import.meta.url);
require(bundlePath);
