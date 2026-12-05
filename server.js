import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const bundlePath = path.resolve(__dirname, "dist", "server.cjs");
const frontendEntryPath = path.resolve(__dirname, "dist", "index.html");

// Safety fallback if a host runs `node server.js` without executing a separate build step first
if (!fs.existsSync(bundlePath) || !fs.existsSync(frontendEntryPath)) {
  console.warn(
    '[Startup] Production build output missing ("dist/server.cjs" or "dist/index.html"). Running "npm run build" before starting Express...'
  );
  try {
    execSync("npm run build", { cwd: __dirname, stdio: "inherit" });
  } catch (npmErr) {
    console.warn('[Startup] "npm run build" failed, attempting programmatic Vite + esbuild build...');
    try {
      const { build: viteBuild } = await import("vite");
      const esbuild = await import("esbuild");
      await viteBuild({ root: __dirname });
      await esbuild.build({
        entryPoints: [path.resolve(__dirname, "server.ts")],
        bundle: true,
        platform: "node",
        format: "cjs",
        packages: "external",
        sourcemap: true,
        outfile: bundlePath,
      });
    } catch (apiErr) {
      console.error('[Startup Error] Automatic build failed:', apiErr?.message || npmErr?.message || apiErr);
      process.exit(1);
    }
  }
}

if (!fs.existsSync(bundlePath)) {
  console.error(
    '[Startup Error] Missing compiled Express server bundle at "dist/server.cjs". Configure Build command: "npm run build".'
  );
  process.exit(1);
}

if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = "production";
}

const require = createRequire(import.meta.url);
require(bundlePath);
