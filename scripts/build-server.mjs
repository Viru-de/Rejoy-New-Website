import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

const serverEntry = path.resolve(rootDir, "server.ts");
const outFile = path.resolve(rootDir, "dist", "server.cjs");
const frontendIndex = path.resolve(rootDir, "dist", "index.html");

function assertNonEmptyFile(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required build artifact: ${label} (expected at ${filePath}).`);
  }
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size <= 0) {
    throw new Error(`Build artifact is empty or not a regular file: ${label} (${filePath}).`);
  }
  return stat.size;
}

async function main() {
  const indexBytes = assertNonEmptyFile(frontendIndex, "dist/index.html");
  assertNonEmptyFile(serverEntry, "server.ts");

  await esbuild.build({
    entryPoints: [serverEntry],
    bundle: true,
    platform: "node",
    format: "cjs",
    packages: "external",
    sourcemap: true,
    outfile: outFile,
  });

  const serverBytes = assertNonEmptyFile(outFile, "dist/server.cjs");
  console.log(
    `[Build] Verified production artifacts: dist/index.html (${indexBytes} bytes), dist/server.cjs (${serverBytes} bytes).`
  );
}

main().catch((err) => {
  console.error("[Build Error]", err?.message || err);
  process.exit(1);
});
