const fs = require("node:fs");
const path = require("node:path");

const bundlePath = path.resolve(__dirname, "dist", "server.cjs");
if (!fs.existsSync(bundlePath)) {
  console.error(
    '[Startup Error] Missing compiled server bundle at "dist/server.cjs". Run "npm run build" before starting the server.'
  );
  process.exit(1);
}

require(bundlePath);
