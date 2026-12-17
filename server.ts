import "./server/env.js";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";

import { execute, getDbStatus, getMysqlConfig, initDatabase, isDbReady, UPLOADS_DIR } from "./server/db.js";
import { logProvisionEnvDiagnostics, registerAuthRoutes, syncEnvAdmin } from "./server/auth.js";
import { registerPublicRoutes } from "./server/routes/publicRoutes.js";
import { registerAdminRoutes } from "./server/routes/adminRoutes.js";
import { injectSeoIntoHtml, resolveRedirectForPath } from "./server/cmsService.js";
import { scheduleAutomaticBackups } from "./server/backupService.js";
import {
  getAppName,
  validateMailConfig,
  validateMailConfigOnStartup,
  verifySmtpConnection,
} from "./server/mailService.js";

const app = express();
const rawPort = (process.env.PORT || "").trim();
const LISTEN_TARGET: number | string =
  rawPort && Number.isNaN(Number(rawPort)) ? rawPort : Number(rawPort) || 3000;

let dbInitState: "pending" | "ready" | "degraded" = "pending";
let dbInitPromise: Promise<boolean> | null = null;

async function waitForDbInitWindow(maxWaitMs = 1500): Promise<void> {
  if (dbInitState !== "pending" || !dbInitPromise) return;
  await Promise.race([
    dbInitPromise.then(() => undefined).catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, maxWaitMs)),
  ]);
}

const runningCompiledBundle =
  (typeof __filename !== "undefined" && __filename.endsWith(".cjs")) ||
  path.basename(process.argv[1] || "").endsWith(".cjs");
const isProduction =
  process.env.FORCE_VITE_DEV !== "true" &&
  (runningCompiledBundle || process.env.NODE_ENV === "production");

function resolveBuildId(): string {
  if (process.env.REJOY_BUILD_ID) return process.env.REJOY_BUILD_ID;
  if (runningCompiledBundle && typeof __filename !== "undefined") {
    try {
      return `bundle-${fs.statSync(__filename).mtime.toISOString()}`;
    } catch {
      return "bundle-unknown";
    }
  }
  return "dev-tsx";
}

const SERVER_BUILD_ID = resolveBuildId();

function resolveDistDir(): string {
  const candidates = [
    path.join(process.cwd(), "dist"),
    ...(typeof __dirname !== "undefined" ? [__dirname, path.resolve(__dirname, "..", "dist")] : []),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "index.html"))) {
      return dir;
    }
  }
  return path.join(process.cwd(), "dist");
}

app.set("trust proxy", 1);
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Safe /api HTTP diagnostics (logs path, matched route, status, Content-Type, DB status & build ID; never logs secrets)
app.use("/api", (req, res, next) => {
  res.setHeader("X-Rejoy-Server", "express");
  res.setHeader("X-Rejoy-Build", SERVER_BUILD_ID);
  const cleanPath = (req.originalUrl || req.url || "").split("?")[0];
  res.on("finish", () => {
    const contentType = String(res.getHeader("content-type") || "unset");
    const isJson = contentType.toLowerCase().includes("application/json");
    const routePath = req.route?.path ? String(req.route.path) : "";
    const matchedRoute = routePath
      ? routePath.startsWith("/api")
        ? routePath
        : `/api/admin${routePath}`
      : res.statusCode === 404
        ? "unmatched(/api 404)"
        : "middleware-guard";

    if (
      cleanPath.startsWith("/api/admin/auth") ||
      cleanPath.startsWith("/api/cms/") ||
      cleanPath === "/api/health" ||
      !isJson ||
      res.statusCode >= 400
    ) {
      console.info(
        `[API Diag] ${req.method} ${cleanPath} | matched=${matchedRoute} | status=${res.statusCode} | contentType=${contentType} | dbReady=${isDbReady()} | build=${SERVER_BUILD_ID}`
      );
    }
  });
  next();
});

// Serve uploaded CMS media files with strict security headers
app.use(
  "/uploads",
  express.static(UPLOADS_DIR, {
    setHeaders: (res) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'"
      );
      res.setHeader("Cache-Control", "public, max-age=604800");
    },
  })
);

// Initialize Gemini Client
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
};

// API Health Check
app.get("/api/health", (_req, res) => {
  const distPath = resolveDistDir();
  const dbStatus = getDbStatus();
  const dbCfg = getMysqlConfig();
  const mailStatus = validateMailConfig();
  res.json({
    status: "ok",
    appName: getAppName(),
    server: "express",
    runtime: runningCompiledBundle ? "dist/server.cjs" : "server.ts",
    mode: isProduction ? "production" : "development",
    buildId: SERVER_BUILD_ID,
    database: dbStatus.connected ? "connected" : "disconnected",
    dbInitState,
    databaseNameConfigured: Boolean(dbCfg.database),
    routesRegistered: true,
    apiPrefix: "/api",
    distIndexExists: fs.existsSync(path.join(distPath, "index.html")),
    hasGeminiKey: !!process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY",
    smtp: {
      configured: mailStatus.configured,
      host: mailStatus.host,
      port: mailStatus.port,
      secure: mailStatus.secure,
      starttls: mailStatus.starttls,
      fromName: mailStatus.fromName,
      missingEnvVars: mailStatus.missingEnvVars,
    },
    db: dbStatus,
    timestamp: new Date().toISOString(),
  });
});

// AI Solar Assistant Chatbot API
app.post("/api/chat", async (req, res) => {
  try {
    const { message } = req.body;
    if (!message) {
      return res.status(400).json({ error: "Message is required" });
    }

    const ai = getGeminiClient();

    if (!ai) {
      const lower = message.toLowerCase();
      let reply =
        "Welcome to Rejoy Solar Power! I am your AI Clean Energy Consultant for Chhattisgarh. How can I assist with your residential rooftop solar, PM Surya Ghar subsidy, or commercial solar installation today?";

      if (lower.includes("cost") || lower.includes("price") || lower.includes("quote") || lower.includes("calculator")) {
        reply =
          "In Chhattisgarh, residential solar installation costs around ₹50,000–₹55,000 per kW before PM Surya Ghar subsidies. With the ₹78,000 PM Surya Ghar Govt. subsidy for a 3kW system, your net cost is approximately ₹87,000 with a payback period of just 2.5 to 3 years! Try our CSPDCL Solar Savings Calculator or request a free site survey in Raipur/Bhilai/Bilaspur.";
      } else if (
        lower.includes("subsidy") ||
        lower.includes("government") ||
        lower.includes("pm surya ghar") ||
        lower.includes("creda")
      ) {
        reply =
          "Under the PM Surya Ghar: Muft Bijli Yojana in Chhattisgarh, residential homeowners receive direct bank subsidies: ₹30,000 for 1kW, ₹60,000 for 2kW, and ₹78,000 for 3kW or higher systems. Rejoy Solar handles 100% of your CREDA & National Portal subsidy documentation!";
      } else if (lower.includes("commercial") || lower.includes("industrial") || lower.includes("factory")) {
        reply =
          "Rejoy Solar Power specializes in megawatt-scale industrial solar EPC, commercial rooftop plants, and CSPDCL HT net-metering across Chhattisgarh (Raipur, Bhilai, Korba, Bilaspur). Commercial projects enjoy 40% accelerated tax depreciation and up to 90% power bill reduction. Call +91 88899 88812 for a commercial site audit.";
      } else if (lower.includes("battery") || lower.includes("storage") || lower.includes("backup")) {
        reply =
          "We install high-reliability LFP lithium-ion hybrid solar battery storage systems with smart CSPDCL grid sync to ensure uninterrupted 24/7 power during load shedding.";
      } else if (
        lower.includes("contact") ||
        lower.includes("whatsapp") ||
        lower.includes("phone") ||
        lower.includes("address")
      ) {
        reply =
          "You can reach Rejoy Solar Power directly at +91 88899 88812 or +91 93000 93000, or visit our headquarters at Tatibandh Chowk, Near AIIMS, GE Road, Raipur, Chhattisgarh 492099.";
      }

      return res.json({ reply, isFallback: true });
    }

    const systemInstruction = `You are Rejoy Solar AI, the chief renewable energy consultant for Rejoy Solar Power Pvt. Ltd. (Chhattisgarh's leading CREDA-approved solar EPC company based in Raipur).
You provide expert, accurate, polite, and persuasive guidance on PM Surya Ghar subsidies (₹78,000 max subsidy), CSPDCL net metering, residential rooftop solar, commercial solar EPC, industrial plants, solar pumps, and battery storage across Chhattisgarh (Raipur, Bhilai, Durg, Bilaspur, Korba, etc.).
Keep answers clear, professional, structured, and helpful. Always encourage users to book a free site survey or use our online ROI calculator.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: message,
      config: {
        systemInstruction,
        temperature: 0.7,
      },
    });

    const reply =
      response.text || "Thank you for reaching out to Rejoy Solar Power. Our solar consultant is preparing your detailed quote.";
    res.json({ reply });
  } catch (error: any) {
    console.error("Gemini Chat API Error:", error);
    res.status(500).json({
      error: "Failed to generate AI response",
      details: error.message,
    });
  }
});

// AI Solar Recommendation Engine API
app.post("/api/solar-recommendation", async (req, res) => {
  try {
    const { propertyType, billAmount, unitsConsumed, roofArea, roofType, city, provider } = req.body;

    const ai = getGeminiClient();

    const bill = Number(billAmount) || 8000;
    const roof = Number(roofArea) || 600;
    const estUnits = unitsConsumed ? Number(unitsConsumed) : Math.round(bill / 7.5);

    const recommendedKw = Math.max(1, Math.min(Math.round((estUnits / 120) * 10) / 10, Math.floor(roof / 80)));
    const panelsCount = Math.ceil((recommendedKw * 1000) / 540);
    const estRoofNeeded = panelsCount * 30;
    const estAnnualGen = Math.round(recommendedKw * 1450);
    const estAnnualSavings = Math.round(estAnnualGen * 8.5);
    const estCost = Math.round(recommendedKw * 52000);
    const estSubsidy = recommendedKw <= 3 ? Math.round(estCost * 0.35) : Math.round(estCost * 0.25);
    const netCost = estCost - estSubsidy;
    const paybackYears = (netCost / estAnnualSavings).toFixed(1);
    const co2ReductionTons = (estAnnualGen * 0.00082).toFixed(1);

    let aiAnalysisText = "";

    if (ai) {
      try {
        const prompt = `Analyze this solar property input and give 3 bullet points of high-value advice:
Property: ${propertyType}, Monthly Bill: ₹${bill}, Units: ${estUnits} kWh, Roof Area: ${roof} sq.ft (${roofType}), Location: ${city}, Provider: ${provider}.
Recommended Capacity: ${recommendedKw} kW (${panelsCount} panels).
Keep the advice concise, corporate, encouraging, and technically sound.`;

        const response = await ai.models.generateContent({
          model: "gemini-3.6-flash",
          contents: prompt,
        });

        aiAnalysisText = response.text || "";
      } catch (err) {
        console.warn("AI recommendation text gen failed, using fallback summary", err);
      }
    }

    if (!aiAnalysisText) {
      aiAnalysisText =
        `• Excellent solar potential identified for your ${propertyType} property in ${city || "your region"}.\n` +
        `• A ${recommendedKw} kW grid-tied solar system with ${panelsCount} high-efficiency bifacial panels will offset up to 90% of your energy costs.\n` +
        `• Your estimated payback period is approx ${paybackYears} years, yielding 20+ years of free clean energy.`;
    }

    if (isDbReady()) {
      try {
        await execute(
          `INSERT INTO solar_recommendations
            (property_type, monthly_bill, units_consumed, roof_area, roof_type, city, provider, recommended_kw, estimated_cost, subsidy_amount, net_cost, annual_savings, payback_years, ai_analysis)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            String(propertyType || "Residential").slice(0, 64),
            Math.round(bill),
            Math.round(estUnits),
            Math.round(roof),
            String(roofType || "").slice(0, 64),
            String(city || "").slice(0, 128),
            String(provider || "").slice(0, 128),
            recommendedKw,
            estCost,
            estSubsidy,
            netCost,
            estAnnualSavings,
            String(paybackYears),
            aiAnalysisText,
          ]
        );
      } catch (dbErr) {
        console.warn("Failed to persist solar recommendation:", dbErr);
      }
    }

    res.json({
      propertyType,
      recommendedKw,
      panelsCount,
      estRoofNeeded,
      inverterSizeKw: Math.ceil(recommendedKw * 1.1),
      batteryRecommendation: recommendedKw > 5 ? "10kWh Lithium LFP Smart Storage" : "Optional 5kWh LFP Battery Backup",
      estAnnualGenKwh: estAnnualGen,
      co2ReductionTons,
      estGrossCost: estCost,
      estSubsidy,
      netInvestment: netCost,
      estAnnualSavings,
      est25YrSavings: Math.round(estAnnualSavings * 25 * 1.03),
      paybackYears,
      timelineDays: propertyType === "Industrial" ? "14 - 21 Days" : "5 - 7 Days",
      aiAnalysis: aiAnalysisText,
    });
  } catch (error: any) {
    res.status(500).json({ error: "Failed to calculate recommendation", details: error.message });
  }
});

// Guard CMS & Lead endpoints cleanly if MySQL is unavailable (except /api/cms/bootstrap and /api/admin/auth/initialize which handle DB state directly)
app.use(["/api/cms", "/api/admin", "/api/leads", "/sitemap.xml"], async (req, res, next) => {
  if (!isDbReady() && dbInitState === "pending") {
    await waitForDbInitWindow(1500);
  }
  if (req.baseUrl === "/api/cms" && req.path === "/bootstrap" && req.method === "GET") {
    return next();
  }
  if (req.baseUrl === "/api/admin" && req.path === "/auth/initialize" && req.method === "POST") {
    return next();
  }
  if (!isDbReady()) {
    const dbStatus = getDbStatus();
    if (req.baseUrl === "/sitemap.xml") {
      res.status(503).type("text/plain").send("CMS database unavailable.");
      return;
    }
    res.status(503).json({
      error: "MySQL database is not connected. Verify DB_HOST, DB_PORT, DB_NAME, DB_USER, and DB_PASSWORD.",
      dbStatus,
    });
    return;
  }
  next();
});

// Register CMS Public & Admin Routes
registerAuthRoutes(app);
registerPublicRoutes(app);
registerAdminRoutes(app);

// Never let unmatched /api routes fall through to SPA index.html
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});

// Handle automatic 301 redirects for renamed CMS page/blog/news slugs
app.use(async (req, res, next) => {
  try {
    if (req.method !== "GET" || req.path.startsWith("/api/") || req.path.startsWith("/uploads/")) {
      return next();
    }
    const redir = await resolveRedirectForPath(req.path);
    if (redir) {
      return res.redirect(redir.statusCode, redir.newSlug);
    }
    return next();
  } catch (err) {
    return next(err);
  }
});

function collectRegisteredApiRoutes(expressApp: express.Express): string[] {
  const routes: string[] = [];
  const stack: any[] = (expressApp as any)?._router?.stack || [];
  for (const layer of stack) {
    if (layer?.route?.path) {
      const p = String(layer.route.path);
      if (p.startsWith("/api") || p === "/sitemap.xml") {
        const methods = Object.keys(layer.route.methods || {})
          .filter((m) => layer.route.methods[m])
          .map((m) => m.toUpperCase())
          .join(",");
        routes.push(`${methods || "USE"} ${p}`);
      }
    } else if (layer?.name === "router" && layer?.handle?.stack) {
      const mountMatch = String(layer.regexp || "").match(/\\\/([a-zA-Z0-9_/-]+)\\\//);
      const prefix = mountMatch ? `/${mountMatch[1].replace(/\\\//g, "/")}` : "/api/admin";
      for (const sub of layer.handle.stack) {
        if (sub?.route?.path) {
          const methods = Object.keys(sub.route.methods || {})
            .filter((m) => sub.route.methods[m])
            .map((m) => m.toUpperCase())
            .join(",");
          routes.push(`${methods || "USE"} ${prefix}${sub.route.path}`);
        }
      }
    }
  }
  return routes;
}

async function initializeDatabaseAndServices(): Promise<boolean> {
  try {
    const dbReady = await initDatabase();
    const dbDiag = getDbStatus();
    console.info("[Startup] Database connectivity:", {
      dialect: dbDiag.dialect,
      configured: dbDiag.configured,
      connected: dbDiag.connected,
      status: dbDiag.connected ? "connected" : "fallback",
      reasonCode: dbDiag.errorCode || "none",
    });

    if (dbReady) {
      dbInitState = "ready";
      const provision = await syncEnvAdmin();
      if (provision.status === "error") {
        console.error("[Startup] Super Admin provisioning reported an error:", provision.reason);
      }
      await scheduleAutomaticBackups();
    } else {
      dbInitState = "degraded";
      console.warn("[Startup] Skipping Super Admin provisioning because MySQL is not connected.");
    }
    return dbReady;
  } catch (err: any) {
    dbInitState = "degraded";
    console.error("[Startup] Background DB initialization error (HTTP server stays active):", err?.code || err?.message || "UNKNOWN");
    return false;
  }
}

// Vite & Static file handler setup + immediate HTTP listener startup
async function startServer() {
  const distPath = resolveDistDir();
  const indexHtmlPath = path.join(distPath, "index.html");
  console.info("[Startup] Server configuration:", {
    appName: getAppName(),
    buildId: SERVER_BUILD_ID,
    nodeVersion: process.version,
    nodeEnv: process.env.NODE_ENV || "unset",
    productionMode: isProduction,
    runningCompiledBundle,
    listenTargetType: typeof LISTEN_TARGET === "string" ? "socket" : "port",
    listenPort: typeof LISTEN_TARGET === "number" ? LISTEN_TARGET : "socket",
    distExists: fs.existsSync(distPath),
    indexHtmlExists: fs.existsSync(indexHtmlPath),
    distHtaccessExists: fs.existsSync(path.join(distPath, ".htaccess")),
  });

  logProvisionEnvDiagnostics("startup");
  const mailStartupStatus = validateMailConfigOnStartup();
  if (mailStartupStatus.configured) {
    void verifySmtpConnection();
  }

  const apiRoutes = collectRegisteredApiRoutes(app);
  console.info("[Startup] API route registration:", {
    totalApiRoutes: apiRoutes.length,
    hasCmsBootstrapRoute: apiRoutes.some((r) => r.includes("/api/cms/bootstrap")),
    hasInitializeRoute: apiRoutes.some((r) => r.includes("/api/admin/auth/initialize") && r.startsWith("POST")),
    hasProvisionStatusRoute: apiRoutes.some((r) => r.includes("/api/admin/auth/provision-status")),
    hasProvisionRoute: apiRoutes.some((r) => r.includes("/api/admin/auth/provision") && r.startsWith("POST")),
    hasHealthRoute: apiRoutes.some((r) => r.includes("/api/health")),
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const cachedTemplate = fs.existsSync(indexHtmlPath) ? fs.readFileSync(indexHtmlPath, "utf-8") : null;

    app.use(express.static(distPath, { index: false }));
    app.get("*", async (req, res, next) => {
      if ((req.originalUrl || req.path).startsWith("/api")) {
        res.status(404).json({ error: "API endpoint not found." });
        return;
      }
      try {
        if (cachedTemplate) {
          let html = cachedTemplate;
          try {
            html = await injectSeoIntoHtml(cachedTemplate, req.path);
          } catch {
            html = cachedTemplate;
          }
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.send(html);
        } else if (fs.existsSync(indexHtmlPath)) {
          res.sendFile(indexHtmlPath);
        } else {
          res
            .status(503)
            .type("text/html")
            .send("<h1>Build Required</h1><p>Frontend assets are missing. Run <code>npm run build</code>.</p>");
        }
      } catch (err) {
        next(err);
      }
    });
  }

  // Global Express error handler (separates DB errors & never leaks stack traces or returns HTML on /api errors)
  const DB_ERROR_CODES = new Set([
    "ECONNREFUSED",
    "ETIMEDOUT",
    "ENOTFOUND",
    "EHOSTUNREACH",
    "PROTOCOL_CONNECTION_LOST",
    "ER_ACCESS_DENIED_ERROR",
    "ER_BAD_DB_ERROR",
    "ER_NO_SUCH_TABLE",
    "ER_CON_COUNT_ERROR",
  ]);
  app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const errCode = typeof err?.code === "string" ? err.code : "";
    const isDbError = DB_ERROR_CODES.has(errCode) || errCode.startsWith("ER_");
    console.error("[Server Error]", errCode || err?.status || "ERR", isDbError ? "Database error" : err?.message || "Unknown error");
    if (res.headersSent) return;
    if ((req.originalUrl || req.path).startsWith("/api")) {
      if (isDbError) {
        res.status(503).json({
          error: "Database service unavailable. Verify MySQL connectivity and schema.",
          errorCode: errCode || "DB_ERROR",
          dbStatus: getDbStatus(),
        });
      } else {
        res.status(err?.status || 500).json({ error: "Internal server error." });
      }
    } else {
      res.status(err?.status || 500).send("Internal server error.");
    }
  });

  // Start HTTP listener immediately so LiteSpeed/Passenger/reverse-proxies never 503 waiting on MySQL/backups
  const httpServer = app.listen(LISTEN_TARGET as any, () => {
    const label = typeof LISTEN_TARGET === "string" ? LISTEN_TARGET : `http://0.0.0.0:${LISTEN_TARGET}`;
    console.log(`${getAppName()} Server running on ${label} (${isProduction ? "production" : "development"})`);
  });

  httpServer.on("error", (err: any) => {
    console.error("[Startup] HTTP server listen error:", err?.code || err?.message || err);
    process.exit(1);
  });

  // Initialize MySQL schema/seeds/env-admin/backups in background without blocking or crashing HTTP
  dbInitPromise = initializeDatabaseAndServices();
}

startServer().catch((err) => {
  console.error("Fatal server startup error:", err);
  process.exit(1);
});
