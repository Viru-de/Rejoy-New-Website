const { execFileSync, execSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const bundlePath = path.resolve(__dirname, "dist", "server.cjs");
const frontendEntryPath = path.resolve(__dirname, "dist", "index.html");

function ensureBuiltSync() {
  if (fs.existsSync(bundlePath) && fs.existsSync(frontendEntryPath)) {
    return;
  }

  console.warn(
    '[Startup] Production build output missing ("dist/server.cjs" or "dist/index.html"). Running synchronous production build...'
  );

  try {
    execSync("npm run build", { cwd: __dirname, stdio: "inherit" });
    return;
  } catch (npmErr) {
    console.warn('[Startup] "npm run build" failed, attempting direct Vite + esbuild CLI invocation...');
    try {
      const vitePkgDir = path.dirname(require.resolve("vite/package.json", { paths: [__dirname] }));
      const vitePkg = JSON.parse(fs.readFileSync(path.join(vitePkgDir, "package.json"), "utf8"));
      const viteBinRel = typeof vitePkg.bin === "string" ? vitePkg.bin : vitePkg.bin?.vite;
      if (!viteBinRel) {
        throw new Error("Unable to locate vite CLI binary.");
      }
      execFileSync(process.execPath, [path.resolve(vitePkgDir, viteBinRel), "build"], {
        cwd: __dirname,
        stdio: "inherit",
      });

      const esbuildPkgDir = path.dirname(
        require.resolve("esbuild/package.json", { paths: [__dirname, vitePkgDir] })
      );
      const esbuildPkg = JSON.parse(fs.readFileSync(path.join(esbuildPkgDir, "package.json"), "utf8"));
      const esbuildBinRel = typeof esbuildPkg.bin === "string" ? esbuildPkg.bin : esbuildPkg.bin?.esbuild;
      if (!esbuildBinRel) {
        throw new Error("Unable to locate esbuild CLI binary.");
      }
      execFileSync(
        process.execPath,
        [
          path.resolve(esbuildPkgDir, esbuildBinRel),
          "server.ts",
          "--bundle",
          "--platform=node",
          "--format=cjs",
          "--packages=external",
          "--sourcemap",
          `--outfile=${bundlePath}`,
        ],
        { cwd: __dirname, stdio: "inherit" }
      );
    } catch (directErr) {
      console.error(
        "[Startup Error] Automatic production build failed:",
        directErr?.message || npmErr?.message || directErr
      );
      process.exit(1);
    }
  }
}

ensureBuiltSync();

if (!fs.existsSync(bundlePath)) {
  console.error(
    '[Startup Error] Missing compiled server bundle at "dist/server.cjs". Run "npm run build" before starting the server.'
  );
  process.exit(1);
}

if (!process.env.NODE_ENV || process.env.NODE_ENV === "development") {
  process.env.NODE_ENV = "production";
}

require(bundlePath);
