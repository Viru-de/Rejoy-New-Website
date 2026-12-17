import type { Express, Request, Response } from "express";
import { execute, getDbStatus, isDbReady, query, queryOne } from "../db.js";
import { asyncHandler, getAuthenticatedSessionFromRequest } from "../auth.js";
import {
  generateSitemapXml,
  getPageById,
  getPublicBootstrap,
  getSettingJson,
  mapBlogRow,
  mapNewsRow,
  mapSeoRow,
  normalizeSlug,
  promoteDueScheduledBlogs,
} from "../cmsService.js";
import { getMailConfig, OFFICIAL_CONTACT_EMAIL, sendLeadNotificationEmail } from "../mailService.js";

export function registerPublicRoutes(app: Express): void {
  // Complete public CMS bootstrap (cached in-memory with instant invalidation on publish/save)
  app.get(
    "/api/cms/bootstrap",
    asyncHandler(async (_req: Request, res: Response) => {
      res.setHeader("Cache-Control", "no-store");
      if (!isDbReady()) {
        res.json({ fallback: true, dbStatus: getDbStatus() });
        return;
      }
      try {
        const data = await getPublicBootstrap();
        res.json(data);
      } catch (err: any) {
        console.error("[CMS Bootstrap] Database query failed:", err?.code || "DB_QUERY_ERROR");
        res.json({
          fallback: true,
          dbError: true,
          errorCode: err?.code || "DB_QUERY_ERROR",
          dbStatus: getDbStatus(),
        });
      }
    })
  );

  // Public Blog Listing with search, category, tag, and pagination
  app.get(
    "/api/cms/blogs",
    asyncHandler(async (req: Request, res: Response) => {
      await promoteDueScheduledBlogs();
      const search = String(req.query.q || "").trim().toLowerCase();
      const category = String(req.query.category || "").trim().toLowerCase();
      const tag = String(req.query.tag || "").trim().toLowerCase();
      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(50, Math.max(1, Number(req.query.limit || 12)));

      const [rows, seoRows] = await Promise.all([
        query<any>(
          `SELECT b.*, c.name as category_name, c.slug as category_slug
           FROM blog_articles b
           LEFT JOIN blog_categories c ON c.id = b.category_id
           WHERE b.status = 'published'
           ORDER BY b.is_featured DESC, COALESCE(b.published_at, b.created_at) DESC`
        ),
        query<any>("SELECT * FROM seo_metadata WHERE entity_type = 'blog'"),
      ]);

      const seoMap = new Map<number, any>();
      for (const s of seoRows) seoMap.set(Number(s.entity_id), s);

      let items = rows.map((r) => mapBlogRow(r, seoMap.get(Number(r.id))));

      if (search) {
        items = items.filter(
          (b) =>
            b.title.toLowerCase().includes(search) ||
            b.excerpt.toLowerCase().includes(search) ||
            b.tags.some((t) => t.toLowerCase().includes(search))
        );
      }
      if (category && category !== "all") {
        items = items.filter(
          (b) =>
            (b.categoryName || "").toLowerCase() === category ||
            (b.categoryName || "").toLowerCase().replace(/[^a-z0-9]+/g, "-") === category
        );
      }
      if (tag) {
        items = items.filter((b) => b.tags.some((t) => t.toLowerCase() === tag));
      }

      const total = items.length;
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const offset = (page - 1) * limit;
      const paginated = items.slice(offset, offset + limit);

      res.json({
        items: paginated,
        total,
        page,
        limit,
        totalPages,
      });
    })
  );

  // Public Blog Detail by Slug (supports ?preview=true for logged-in admins)
  app.get(
    "/api/cms/blogs/:slug",
    asyncHandler(async (req: Request, res: Response) => {
      await promoteDueScheduledBlogs();
      const slug = normalizeSlug(req.params.slug, false);
      const isPreview = req.query.preview === "true" && Boolean(await getAuthenticatedSessionFromRequest(req));

      const row = await queryOne<any>(
        `SELECT b.*, c.name as category_name
         FROM blog_articles b
         LEFT JOIN blog_categories c ON c.id = b.category_id
         WHERE b.slug = ? ${isPreview ? "" : "AND b.status = 'published'"}`,
        [slug]
      );

      if (!row) {
        res.status(404).json({ error: "Blog article not found" });
        return;
      }

      const [seoRow, relatedRows] = await Promise.all([
        queryOne<any>("SELECT * FROM seo_metadata WHERE entity_type = 'blog' AND entity_id = ?", [row.id]),
        query<any>(
          `SELECT b.*, c.name as category_name
           FROM blog_articles b
           LEFT JOIN blog_categories c ON c.id = b.category_id
           WHERE b.status = 'published' AND b.id != ?
           ORDER BY CASE WHEN b.category_id = ? THEN 0 ELSE 1 END, COALESCE(b.published_at, b.created_at) DESC
           LIMIT 3`,
          [row.id, row.category_id || -1]
        ),
      ]);

      const article = mapBlogRow(row, seoRow);
      res.json({
        article,
        related: relatedRows.map((r) => mapBlogRow(r)),
      });
    })
  );

  // Public News Listing
  app.get(
    "/api/cms/news",
    asyncHandler(async (req: Request, res: Response) => {
      const search = String(req.query.q || "").trim().toLowerCase();
      const category = String(req.query.category || "").trim().toLowerCase();
      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(50, Math.max(1, Number(req.query.limit || 12)));

      const [rows, seoRows] = await Promise.all([
        query<any>("SELECT * FROM news_articles WHERE status = 'published' ORDER BY COALESCE(published_at, created_at) DESC"),
        query<any>("SELECT * FROM seo_metadata WHERE entity_type = 'news'"),
      ]);

      const seoMap = new Map<number, any>();
      for (const s of seoRows) seoMap.set(Number(s.entity_id), s);

      let items = rows.map((r) => mapNewsRow(r, seoMap.get(Number(r.id))));
      if (search) {
        items = items.filter(
          (n) =>
            n.title.toLowerCase().includes(search) ||
            n.shortDescription.toLowerCase().includes(search) ||
            n.category.toLowerCase().includes(search)
        );
      }
      if (category && category !== "all") {
        items = items.filter((n) => n.category.toLowerCase() === category);
      }

      const total = items.length;
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const offset = (page - 1) * limit;

      res.json({
        items: items.slice(offset, offset + limit),
        total,
        page,
        limit,
        totalPages,
      });
    })
  );

  // Public News Detail by Slug
  app.get(
    "/api/cms/news/:slug",
    asyncHandler(async (req: Request, res: Response) => {
      const slug = normalizeSlug(req.params.slug, false);
      const isPreview = req.query.preview === "true" && Boolean(await getAuthenticatedSessionFromRequest(req));

      const row = await queryOne<any>(
        `SELECT * FROM news_articles WHERE slug = ? ${isPreview ? "" : "AND status = 'published'"}`,
        [slug]
      );

      if (!row) {
        res.status(404).json({ error: "News article not found" });
        return;
      }
      const seoRow = await queryOne<any>(
        "SELECT * FROM seo_metadata WHERE entity_type = 'news' AND entity_id = ?",
        [row.id]
      );
      res.json({ article: mapNewsRow(row, seoRow) });
    })
  );

  // Public Page Fetch by Slug (supports ?preview=true for logged-in admins)
  app.get(
    "/api/cms/pages",
    asyncHandler(async (req: Request, res: Response) => {
      const slug = normalizeSlug(String(req.query.slug || "/"), true);
      const isPreview = req.query.preview === "true" && Boolean(await getAuthenticatedSessionFromRequest(req));

      const row = await queryOne<{ id: number }>(
        `SELECT id FROM website_pages WHERE slug = ? ${isPreview ? "" : "AND status = 'published'"}`,
        [slug]
      );

      if (!row) {
        res.status(404).json({ error: "Page not found" });
        return;
      }
      const page = await getPageById(Number(row.id), !isPreview);
      res.json({ page });
    })
  );

  // Contact / Quote Lead Submission (Persists directly to MySQL contact_leads)
  app.post(
    "/api/leads",
    asyncHandler(async (req: Request, res: Response) => {
      const fullName = String(req.body?.fullName || "").trim();
      const email = String(req.body?.email || "").trim();
      const phone = String(req.body?.phone || "").trim();
      const city = String(req.body?.city || "").trim();
      const serviceType = String(req.body?.serviceType || "").trim();
      const propertyType = String(req.body?.propertyType || "Residential").trim();
      const message = String(req.body?.message || "").trim();
      const source = String(req.body?.source || "website").trim();

      if (!fullName || !email || !phone) {
        res.status(400).json({ error: "Full name, email, and phone number are required." });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: "Please provide a valid email address." });
        return;
      }

      const info = await execute(
        `INSERT INTO contact_leads (full_name, email, phone, city, service_type, property_type, message, source)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [fullName, email, phone, city, serviceType, propertyType, message, source]
      );

      const leadId = Number(info.insertId);
      let recipientEmail = "";
      try {
        const companyInfo = await getSettingJson<{ contactRecipientEmail?: string; email?: string } | null>(
          "company_info",
          null
        );
        recipientEmail = String(companyInfo?.contactRecipientEmail || companyInfo?.email || "").trim();
      } catch {
        // Fallback to MAIL_FROM / SMTP_USER handled inside mailService
      }
      if (!recipientEmail || recipientEmail.toLowerCase() === "info@rejoysolarpower.in") {
        recipientEmail = getMailConfig().fromEmail || OFFICIAL_CONTACT_EMAIL;
      }

      const mailResult = await sendLeadNotificationEmail({
        leadId,
        recipientEmail,
        fullName,
        email,
        phone,
        city,
        serviceType,
        propertyType,
        message,
        source,
      });

      res.status(201).json({
        ok: true,
        id: leadId,
        message: "Inquiry received successfully.",
        emailNotification: {
          sent: mailResult.ok,
          configured: mailResult.configured,
        },
      });
    })
  );

  // Dynamic XML Sitemap generated live from published CMS pages, blogs & news
  app.get(
    "/sitemap.xml",
    asyncHandler(async (req: Request, res: Response) => {
      const protoHeader = req.headers["x-forwarded-proto"];
      const proto = typeof protoHeader === "string" ? protoHeader.split(",")[0].trim() : req.protocol || "https";
      const host = req.headers["x-forwarded-host"] || req.headers.host || "rejoysolarpower.in";
      const baseUrl = (
        process.env.APP_URL && process.env.APP_URL !== "MY_APP_URL" ? process.env.APP_URL : `${proto}://${host}`
      ).replace(/\/$/, "");

      const xml = await generateSitemapXml(baseUrl);
      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.send(xml);
    })
  );

  // Public SEO Metadata lookup by path
  app.get(
    "/api/cms/seo",
    asyncHandler(async (req: Request, res: Response) => {
      const slug = normalizeSlug(String(req.query.slug || "/"), true);
      const row = await queryOne<any>("SELECT * FROM seo_metadata WHERE slug = ?", [slug]);
      res.json({ seo: row ? mapSeoRow(row) : null });
    })
  );
}
