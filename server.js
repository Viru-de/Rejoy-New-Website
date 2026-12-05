import { createRequire } from "node:module";

// Synchronous wrapper delegating to the CommonJS production entry point (no build logic, no top-level await).
const require = createRequire(import.meta.url);
require("./server.cjs");
