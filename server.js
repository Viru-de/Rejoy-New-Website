import { createRequire } from "node:module";

// Synchronous ESM wrapper with zero top-level await so Hostinger's lsnode.js require("./server.js")
// never throws ERR_REQUIRE_ASYNC_MODULE under Node.js 22 with package.json "type": "module".
const require = createRequire(import.meta.url);
require("./server.cjs");
