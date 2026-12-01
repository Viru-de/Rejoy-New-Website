import "./server/env.js";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

import { execute, getDbStatus, initDatabase, isDbReady, UPLOADS_DIR } from "./server/db.js";
import { logProvisionEnvDiagnostics, registerAuthRoutes, syncEnvAdmin } from "./server/auth.js";
import { registerPublicRoutes } from "./server/routes/publicRoutes.js";
import { registerAdminRoutes } from "./server/routes/adminRoutes.js";
import { injectSeoIntoHtml, resolveRedirectForPath } from "./server/cmsService.js";
import { scheduleAutomaticBackups } from "./server/backupService.js";

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set("trust proxy", 1);
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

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
  res.json({
    status: "ok",
    hasGeminiKey: !!process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY",
    db: getDbStatus(),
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

// Guard CMS & Lead endpoints cleanly if MySQL is unavailable (except /api/cms/bootstrap which returns built-in fallback)
app.use(["/api/cms", "/api/admin", "/api/leads", "/sitemap.xml"], (req, res, next) => {
  if (req.baseUrl === "/api/cms" && req.path === "/bootstrap" && req.method === "GET") {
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

// Vite & Static file handler setup + startup initialization
async function startServer() {
  logProvisionEnvDiagnostics("startup");
  const dbReady = await initDatabase();
  if (dbReady) {
    const provision = await syncEnvAdmin();
    if (provision.status === "error") {
      console.error("[Startup] Super Admin provisioning reported an error:", provision.reason);
    }
    await scheduleAutomaticBackups();
  } else {
    console.warn("[Startup] Skipping Super Admin provisioning because MySQL is not connected.");
  }

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    const indexHtmlPath = path.join(distPath, "index.html");
    const cachedTemplate = fs.existsSync(indexHtmlPath) ? fs.readFileSync(indexHtmlPath, "utf-8") : null;

    app.use(express.static(distPath, { index: false }));
    app.get("*", async (req, res, next) => {
      try {
        if (cachedTemplate) {
          const html = await injectSeoIntoHtml(cachedTemplate, req.path);
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.send(html);
        } else {
          res.sendFile(indexHtmlPath);
        }
      } catch (err) {
        next(err);
      }
    });
  }

  // Global Express error handler (prevents leaking stack traces)
  app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("[Server Error]", err?.message || err);
    if (res.headersSent) return;
    if (req.path.startsWith("/api/")) {
      res.status(err?.status || 500).json({ error: "Internal server error." });
    } else {
      res.status(err?.status || 500).send("Internal server error.");
    }
  });

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Rejoy Solar Power Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Fatal server startup error:", err);
  process.exit(1);
});
