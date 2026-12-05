const fs = require("node:fs");
const path = require("node:path");

const bundlePath = path.resolve(__dirname, "dist", "server.cjs");
const frontendEntryPath = path.resolve(__dirname, "dist", "index.html");

function isNonEmptyFile(filePath) {
  try {
    return fs.existsSync(filePath) && fs.statSync(filePath).size > 0;
  } catch {
    return false;
  }
}

const missing = [];
if (!isNonEmptyFile(bundlePath)) {
  missing.push("dist/server.cjs");
}
if (!isNonEmptyFile(frontendEntryPath)) {
  missing.push("dist/index.html");
}

if (missing.length > 0) {
  console.error(
    `[Startup Error] Missing required production build artifact(s): ${missing.join(", ")}. Run "npm run build" before starting the server.`
  );
  process.exit(1);
}

if (!process.env.NODE_ENV || process.env.NODE_ENV === "development") {
  process.env.NODE_ENV = "production";
}

require(bundlePath);
