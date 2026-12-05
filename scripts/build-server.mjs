import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

const outFile = path.resolve(rootDir, "dist", "server.cjs");
const frontendIndex = path.resolve(rootDir, "dist", "index.html");

if (!fs.existsSync(frontendIndex)) {
  throw new Error('Expected Vite output "dist/index.html" to exist before bundling server.');
}

await esbuild.build({
  entryPoints: [path.resolve(rootDir, "server.ts")],
  bundle: true,
  platform: "node",
  format: "cjs",
  packages: "external",
  sourcemap: true,
  outfile: outFile,
});

if (!fs.existsSync(outFile)) {
  throw new Error('esbuild completed without creating "dist/server.cjs".');
}

console.log("Built dist/server.cjs successfully.");
