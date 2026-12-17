import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express, { type Express, type Response } from "express";
import multer from "multer";
import { UPLOADS_DIR, execute, getDbPool, getDbStatus, getMysqlConfig, query, queryOne, toIsoString, toMysqlDateTime, withTransaction } from "../db.js";
import {
  type AuthenticatedRequest,
  asyncHandler,
  hashPassword,
  logAdminActivity,
  requireAuth,
  requireSuperAdmin,
  verifyCsrfAndOrigin,
} from "../auth.js";
import {
  createRedirectIfSlugChanged,
  getHeaderMenuTree,
  getPageById,
  getSettingJson,
  invalidateCmsCache,
  mapBlogRow,
  mapNewsRow,
  mapSeoRow,
  normalizeSlug,
  promoteDueScheduledBlogs,
  recordRevision,
  sanitizeHtml,
  sanitizeSvg,
  sanitizeUrl,
  setSettingJson,
  syncBlogPostTags,
  upsertSeoMetadata,
} from "../cmsService.js";
import {
  createDatabaseBackup,
  deleteDatabaseBackup,
  listDatabaseBackups,
  resolveSafeBackupPath,
  restoreDatabaseFromFile,
} from "../backupService.js";
import {
  getAdminEmailSettingsView,
  saveEmailSettingsToDb,
  sendTestSmtpEmail,
} from "../mailService.js";

const ALLOWED_IMAGE_MIMES = new Map<string, string>([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"],
  ["image/svg+xml", ".svg"],
]);

const ALLOWED_VIDEO_MIMES = new Map<string, string>([
  ["video/mp4", ".mp4"],
  ["video/webm", ".webm"],
  ["video/quicktime", ".mov"],
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB max
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIMES.has(file.mimetype) || ALLOWED_VIDEO_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${file.mimetype}`));
    }
  },
});

const backupUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 100 * 1024 * 1024, // 100 MB max for JSON backup snapshot restore
  },
});

function getIp(req: AuthenticatedRequest): string {
  const xff = req.headers["x-forwarded-for"];
  if (typeof xff === "string" && xff.trim()) return xff.split(",")[0].trim();
  return req.ip || "";
}

function resolveUploadPath(filename: string): string {
  const cleanName = path.basename(filename);
  const fullPath = path.resolve(UPLOADS_DIR, cleanName);
  if (!fullPath.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error("Invalid file path");
  }
  return fullPath;
}

export function registerAdminRoutes(app: Express): void {
  const router = express.Router();

  // Protect all routes in /api/admin/* with auth & CSRF
  router.use(requireAuth);
  router.use(verifyCsrfAndOrigin);

  // ==========================================
  // 1. DASHBOARD SUMMARY
  // ==========================================
  router.get(
    "/dashboard",
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      await promoteDueScheduledBlogs();

      const [
        publishedPagesRow,
        draftPagesRow,
        publishedBlogsRow,
        draftBlogsRow,
        publishedNewsRow,
        draftNewsRow,
        totalMediaRow,
        totalLeadsRow,
        newLeadsRow,
        recentUpdatesRaw,
        recentActivitiesRaw,
      ] = await Promise.all([
        queryOne<{ c: number }>("SELECT COUNT(*) as c FROM website_pages WHERE status = 'published'"),
        queryOne<{ c: number }>("SELECT COUNT(*) as c FROM website_pages WHERE status = 'draft'"),
        queryOne<{ c: number }>("SELECT COUNT(*) as c FROM blog_articles WHERE status = 'published'"),
        queryOne<{ c: number }>("SELECT COUNT(*) as c FROM blog_articles WHERE status != 'published'"),
        queryOne<{ c: number }>("SELECT COUNT(*) as c FROM news_articles WHERE status = 'published'"),
        queryOne<{ c: number }>("SELECT COUNT(*) as c FROM news_articles WHERE status = 'draft'"),
        queryOne<{ c: number }>("SELECT COUNT(*) as c FROM media_library"),
        queryOne<{ c: number }>("SELECT COUNT(*) as c FROM contact_leads"),
        queryOne<{ c: number }>("SELECT COUNT(*) as c FROM contact_leads WHERE status = 'new'"),
        query<any>(
          `SELECT 'page' as kind, id, title, slug, status, updated_at FROM website_pages
           UNION ALL
           SELECT 'blog' as kind, id, title, slug, status, updated_at FROM blog_articles
           UNION ALL
           SELECT 'news' as kind, id, title, slug, status, updated_at FROM news_articles
           ORDER BY updated_at DESC
           LIMIT 8`
        ),
        query<any>("SELECT * FROM activity_logs ORDER BY id DESC LIMIT 12"),
      ]);

      const publishedPages = Number(publishedPagesRow?.c || 0);
      const draftPages = Number(draftPagesRow?.c || 0);
      const publishedBlogs = Number(publishedBlogsRow?.c || 0);
      const draftBlogs = Number(draftBlogsRow?.c || 0);
      const publishedNews = Number(publishedNewsRow?.c || 0);
      const draftNews = Number(draftNewsRow?.c || 0);
      const totalMedia = Number(totalMediaRow?.c || 0);
      const totalLeads = Number(totalLeadsRow?.c || 0);
      const newLeads = Number(newLeadsRow?.c || 0);

      const recentUpdates = recentUpdatesRaw.map((u) => ({
        ...u,
        id: Number(u.id),
        updated_at: toIsoString(u.updated_at),
      }));

      const recentActivities = recentActivitiesRaw.map((a: any) => ({
        id: Number(a.id),
        userId: a.user_id ? Number(a.user_id) : null,
        userName: String(a.user_name),
        userRole: String(a.user_role),
        action: String(a.action),
        entityType: String(a.entity_type),
        entityId: String(a.entity_id),
        details: String(a.details),
        ipAddress: String(a.ip_address),
        createdAt: toIsoString(a.created_at),
      }));

      res.json({
        stats: {
          publishedPages,
          draftPages,
          publishedBlogs,
          publishedNews,
          draftArticles: draftPages + draftBlogs + draftNews,
          totalMedia,
          totalLeads,
          newLeads,
        },
        recentUpdates,
        recentActivities,
      });
    })
  );

  // ==========================================
  // 2. HEADER & NAVIGATION MANAGER
  // ==========================================
  router.get(
    "/menus",
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      res.json({
        items: await getHeaderMenuTree(true),
      });
    })
  );

  router.post(
    "/menus/items",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const menu = await queryOne<{ id: number }>("SELECT id FROM navigation_menus WHERE location = 'header'");
      if (!menu) {
        res.status(404).json({ error: "Header navigation menu not initialized." });
        return;
      }

      const parentId = req.body?.parentId ? Number(req.body.parentId) : null;
      const label = String(req.body?.label || "").trim();
      const url = sanitizeUrl(String(req.body?.url || "/"));
      const pageKey = req.body?.pageKey ? String(req.body.pageKey).trim() : null;
      const target = req.body?.target === "_blank" ? "_blank" : "_self";
      const itemType = ["link", "dropdown", "cta"].includes(req.body?.itemType) ? req.body.itemType : "link";
      const styleVariant = String(req.body?.styleVariant || "default").trim();
      const isEnabled = req.body?.isEnabled === false ? 0 : 1;

      if (!label || !url) {
        res.status(400).json({ error: "Menu label and URL are required." });
        return;
      }

      const maxRow = await queryOne<{ m: number }>(
        "SELECT COALESCE(MAX(sort_order), 0) as m FROM menu_items WHERE menu_id = ?",
        [menu.id]
      );
      const maxOrder = Number(maxRow?.m || 0);

      const info = await execute(
        `INSERT INTO menu_items (menu_id, parent_id, label, url, page_key, target, item_type, style_variant, sort_order, is_enabled)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [menu.id, parentId, label, url, pageKey, target, itemType, styleVariant, maxOrder + 1, isEnabled]
      );

      const id = Number(info.insertId);
      invalidateCmsCache();
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "create",
        "menu_item",
        id,
        `Added menu item "${label}"`,
        getIp(req)
      );
      res.status(201).json({ id, items: await getHeaderMenuTree(true) });
    })
  );

  router.put(
    "/menus/items/:id",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = await queryOne<any>("SELECT * FROM menu_items WHERE id = ?", [id]);
      if (!existing) {
        res.status(404).json({ error: "Menu item not found." });
        return;
      }

      const label = String(req.body?.label ?? existing.label).trim();
      const url = sanitizeUrl(String(req.body?.url ?? existing.url));
      const parentId =
        req.body?.parentId !== undefined ? (req.body.parentId ? Number(req.body.parentId) : null) : existing.parent_id;
      const pageKey =
        req.body?.pageKey !== undefined ? (req.body.pageKey ? String(req.body.pageKey).trim() : null) : existing.page_key;
      const target = req.body?.target === "_blank" ? "_blank" : "_self";
      const itemType = ["link", "dropdown", "cta"].includes(req.body?.itemType) ? req.body.itemType : existing.item_type;
      const styleVariant = String(req.body?.styleVariant ?? existing.style_variant).trim();
      const isEnabled = req.body?.isEnabled !== undefined ? (req.body.isEnabled ? 1 : 0) : existing.is_enabled;

      if (!label || !url) {
        res.status(400).json({ error: "Menu label and URL are required." });
        return;
      }
      if (parentId === id) {
        res.status(400).json({ error: "A menu item cannot be its own parent." });
        return;
      }

      await execute(
        `UPDATE menu_items
         SET parent_id = ?, label = ?, url = ?, page_key = ?, target = ?, item_type = ?, style_variant = ?, is_enabled = ?, updated_at = NOW()
         WHERE id = ?`,
        [parentId, label, url, pageKey, target, itemType, styleVariant, isEnabled, id]
      );

      invalidateCmsCache();
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "update",
        "menu_item",
        id,
        `Updated menu item "${label}"`,
        getIp(req)
      );
      res.json({ items: await getHeaderMenuTree(true) });
    })
  );

  router.put(
    "/menus/reorder",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const updates = Array.isArray(req.body?.items) ? req.body.items : [];
      await withTransaction(async (conn) => {
        for (const u of updates) {
          await execute(
            "UPDATE menu_items SET parent_id = ?, sort_order = ?, updated_at = NOW() WHERE id = ?",
            [u.parentId ? Number(u.parentId) : null, Number(u.sortOrder || 0), Number(u.id)],
            conn
          );
        }
      });
      invalidateCmsCache();
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "reorder",
        "navigation_menu",
        "header",
        "Reordered header navigation items",
        getIp(req)
      );
      res.json({ items: await getHeaderMenuTree(true) });
    })
  );

  router.delete(
    "/menus/items/:id",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = await queryOne<{ label: string }>("SELECT label FROM menu_items WHERE id = ?", [id]);
      if (!existing) {
        res.status(404).json({ error: "Menu item not found." });
        return;
      }
      await execute("DELETE FROM menu_items WHERE id = ?", [id]);
      invalidateCmsCache();
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "delete",
        "menu_item",
        id,
        `Deleted menu item "${existing.label}"`,
        getIp(req)
      );
      res.json({ items: await getHeaderMenuTree(true) });
    })
  );

  // ==========================================
  // 3. FOOTER MANAGER
  // ==========================================
  router.get(
    "/footer",
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      res.json({ footer: await getSettingJson("footer_config", null) });
    })
  );

  router.put(
    "/footer",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const payload = req.body?.footer;
      if (!payload || typeof payload !== "object") {
        res.status(400).json({ error: "Invalid footer payload." });
        return;
      }
      await setSettingJson("footer_config", payload);
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "update",
        "footer_config",
        "footer",
        "Updated footer configuration & links",
        getIp(req)
      );
      res.json({ footer: payload });
    })
  );

  // ==========================================
  // 4. WEBSITE PAGE MANAGER
  // ==========================================
  router.get(
    "/pages",
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      const rows = await query<{ id: number }>("SELECT id FROM website_pages ORDER BY is_system DESC, id ASC");
      const loaded = await Promise.all(rows.map((r) => getPageById(Number(r.id), false)));
      res.json({ pages: loaded.filter(Boolean) });
    })
  );

  router.get(
    "/pages/:id",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const page = await getPageById(Number(req.params.id), false);
      if (!page) {
        res.status(404).json({ error: "Page not found." });
        return;
      }
      res.json({ page });
    })
  );

  router.post(
    "/pages",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const title = String(req.body?.title || "").trim();
      const rawSlug = String(req.body?.slug || title).trim();
      const slug = normalizeSlug(rawSlug, true);
      const subtitle = String(req.body?.subtitle || "").trim();
      const heroKicker = String(req.body?.heroKicker || "").trim();
      const status = req.body?.status === "published" ? "published" : "draft";
      const template = String(req.body?.template || "custom").trim();
      const sections = Array.isArray(req.body?.sections) ? req.body.sections : [];

      if (!title || !slug) {
        res.status(400).json({ error: "Page title and URL slug are required." });
        return;
      }

      const dup = await queryOne("SELECT id FROM website_pages WHERE slug = ?", [slug]);
      if (dup) {
        res.status(409).json({ error: `A page with slug "${slug}" already exists.` });
        return;
      }

      const publishedAt = status === "published" ? toMysqlDateTime(new Date()) : null;

      const pageId = await withTransaction(async (conn) => {
        const info = await execute(
          `INSERT INTO website_pages (slug, page_key, title, subtitle, hero_kicker, status, is_system, template, author_id, published_at)
           VALUES (?, NULL, ?, ?, ?, ?, 0, ?, ?, ?)`,
          [slug, title, subtitle, heroKicker, status, template, req.adminUser!.id, publishedAt],
          conn
        );
        const newId = Number(info.insertId);
        for (let idx = 0; idx < sections.length; idx++) {
          const sec = sections[idx];
          const content = { ...(sec.content || {}) };
          if (typeof content.bodyHtml === "string") {
            content.bodyHtml = sanitizeHtml(content.bodyHtml);
          }
          await execute(
            `INSERT INTO page_sections (page_id, section_type, title, content_json, sort_order, is_visible)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
              newId,
              String(sec.sectionType || "rich_text"),
              String(sec.title || ""),
              JSON.stringify(content),
              idx + 1,
              sec.isVisible === false ? 0 : 1,
            ],
            conn
          );
        }
        return newId;
      });

      const seoInput = req.body?.seo || {};
      await upsertSeoMetadata("page", pageId, {
        slug,
        seoTitle: seoInput.seoTitle || `${title} | Rejoy Solar Power`,
        metaDescription: seoInput.metaDescription || subtitle || title,
        focusKeywords: seoInput.focusKeywords || "",
        canonicalUrl: seoInput.canonicalUrl || `https://rejoysolarpower.in${slug}`,
        ogTitle: seoInput.ogTitle || seoInput.seoTitle || title,
        ogDescription: seoInput.ogDescription || seoInput.metaDescription || subtitle,
        ogImage: seoInput.ogImage || "https://erp.rejoysolarpower.com/logo-dark.png",
        robots: seoInput.robots || "index, follow",
        schemaType: seoInput.schemaType || "WebPage",
        schemaJson: seoInput.schemaJson || "{}",
      });

      const created = await getPageById(pageId, false);
      await recordRevision("page", pageId, created, "Created page", req.adminUser!.id, req.adminUser!.name);
      invalidateCmsCache();
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "create",
        "page",
        pageId,
        `Created page "${title}" (${slug})`,
        getIp(req)
      );
      res.status(201).json({ page: created });
    })
  );

  router.put(
    "/pages/:id",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const pageId = Number(req.params.id);
      const existing = await getPageById(pageId, false);
      if (!existing) {
        res.status(404).json({ error: "Page not found." });
        return;
      }

      const title = String(req.body?.title ?? existing.title).trim();
      const subtitle = String(req.body?.subtitle ?? existing.subtitle).trim();
      const heroKicker = String(req.body?.heroKicker ?? existing.heroKicker).trim();
      const status =
        req.body?.status === "draft" ? "draft" : req.body?.status === "published" ? "published" : existing.status;
      const template = String(req.body?.template ?? existing.template).trim();

      let nextSlug = existing.slug;
      if (req.body?.slug !== undefined) {
        const candidate = normalizeSlug(String(req.body.slug), true);
        if (existing.slug === "/") {
          nextSlug = "/";
        } else if (candidate && candidate !== existing.slug) {
          const dup = await queryOne("SELECT id FROM website_pages WHERE slug = ? AND id != ?", [candidate, pageId]);
          if (dup) {
            res.status(409).json({ error: `Slug "${candidate}" is already used by another page.` });
            return;
          }
          nextSlug = candidate;
        }
      }

      const publishedAt = toMysqlDateTime(
        status === "published" && !existing.publishedAt ? new Date() : existing.publishedAt
      );

      await withTransaction(async (conn) => {
        await execute(
          `UPDATE website_pages
           SET slug = ?, title = ?, subtitle = ?, hero_kicker = ?, status = ?, template = ?, published_at = ?, updated_at = NOW()
           WHERE id = ?`,
          [nextSlug, title, subtitle, heroKicker, status, template, publishedAt, pageId],
          conn
        );

        if (Array.isArray(req.body?.sections)) {
          await execute("DELETE FROM page_sections WHERE page_id = ?", [pageId], conn);
          for (let idx = 0; idx < req.body.sections.length; idx++) {
            const sec = req.body.sections[idx];
            const content = { ...(sec.content || {}) };
            if (typeof content.bodyHtml === "string") {
              content.bodyHtml = sanitizeHtml(content.bodyHtml);
            }
            await execute(
              `INSERT INTO page_sections (page_id, section_type, title, content_json, sort_order, is_visible)
               VALUES (?, ?, ?, ?, ?, ?)`,
              [
                pageId,
                String(sec.sectionType || "rich_text"),
                String(sec.title || ""),
                JSON.stringify(content),
                idx + 1,
                sec.isVisible === false ? 0 : 1,
              ],
              conn
            );
          }
        }
      });

      if (existing.slug !== nextSlug && existing.status === "published") {
        await createRedirectIfSlugChanged(existing.slug, nextSlug);
      }

      if (req.body?.seo) {
        await upsertSeoMetadata("page", pageId, {
          ...req.body.seo,
          slug: nextSlug,
        });
      } else if (existing.slug !== nextSlug) {
        await upsertSeoMetadata("page", pageId, { slug: nextSlug });
      }

      const updated = await getPageById(pageId, false);
      await recordRevision(
        "page",
        pageId,
        updated,
        String(req.body?.changeSummary || "Updated page content"),
        req.adminUser!.id,
        req.adminUser!.name
      );
      invalidateCmsCache();
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "update",
        "page",
        pageId,
        `Updated page "${title}" (${status})`,
        getIp(req)
      );
      res.json({ page: updated });
    })
  );

  router.delete(
    "/pages/:id",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const pageId = Number(req.params.id);
      const existing = await queryOne<{ title: string; is_system: number }>(
        "SELECT title, is_system FROM website_pages WHERE id = ?",
        [pageId]
      );
      if (!existing) {
        res.status(404).json({ error: "Page not found." });
        return;
      }
      if (existing.is_system) {
        res.status(400).json({
          error: "System core routes cannot be permanently deleted. You may edit or unpublish them instead.",
        });
        return;
      }
      await execute("DELETE FROM seo_metadata WHERE entity_type = 'page' AND entity_id = ?", [pageId]);
      await execute("DELETE FROM website_pages WHERE id = ?", [pageId]);
      invalidateCmsCache();
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "delete",
        "page",
        pageId,
        `Deleted custom page "${existing.title}"`,
        getIp(req)
      );
      res.json({ ok: true });
    })
  );

  router.get(
    "/pages/:id/revisions",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const pageId = Number(req.params.id);
      const rows = await query<any>(
        "SELECT * FROM content_revisions WHERE entity_type = 'page' AND entity_id = ? ORDER BY version_number DESC LIMIT 25",
        [pageId]
      );
      res.json({
        revisions: rows.map((r) => ({
          id: Number(r.id),
          entityType: String(r.entity_type),
          entityId: Number(r.entity_id),
          versionNumber: Number(r.version_number),
          snapshot: JSON.parse(r.snapshot_json || "{}"),
          changeSummary: String(r.change_summary),
          authorId: r.author_id ? Number(r.author_id) : null,
          authorName: String(r.author_name),
          createdAt: toIsoString(r.created_at),
        })),
      });
    })
  );

  router.post(
    "/pages/:id/restore/:revId",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const pageId = Number(req.params.id);
      const revId = Number(req.params.revId);
      const rev = await queryOne<any>(
        "SELECT * FROM content_revisions WHERE id = ? AND entity_type = 'page' AND entity_id = ?",
        [revId, pageId]
      );
      if (!rev) {
        res.status(404).json({ error: "Revision not found." });
        return;
      }
      const snap = JSON.parse(rev.snapshot_json);

      await withTransaction(async (conn) => {
        await execute(
          `UPDATE website_pages SET title = ?, subtitle = ?, hero_kicker = ?, status = ?, updated_at = NOW()
           WHERE id = ?`,
          [snap.title, snap.subtitle || "", snap.heroKicker || "", snap.status || "published", pageId],
          conn
        );

        if (Array.isArray(snap.sections)) {
          await execute("DELETE FROM page_sections WHERE page_id = ?", [pageId], conn);
          for (let idx = 0; idx < snap.sections.length; idx++) {
            const sec = snap.sections[idx];
            await execute(
              `INSERT INTO page_sections (page_id, section_type, title, content_json, sort_order, is_visible)
               VALUES (?, ?, ?, ?, ?, ?)`,
              [
                pageId,
                String(sec.sectionType || "rich_text"),
                String(sec.title || ""),
                JSON.stringify(sec.content || {}),
                idx + 1,
                sec.isVisible === false ? 0 : 1,
              ],
              conn
            );
          }
        }
      });

      const restored = await getPageById(pageId, false);
      await recordRevision(
        "page",
        pageId,
        restored,
        `Restored revision v${rev.version_number}`,
        req.adminUser!.id,
        req.adminUser!.name
      );
      invalidateCmsCache();
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "restore",
        "page",
        pageId,
        `Restored page revision v${rev.version_number}`,
        getIp(req)
      );
      res.json({ page: restored });
    })
  );

  // ==========================================
  // 5. BLOG & ARTICLE MANAGEMENT
  // ==========================================
  router.get(
    "/blog-categories",
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      const categories = await query("SELECT * FROM blog_categories ORDER BY name ASC");
      res.json({ categories });
    })
  );

  router.post(
    "/blog-categories",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || "").trim();
      const slug = normalizeSlug(String(req.body?.slug || name), false);
      const description = String(req.body?.description || "").trim();
      if (!name || !slug) {
        res.status(400).json({ error: "Category name is required." });
        return;
      }
      const dup = await queryOne("SELECT id FROM blog_categories WHERE slug = ? OR LOWER(name) = LOWER(?)", [
        slug,
        name,
      ]);
      if (dup) {
        res.status(409).json({ error: "Category already exists." });
        return;
      }
      const info = await execute("INSERT INTO blog_categories (name, slug, description) VALUES (?, ?, ?)", [
        name,
        slug,
        description,
      ]);
      invalidateCmsCache();
      res.status(201).json({ id: Number(info.insertId), name, slug, description });
    })
  );

  router.get(
    "/blogs",
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      await promoteDueScheduledBlogs();
      const [rows, seoRows] = await Promise.all([
        query<any>(
          `SELECT b.*, c.name as category_name
           FROM blog_articles b
           LEFT JOIN blog_categories c ON c.id = b.category_id
           ORDER BY b.updated_at DESC, b.id DESC`
        ),
        query<any>("SELECT * FROM seo_metadata WHERE entity_type = 'blog'"),
      ]);
      const seoMap = new Map<number, any>();
      for (const s of seoRows) seoMap.set(Number(s.entity_id), s);

      res.json({
        blogs: rows.map((r) => mapBlogRow(r, seoMap.get(Number(r.id)))),
      });
    })
  );

  router.post(
    "/blogs",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const title = String(req.body?.title || "").trim();
      const slug = normalizeSlug(String(req.body?.slug || title), false);
      const categoryId = req.body?.categoryId ? Number(req.body.categoryId) : null;
      const excerpt = String(req.body?.excerpt || "").trim();
      const contentHtml = sanitizeHtml(String(req.body?.contentHtml || ""));
      const featuredImage = String(req.body?.featuredImage || "").trim();
      const gallery = Array.isArray(req.body?.gallery) ? req.body.gallery : [];
      const authorName = String(req.body?.authorName || req.adminUser!.name).trim();
      const readTime = String(req.body?.readTime || "5 min read").trim();
      const tags = Array.isArray(req.body?.tags) ? req.body.tags : [];
      const status = ["draft", "scheduled", "published"].includes(req.body?.status) ? req.body.status : "draft";
      const isFeatured = req.body?.isFeatured ? 1 : 0;
      const scheduledAt = req.body?.scheduledAt ? toMysqlDateTime(String(req.body.scheduledAt)) : null;
      const publishedAt = status === "published" ? toMysqlDateTime(new Date()) : null;

      if (!title || !slug) {
        res.status(400).json({ error: "Article title and URL slug are required." });
        return;
      }
      const dup = await queryOne("SELECT id FROM blog_articles WHERE slug = ?", [slug]);
      if (dup) {
        res.status(409).json({ error: `A blog article with slug "${slug}" already exists.` });
        return;
      }

      const info = await execute(
        `INSERT INTO blog_articles (title, slug, category_id, excerpt, content_html, featured_image, gallery_json, author_name, author_id, read_time, tags_json, status, is_featured, published_at, scheduled_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          title,
          slug,
          categoryId,
          excerpt,
          contentHtml,
          featuredImage,
          JSON.stringify(gallery),
          authorName,
          req.adminUser!.id,
          readTime,
          JSON.stringify(tags),
          status,
          isFeatured,
          publishedAt,
          scheduledAt,
        ]
      );

      const blogId = Number(info.insertId);
      await syncBlogPostTags(blogId, tags);
      const seoIn = req.body?.seo || {};
      await upsertSeoMetadata("blog", blogId, {
        slug: `/blog/${slug}`,
        seoTitle: seoIn.seoTitle || `${title} | Rejoy Solar Power`,
        metaDescription: seoIn.metaDescription || excerpt || title,
        focusKeywords: seoIn.focusKeywords || tags.join(", "),
        canonicalUrl: seoIn.canonicalUrl || `https://rejoysolarpower.in/blog/${slug}`,
        ogTitle: seoIn.ogTitle || title,
        ogDescription: seoIn.ogDescription || excerpt,
        ogImage: seoIn.ogImage || featuredImage || "https://erp.rejoysolarpower.com/logo-dark.png",
        robots: seoIn.robots || "index, follow",
        schemaType: "Article",
      });

      const [row, seoRow] = await Promise.all([
        queryOne<any>(
          "SELECT b.*, c.name as category_name FROM blog_articles b LEFT JOIN blog_categories c ON c.id = b.category_id WHERE b.id = ?",
          [blogId]
        ),
        queryOne<any>("SELECT * FROM seo_metadata WHERE entity_type = 'blog' AND entity_id = ?", [blogId]),
      ]);
      const created = mapBlogRow(row, seoRow);

      await recordRevision("blog", blogId, created, "Created blog article", req.adminUser!.id, req.adminUser!.name);
      invalidateCmsCache();
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "create",
        "blog",
        blogId,
        `Created blog "${title}" (${status})`,
        getIp(req)
      );
      res.status(201).json({ blog: created });
    })
  );

  router.put(
    "/blogs/:id",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const blogId = Number(req.params.id);
      const existing = await queryOne<any>("SELECT * FROM blog_articles WHERE id = ?", [blogId]);
      if (!existing) {
        res.status(404).json({ error: "Blog article not found." });
        return;
      }

      const title = String(req.body?.title ?? existing.title).trim();
      const nextSlug = req.body?.slug !== undefined ? normalizeSlug(String(req.body.slug), false) : existing.slug;
      if (!title || !nextSlug) {
        res.status(400).json({ error: "Title and slug are required." });
        return;
      }
      const dup = await queryOne("SELECT id FROM blog_articles WHERE slug = ? AND id != ?", [nextSlug, blogId]);
      if (dup) {
        res.status(409).json({ error: `Slug "${nextSlug}" is already in use.` });
        return;
      }

      const status = ["draft", "scheduled", "published"].includes(req.body?.status) ? req.body.status : existing.status;
      const publishedAt = toMysqlDateTime(
        status === "published" && !existing.published_at ? new Date() : existing.published_at
      );
      const scheduledAt =
        req.body?.scheduledAt !== undefined
          ? toMysqlDateTime(req.body.scheduledAt)
          : toMysqlDateTime(existing.scheduled_at);
      const contentHtml =
        req.body?.contentHtml !== undefined ? sanitizeHtml(String(req.body.contentHtml)) : existing.content_html;
      const tags = Array.isArray(req.body?.tags) ? req.body.tags : JSON.parse(existing.tags_json || "[]");
      const gallery = Array.isArray(req.body?.gallery) ? req.body.gallery : JSON.parse(existing.gallery_json || "[]");

      await execute(
        `UPDATE blog_articles
         SET title = ?, slug = ?, category_id = ?, excerpt = ?, content_html = ?, featured_image = ?, gallery_json = ?,
             author_name = ?, read_time = ?, tags_json = ?, status = ?, is_featured = ?, published_at = ?, scheduled_at = ?, updated_at = NOW()
         WHERE id = ?`,
        [
          title,
          nextSlug,
          req.body?.categoryId !== undefined
            ? req.body.categoryId
              ? Number(req.body.categoryId)
              : null
            : existing.category_id,
          String(req.body?.excerpt ?? existing.excerpt).trim(),
          contentHtml,
          String(req.body?.featuredImage ?? existing.featured_image).trim(),
          JSON.stringify(gallery),
          String(req.body?.authorName ?? existing.author_name).trim(),
          String(req.body?.readTime ?? existing.read_time).trim(),
          JSON.stringify(tags),
          status,
          req.body?.isFeatured !== undefined ? (req.body.isFeatured ? 1 : 0) : existing.is_featured,
          publishedAt,
          scheduledAt,
          blogId,
        ]
      );

      await syncBlogPostTags(blogId, tags);

      if (existing.slug !== nextSlug && existing.status === "published") {
        await createRedirectIfSlugChanged(`/blog/${existing.slug}`, `/blog/${nextSlug}`);
      }

      if (req.body?.seo) {
        await upsertSeoMetadata("blog", blogId, { ...req.body.seo, slug: `/blog/${nextSlug}` });
      } else if (existing.slug !== nextSlug) {
        await upsertSeoMetadata("blog", blogId, { slug: `/blog/${nextSlug}` });
      }

      const [row, seoRow] = await Promise.all([
        queryOne<any>(
          "SELECT b.*, c.name as category_name FROM blog_articles b LEFT JOIN blog_categories c ON c.id = b.category_id WHERE b.id = ?",
          [blogId]
        ),
        queryOne<any>("SELECT * FROM seo_metadata WHERE entity_type = 'blog' AND entity_id = ?", [blogId]),
      ]);
      const updated = mapBlogRow(row, seoRow);

      await recordRevision(
        "blog",
        blogId,
        updated,
        String(req.body?.changeSummary || "Updated blog article"),
        req.adminUser!.id,
        req.adminUser!.name
      );
      invalidateCmsCache();
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "update",
        "blog",
        blogId,
        `Updated blog "${title}" (${status})`,
        getIp(req)
      );
      res.json({ blog: updated });
    })
  );

  router.delete(
    "/blogs/:id",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const blogId = Number(req.params.id);
      const existing = await queryOne<{ title: string }>("SELECT title FROM blog_articles WHERE id = ?", [blogId]);
      if (!existing) {
        res.status(404).json({ error: "Blog article not found." });
        return;
      }
      await execute("DELETE FROM seo_metadata WHERE entity_type = 'blog' AND entity_id = ?", [blogId]);
      await execute("DELETE FROM blog_articles WHERE id = ?", [blogId]);
      invalidateCmsCache();
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "delete",
        "blog",
        blogId,
        `Deleted blog "${existing.title}"`,
        getIp(req)
      );
      res.json({ ok: true });
    })
  );

  router.get(
    "/blogs/:id/revisions",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const blogId = Number(req.params.id);
      const rows = await query<any>(
        "SELECT * FROM content_revisions WHERE entity_type = 'blog' AND entity_id = ? ORDER BY version_number DESC LIMIT 20",
        [blogId]
      );
      res.json({
        revisions: rows.map((r) => ({
          id: Number(r.id),
          entityType: "blog",
          entityId: Number(r.entity_id),
          versionNumber: Number(r.version_number),
          snapshot: JSON.parse(r.snapshot_json || "{}"),
          changeSummary: String(r.change_summary),
          authorName: String(r.author_name),
          createdAt: toIsoString(r.created_at),
        })),
      });
    })
  );

  router.post(
    "/blogs/:id/restore/:revId",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const blogId = Number(req.params.id);
      const revId = Number(req.params.revId);
      const rev = await queryOne<any>(
        "SELECT * FROM content_revisions WHERE id = ? AND entity_type = 'blog' AND entity_id = ?",
        [revId, blogId]
      );
      if (!rev) {
        res.status(404).json({ error: "Revision not found." });
        return;
      }
      const snap = JSON.parse(rev.snapshot_json);
      await execute(
        `UPDATE blog_articles SET title = ?, excerpt = ?, content_html = ?, featured_image = ?, tags_json = ?, status = ?, updated_at = NOW()
         WHERE id = ?`,
        [
          snap.title,
          snap.excerpt || "",
          snap.contentHtml || "",
          snap.featuredImage || "",
          JSON.stringify(snap.tags || []),
          snap.status || "draft",
          blogId,
        ]
      );
      const row = await queryOne<any>(
        "SELECT b.*, c.name as category_name FROM blog_articles b LEFT JOIN blog_categories c ON c.id = b.category_id WHERE b.id = ?",
        [blogId]
      );
      const updated = mapBlogRow(row);
      invalidateCmsCache();
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "restore",
        "blog",
        blogId,
        `Restored blog revision v${rev.version_number}`,
        getIp(req)
      );
      res.json({ blog: updated });
    })
  );

  // ==========================================
  // 6. NEWS & UPDATES MANAGEMENT
  // ==========================================
  router.get(
    "/news",
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      const [rows, seoRows] = await Promise.all([
        query<any>("SELECT * FROM news_articles ORDER BY updated_at DESC, id DESC"),
        query<any>("SELECT * FROM seo_metadata WHERE entity_type = 'news'"),
      ]);
      const seoMap = new Map<number, any>();
      for (const s of seoRows) seoMap.set(Number(s.entity_id), s);

      res.json({ news: rows.map((r) => mapNewsRow(r, seoMap.get(Number(r.id)))) });
    })
  );

  router.post(
    "/news",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const title = String(req.body?.title || "").trim();
      const slug = normalizeSlug(String(req.body?.slug || title), false);
      const category = String(req.body?.category || "Company Announcement").trim();
      const shortDescription = String(req.body?.shortDescription || "").trim();
      const contentHtml = sanitizeHtml(String(req.body?.contentHtml || ""));
      const featuredImage = String(req.body?.featuredImage || "").trim();
      const authorName = String(req.body?.authorName || req.adminUser!.name).trim();
      const status = req.body?.status === "published" ? "published" : "draft";
      const publishedAt = req.body?.publishedAt
        ? toMysqlDateTime(String(req.body.publishedAt))
        : status === "published"
          ? toMysqlDateTime(new Date())
          : null;

      if (!title || !slug) {
        res.status(400).json({ error: "News title and slug are required." });
        return;
      }
      const dup = await queryOne("SELECT id FROM news_articles WHERE slug = ?", [slug]);
      if (dup) {
        res.status(409).json({ error: `A news article with slug "${slug}" already exists.` });
        return;
      }

      const info = await execute(
        `INSERT INTO news_articles (title, slug, category, short_description, content_html, featured_image, author_name, author_id, status, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [title, slug, category, shortDescription, contentHtml, featuredImage, authorName, req.adminUser!.id, status, publishedAt]
      );

      const newsId = Number(info.insertId);
      const seoIn = req.body?.seo || {};
      await upsertSeoMetadata("news", newsId, {
        slug: `/news/${slug}`,
        seoTitle: seoIn.seoTitle || `${title} | Rejoy Solar Power News`,
        metaDescription: seoIn.metaDescription || shortDescription || title,
        focusKeywords: seoIn.focusKeywords || category,
        canonicalUrl: seoIn.canonicalUrl || `https://rejoysolarpower.in/news/${slug}`,
        ogTitle: seoIn.ogTitle || title,
        ogDescription: seoIn.ogDescription || shortDescription,
        ogImage: seoIn.ogImage || featuredImage || "https://erp.rejoysolarpower.com/logo-dark.png",
        robots: seoIn.robots || "index, follow",
        schemaType: "NewsArticle",
      });

      const [row, seoRow] = await Promise.all([
        queryOne<any>("SELECT * FROM news_articles WHERE id = ?", [newsId]),
        queryOne<any>("SELECT * FROM seo_metadata WHERE entity_type = 'news' AND entity_id = ?", [newsId]),
      ]);
      const created = mapNewsRow(row, seoRow);

      invalidateCmsCache();
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "create",
        "news",
        newsId,
        `Created news "${title}" (${status})`,
        getIp(req)
      );
      res.status(201).json({ item: created });
    })
  );

  router.put(
    "/news/:id",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const newsId = Number(req.params.id);
      const existing = await queryOne<any>("SELECT * FROM news_articles WHERE id = ?", [newsId]);
      if (!existing) {
        res.status(404).json({ error: "News article not found." });
        return;
      }

      const title = String(req.body?.title ?? existing.title).trim();
      const nextSlug = req.body?.slug !== undefined ? normalizeSlug(String(req.body.slug), false) : existing.slug;
      const dup = await queryOne("SELECT id FROM news_articles WHERE slug = ? AND id != ?", [nextSlug, newsId]);
      if (dup) {
        res.status(409).json({ error: `Slug "${nextSlug}" is already in use.` });
        return;
      }

      const status =
        req.body?.status === "published" ? "published" : req.body?.status === "draft" ? "draft" : existing.status;
      const publishedAt =
        req.body?.publishedAt !== undefined
          ? toMysqlDateTime(req.body.publishedAt)
          : status === "published" && !existing.published_at
            ? toMysqlDateTime(new Date())
            : toMysqlDateTime(existing.published_at);
      const contentHtml =
        req.body?.contentHtml !== undefined ? sanitizeHtml(String(req.body.contentHtml)) : existing.content_html;

      await execute(
        `UPDATE news_articles
         SET title = ?, slug = ?, category = ?, short_description = ?, content_html = ?, featured_image = ?, author_name = ?, status = ?, published_at = ?, updated_at = NOW()
         WHERE id = ?`,
        [
          title,
          nextSlug,
          String(req.body?.category ?? existing.category).trim(),
          String(req.body?.shortDescription ?? existing.short_description).trim(),
          contentHtml,
          String(req.body?.featuredImage ?? existing.featured_image).trim(),
          String(req.body?.authorName ?? existing.author_name).trim(),
          status,
          publishedAt,
          newsId,
        ]
      );

      if (existing.slug !== nextSlug && existing.status === "published") {
        await createRedirectIfSlugChanged(`/news/${existing.slug}`, `/news/${nextSlug}`);
      }
      if (req.body?.seo) {
        await upsertSeoMetadata("news", newsId, { ...req.body.seo, slug: `/news/${nextSlug}` });
      } else if (existing.slug !== nextSlug) {
        await upsertSeoMetadata("news", newsId, { slug: `/news/${nextSlug}` });
      }

      const [row, seoRow] = await Promise.all([
        queryOne<any>("SELECT * FROM news_articles WHERE id = ?", [newsId]),
        queryOne<any>("SELECT * FROM seo_metadata WHERE entity_type = 'news' AND entity_id = ?", [newsId]),
      ]);
      const updated = mapNewsRow(row, seoRow);

      invalidateCmsCache();
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "update",
        "news",
        newsId,
        `Updated news "${title}" (${status})`,
        getIp(req)
      );
      res.json({ item: updated });
    })
  );

  router.delete(
    "/news/:id",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const newsId = Number(req.params.id);
      const existing = await queryOne<{ title: string }>("SELECT title FROM news_articles WHERE id = ?", [newsId]);
      if (!existing) {
        res.status(404).json({ error: "News article not found." });
        return;
      }
      await execute("DELETE FROM seo_metadata WHERE entity_type = 'news' AND entity_id = ?", [newsId]);
      await execute("DELETE FROM news_articles WHERE id = ?", [newsId]);
      invalidateCmsCache();
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "delete",
        "news",
        newsId,
        `Deleted news "${existing.title}"`,
        getIp(req)
      );
      res.json({ ok: true });
    })
  );

  // ==========================================
  // 7. ABOUT US & COMPANY INFO MANAGER
  // ==========================================
  router.get(
    "/about",
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      res.json({ about: await getSettingJson("about_content", null) });
    })
  );

  router.put(
    "/about",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const payload = req.body?.about;
      if (!payload || typeof payload !== "object") {
        res.status(400).json({ error: "Invalid About Us payload." });
        return;
      }
      await setSettingJson("about_content", payload);

      if (Array.isArray(payload.teamMembers)) {
        const keepKeys: string[] = [];
        for (let idx = 0; idx < payload.teamMembers.length; idx += 1) {
          const m = payload.teamMembers[idx] || {};
          const memberKey = String(m.id || `dir-${idx + 1}`).slice(0, 64);
          keepKeys.push(memberKey);
          await execute(
            `INSERT INTO team_members (member_key, name, role, experience, photo_url, asset_key, sort_order, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1)
             ON DUPLICATE KEY UPDATE
               name = VALUES(name),
               role = VALUES(role),
               experience = VALUES(experience),
               photo_url = VALUES(photo_url),
               asset_key = COALESCE(NULLIF(VALUES(asset_key), ''), asset_key),
               sort_order = VALUES(sort_order),
               is_active = 1`,
            [
              memberKey,
              String(m.name || "").trim(),
              String(m.role || "").trim(),
              String(m.experience || "").trim(),
              String(m.photoUrl || "").trim(),
              String(m.defaultAssetKey || "").trim(),
              idx + 1,
            ]
          );
        }
        if (keepKeys.length > 0) {
          const placeholders = keepKeys.map(() => "?").join(", ");
          await execute(`DELETE FROM team_members WHERE member_key NOT IN (${placeholders})`, keepKeys);
        } else {
          await execute("DELETE FROM team_members");
        }
      }

      if (Array.isArray(payload.milestones)) {
        await execute("DELETE FROM company_milestones");
        for (let idx = 0; idx < payload.milestones.length; idx += 1) {
          const ms = payload.milestones[idx] || {};
          await execute(
            `INSERT INTO company_milestones (milestone_key, year_label, title, description, sort_order, is_active)
             VALUES (?, ?, ?, ?, ?, 1)`,
            [
              `m-${idx + 1}`,
              String(ms.year || "").trim().slice(0, 32),
              String(ms.title || "").trim().slice(0, 191),
              String(ms.description || "").trim(),
              idx + 1,
            ]
          );
        }
      }

      if (Array.isArray(payload.stats)) {
        await execute("DELETE FROM company_statistics");
        for (let idx = 0; idx < payload.stats.length; idx += 1) {
          const st = payload.stats[idx] || {};
          await execute(
            `INSERT INTO company_statistics (stat_key, value_text, label, sublabel, sort_order, is_active)
             VALUES (?, ?, ?, ?, ?, 1)`,
            [
              `stat-${idx + 1}`,
              String(st.value || "").trim().slice(0, 64),
              String(st.label || "").trim().slice(0, 191),
              String(st.sublabel || "").trim().slice(0, 255),
              idx + 1,
            ]
          );
        }
      }

      invalidateCmsCache();
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "update",
        "about_content",
        "about",
        "Updated About Us company & team information",
        getIp(req)
      );
      res.json({ about: payload });
    })
  );

  // ==========================================
  // 8. MEDIA LIBRARY MANAGER
  // ==========================================
  router.get(
    "/media/folders",
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      const folders = await query("SELECT * FROM media_folders ORDER BY name ASC");
      res.json({ folders });
    })
  );

  router.post(
    "/media/folders",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || "").trim();
      if (!name) {
        res.status(400).json({ error: "Folder name is required." });
        return;
      }
      const info = await execute("INSERT INTO media_folders (name, parent_id) VALUES (?, NULL)", [name]);
      res.status(201).json({ id: Number(info.insertId), name, parentId: null });
    })
  );

  router.get(
    "/media",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const search = String(req.query.q || "").trim().toLowerCase();
      const typeFilter = String(req.query.type || "all").toLowerCase();
      const folderId = req.query.folderId ? Number(req.query.folderId) : null;

      const rows = await query<any>(
        `SELECT m.*, f.name as folder_name
         FROM media_library m
         LEFT JOIN media_folders f ON f.id = m.folder_id
         ORDER BY m.created_at DESC, m.id DESC`
      );

      let files = rows.map((r) => ({
        id: Number(r.id),
        folderId: r.folder_id ? Number(r.folder_id) : null,
        folderName: r.folder_name || "Unfiled",
        filename: String(r.filename),
        originalName: String(r.original_name),
        mimeType: String(r.mime_type),
        mediaType: r.media_type === "video" ? "video" : "image",
        url: String(r.url),
        webpUrl: r.webp_url || null,
        fileSize: Number(r.file_size),
        width: r.width ? Number(r.width) : null,
        height: r.height ? Number(r.height) : null,
        altText: String(r.alt_text || ""),
        title: String(r.title || ""),
        description: String(r.description || ""),
        uploadedBy: r.uploaded_by ? Number(r.uploaded_by) : null,
        createdAt: toIsoString(r.created_at),
        updatedAt: toIsoString(r.updated_at),
      }));

      if (search) {
        files = files.filter(
          (f) =>
            f.originalName.toLowerCase().includes(search) ||
            f.title.toLowerCase().includes(search) ||
            f.altText.toLowerCase().includes(search)
        );
      }
      if (typeFilter === "image" || typeFilter === "video") {
        files = files.filter((f) => f.mediaType === typeFilter);
      }
      if (folderId) {
        files = files.filter((f) => f.folderId === folderId);
      }

      res.json({ files });
    })
  );

  router.post(
    "/media/upload",
    upload.fields([
      { name: "file", maxCount: 1 },
      { name: "webp", maxCount: 1 },
    ]),
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const filesMap = req.files as Record<string, Express.Multer.File[]> | undefined;
      const primary = filesMap?.file?.[0];
      const webpVariant = filesMap?.webp?.[0];

      if (!primary) {
        res.status(400).json({ error: "No file provided for upload." });
        return;
      }

      const isVideo = ALLOWED_VIDEO_MIMES.has(primary.mimetype);
      const ext = ALLOWED_IMAGE_MIMES.get(primary.mimetype) || ALLOWED_VIDEO_MIMES.get(primary.mimetype) || "";
      const baseSlug =
        primary.originalname
          .replace(/\.[^.]+$/, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .slice(0, 32) || "media";
      const uniqueName = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${baseSlug}${ext}`;
      const diskPath = resolveUploadPath(uniqueName);
      const fileBuffer =
        primary.mimetype === "image/svg+xml"
          ? Buffer.from(sanitizeSvg(primary.buffer.toString("utf-8")), "utf-8")
          : primary.buffer;
      fs.writeFileSync(diskPath, fileBuffer);

      let webpUrl: string | null = null;
      if (webpVariant && !isVideo) {
        const webpName = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${baseSlug}.webp`;
        const webpPath = resolveUploadPath(webpName);
        fs.writeFileSync(webpPath, webpVariant.buffer);
        webpUrl = `/uploads/${webpName}`;
      }

      const publicUrl = `/uploads/${uniqueName}`;
      const folderId = req.body?.folderId ? Number(req.body.folderId) : null;
      const width = req.body?.width ? Number(req.body.width) : null;
      const height = req.body?.height ? Number(req.body.height) : null;
      const altText = String(req.body?.altText || primary.originalname.replace(/\.[^.]+$/, "")).trim();
      const title = String(req.body?.title || altText).trim();
      const description = String(req.body?.description || "").trim();

      const info = await execute(
        `INSERT INTO media_library (folder_id, filename, original_name, mime_type, media_type, url, webp_url, file_size, width, height, alt_text, title, description, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          folderId,
          uniqueName,
          primary.originalname,
          primary.mimetype,
          isVideo ? "video" : "image",
          publicUrl,
          webpUrl,
          primary.size,
          width,
          height,
          altText,
          title,
          description,
          req.adminUser!.id,
        ]
      );

      const id = Number(info.insertId);
      const row = await queryOne<any>("SELECT * FROM media_library WHERE id = ?", [id]);
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "upload",
        "media",
        id,
        `Uploaded media "${primary.originalname}"`,
        getIp(req)
      );
      res.status(201).json({
        file: {
          id,
          folderId: row.folder_id ? Number(row.folder_id) : null,
          filename: row.filename,
          originalName: row.original_name,
          mimeType: row.mime_type,
          mediaType: row.media_type,
          url: row.url,
          webpUrl: row.webp_url,
          fileSize: Number(row.file_size),
          width: row.width ? Number(row.width) : null,
          height: row.height ? Number(row.height) : null,
          altText: row.alt_text,
          title: row.title,
          description: row.description,
          createdAt: toIsoString(row.created_at),
          updatedAt: toIsoString(row.updated_at),
        },
      });
    })
  );

  // Replace existing media file in-place
  router.post(
    "/media/:id/replace",
    upload.single("file"),
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = await queryOne<any>("SELECT * FROM media_library WHERE id = ?", [id]);
      if (!existing) {
        res.status(404).json({ error: "Media file not found." });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: "Replacement file is required." });
        return;
      }
      if (!String(existing.url).startsWith("/uploads/")) {
        res.status(400).json({ error: "Only uploaded files in /uploads/ can be replaced in-place." });
        return;
      }

      const diskPath = resolveUploadPath(existing.filename);
      const replaceBuf =
        req.file.mimetype === "image/svg+xml"
          ? Buffer.from(sanitizeSvg(req.file.buffer.toString("utf-8")), "utf-8")
          : req.file.buffer;
      fs.writeFileSync(diskPath, replaceBuf);
      const width = req.body?.width ? Number(req.body.width) : existing.width;
      const height = req.body?.height ? Number(req.body.height) : existing.height;

      await execute(
        `UPDATE media_library
         SET original_name = ?, mime_type = ?, file_size = ?, width = ?, height = ?, updated_at = NOW()
         WHERE id = ?`,
        [req.file.originalname, req.file.mimetype, req.file.size, width, height, id]
      );

      invalidateCmsCache();
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "replace",
        "media",
        id,
        `Replaced media file "${existing.original_name}" in-place`,
        getIp(req)
      );
      const updated = await queryOne<any>("SELECT * FROM media_library WHERE id = ?", [id]);
      res.json({ file: updated });
    })
  );

  router.put(
    "/media/:id",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = await queryOne<any>("SELECT * FROM media_library WHERE id = ?", [id]);
      if (!existing) {
        res.status(404).json({ error: "Media file not found." });
        return;
      }

      const title = String(req.body?.title ?? existing.title).trim();
      const altText = String(req.body?.altText ?? existing.alt_text).trim();
      const description = String(req.body?.description ?? existing.description).trim();
      const originalName = String(req.body?.originalName ?? existing.original_name).trim();
      const folderId =
        req.body?.folderId !== undefined ? (req.body.folderId ? Number(req.body.folderId) : null) : existing.folder_id;

      await execute(
        `UPDATE media_library
         SET title = ?, alt_text = ?, description = ?, original_name = ?, folder_id = ?, updated_at = NOW()
         WHERE id = ?`,
        [title, altText, description, originalName, folderId, id]
      );

      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "update",
        "media",
        id,
        `Updated metadata for "${originalName}"`,
        getIp(req)
      );
      res.json({ ok: true });
    })
  );

  router.delete(
    "/media/:id",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = await queryOne<any>("SELECT * FROM media_library WHERE id = ?", [id]);
      if (!existing) {
        res.status(404).json({ error: "Media file not found." });
        return;
      }

      const force = req.query.force === "true";
      const urlPattern = `%${existing.url}%`;
      const [refPagesRow, refBlogsRow, refNewsRow, refSettingsRow] = await Promise.all([
        queryOne<{ c: number }>("SELECT COUNT(*) as c FROM page_sections WHERE content_json LIKE ?", [urlPattern]),
        queryOne<{ c: number }>(
          "SELECT COUNT(*) as c FROM blog_articles WHERE featured_image LIKE ? OR content_html LIKE ?",
          [urlPattern, urlPattern]
        ),
        queryOne<{ c: number }>(
          "SELECT COUNT(*) as c FROM news_articles WHERE featured_image LIKE ? OR content_html LIKE ?",
          [urlPattern, urlPattern]
        ),
        queryOne<{ c: number }>("SELECT COUNT(*) as c FROM website_settings WHERE value_json LIKE ?", [urlPattern]),
      ]);
      const totalRefs =
        Number(refPagesRow?.c || 0) +
        Number(refBlogsRow?.c || 0) +
        Number(refNewsRow?.c || 0) +
        Number(refSettingsRow?.c || 0);

      if (totalRefs > 0 && !force) {
        res.status(409).json({
          error: `This file is currently referenced in ${totalRefs} content item(s). Confirm force deletion to proceed.`,
          referencesCount: totalRefs,
        });
        return;
      }

      if (String(existing.url).startsWith("/uploads/")) {
        try {
          const diskPath = resolveUploadPath(existing.filename);
          if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
          if (existing.webp_url && String(existing.webp_url).startsWith("/uploads/")) {
            const webpPath = resolveUploadPath(path.basename(existing.webp_url));
            if (fs.existsSync(webpPath)) fs.unlinkSync(webpPath);
          }
        } catch {
          // ignore disk cleanup errors
        }
      }

      await execute("DELETE FROM media_library WHERE id = ?", [id]);
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "delete",
        "media",
        id,
        `Deleted media "${existing.original_name}"`,
        getIp(req)
      );
      res.json({ ok: true });
    })
  );

  // ==========================================
  // 9. SEO & REDIRECTS MANAGEMENT
  // ==========================================
  router.get(
    "/seo",
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      const [seoRows, redirects] = await Promise.all([
        query<any>("SELECT * FROM seo_metadata ORDER BY entity_type ASC, slug ASC"),
        query<any>("SELECT * FROM slug_redirects ORDER BY id DESC"),
      ]);
      res.json({
        seoList: seoRows.map(mapSeoRow),
        redirects: redirects.map((r) => ({
          id: Number(r.id),
          oldSlug: String(r.old_slug),
          newSlug: String(r.new_slug),
          statusCode: Number(r.status_code),
          createdAt: toIsoString(r.created_at),
        })),
      });
    })
  );

  router.put(
    "/seo",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const entityType = req.body?.entityType;
      const entityId = Number(req.body?.entityId || 0);
      if (!["page", "blog", "news", "global"].includes(entityType)) {
        res.status(400).json({ error: "Invalid SEO entityType." });
        return;
      }
      const saved = await upsertSeoMetadata(entityType, entityId, req.body);
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "update",
        "seo_metadata",
        `${entityType}:${entityId}`,
        `Updated SEO metadata for ${saved.slug}`,
        getIp(req)
      );
      res.json({ seo: saved });
    })
  );

  router.post(
    "/redirects",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const oldSlug = normalizeSlug(String(req.body?.oldSlug || ""), true);
      const newSlug = normalizeSlug(String(req.body?.newSlug || ""), true);
      if (!oldSlug || !newSlug || oldSlug === "/" || oldSlug === newSlug) {
        res.status(400).json({ error: "Valid distinct old and new slugs are required." });
        return;
      }
      const result = await createRedirectIfSlugChanged(oldSlug, newSlug);
      if (!result.ok) {
        res.status(400).json({ error: result.error || "Invalid redirect rule." });
        return;
      }
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "create",
        "redirect",
        oldSlug,
        `Created 301 redirect ${oldSlug} -> ${newSlug}`,
        getIp(req)
      );
      const redirects = await query("SELECT * FROM slug_redirects ORDER BY id DESC");
      res.status(201).json({ redirects });
    })
  );

  router.delete(
    "/redirects/:id",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      await execute("DELETE FROM slug_redirects WHERE id = ?", [id]);
      invalidateCmsCache();
      res.json({ ok: true });
    })
  );

  // ==========================================
  // 10. SETTINGS, LEADS & USERS/RBAC
  // ==========================================
  router.get(
    "/settings",
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      res.json({
        companyInfo: await getSettingJson("company_info", null),
      });
    })
  );

  router.put(
    "/settings",
    requireSuperAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const payload = req.body?.companyInfo;
      if (!payload || typeof payload !== "object") {
        res.status(400).json({ error: "Invalid settings payload." });
        return;
      }
      await setSettingJson("company_info", payload);
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "update",
        "website_settings",
        "company_info",
        "Updated global company & contact settings",
        getIp(req)
      );
      res.json({ companyInfo: payload });
    })
  );

  // ==========================================
  // 10B. EMAIL CONFIGURATION (SMTP) — Super Admin strictly
  // ==========================================
  router.get(
    "/email-settings",
    requireSuperAdmin,
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      const data = await getAdminEmailSettingsView();
      res.json(data);
    })
  );

  router.put(
    "/email-settings",
    requireSuperAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const payload = req.body;
      if (!payload || typeof payload !== "object") {
        res.status(400).json({ error: "Invalid email configuration payload." });
        return;
      }

      try {
        const result = await saveEmailSettingsToDb(payload);
        await logAdminActivity(
          req.adminUser!.id,
          req.adminUser!.name,
          req.adminUser!.role,
          "update",
          "email_settings",
          result.settings.id || "smtp",
          `Updated SMTP email configuration (provider=${result.settings.provider}, host=${result.settings.smtpHost}:${result.settings.smtpPort}, enabled=${result.settings.isEnabled})`,
          getIp(req)
        );
        res.json({
          ok: true,
          message: "SMTP email configuration saved securely.",
          ...result,
        });
      } catch (err: any) {
        res.status(400).json({
          error: err?.message || "Failed to save SMTP email configuration.",
        });
      }
    })
  );

  router.post(
    "/email-settings/test",
    requireSuperAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const recipientEmail = String(req.body?.recipientEmail || "").trim();
      const override =
        req.body?.settings && typeof req.body.settings === "object"
          ? req.body.settings
          : undefined;

      const testResult = await sendTestSmtpEmail({
        recipientEmail,
        override,
      });

      const refreshed = await getAdminEmailSettingsView();

      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "test",
        "email_settings",
        refreshed.settings.id || "smtp",
        testResult.ok
          ? `SMTP test email sent successfully to ${recipientEmail}`
          : `SMTP test email failed (${testResult.errorCode || "ERROR"})`,
        getIp(req)
      );

      if (!testResult.ok) {
        res.status(400).json({
          ok: false,
          error: testResult.error || "Failed to send SMTP test email.",
          errorCode: testResult.errorCode,
          testedAt: testResult.testedAt,
          lastSuccessfulTestAt: testResult.lastSuccessfulTestAt,
          ...refreshed,
        });
        return;
      }

      res.json({
        ok: true,
        message: "Test email sent successfully! Check your recipient inbox.",
        messageId: testResult.messageId,
        testedAt: testResult.testedAt,
        lastSuccessfulTestAt: testResult.lastSuccessfulTestAt,
        ...refreshed,
      });
    })
  );

  router.get(
    "/leads",
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      const leads = await query("SELECT * FROM contact_leads ORDER BY id DESC LIMIT 200");
      res.json({ leads });
    })
  );

  router.put(
    "/leads/:id",
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const status = String(req.body?.status || "contacted");
      await execute("UPDATE contact_leads SET status = ? WHERE id = ?", [status, id]);
      res.json({ ok: true });
    })
  );

  // Users & Roles Management (Super Admin strictly)
  router.get(
    "/roles",
    requireSuperAdmin,
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      const roles = await query("SELECT id, name, label FROM roles ORDER BY id ASC");
      res.json({ roles });
    })
  );

  router.get(
    "/users",
    requireSuperAdmin,
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      const rows = await query<any>(
        `SELECT u.id, u.name, u.email, u.is_active, u.last_login_at, u.created_at, r.name as role_name, r.label as role_label
         FROM admin_users u
         JOIN roles r ON r.id = u.role_id
         ORDER BY u.id ASC`
      );
      res.json({
        users: rows.map((u) => ({
          id: Number(u.id),
          name: String(u.name),
          email: String(u.email),
          role: u.role_name,
          roleLabel: u.role_label,
          isActive: Boolean(u.is_active),
          lastLoginAt: toIsoString(u.last_login_at) || null,
          createdAt: toIsoString(u.created_at),
        })),
      });
    })
  );

  router.post(
    "/users",
    requireSuperAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || "").trim();
      const email = String(req.body?.email || "").trim().toLowerCase();
      const password = String(req.body?.password || "");
      const roleName = req.body?.role === "super_admin" ? "super_admin" : "editor";

      if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
        res.status(400).json({ error: "Name, valid email, and password (min 8 chars) are required." });
        return;
      }

      const dup = await queryOne("SELECT id FROM admin_users WHERE LOWER(email) = ?", [email]);
      if (dup) {
        res.status(409).json({ error: "An admin account with that email already exists." });
        return;
      }

      const roleRow = await queryOne<{ id: number }>("SELECT id FROM roles WHERE name = ?", [roleName]);
      if (!roleRow) {
        res.status(500).json({ error: "Selected role does not exist." });
        return;
      }

      const pwHash = hashPassword(password);
      const info = await execute(
        "INSERT INTO admin_users (name, email, password_hash, role_id, is_active) VALUES (?, ?, ?, ?, 1)",
        [name, email, pwHash, roleRow.id]
      );

      const newId = Number(info.insertId);
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "create",
        "admin_user",
        newId,
        `Created ${roleName} user "${email}"`,
        getIp(req)
      );
      res.status(201).json({ id: newId, name, email, role: roleName, isActive: true });
    })
  );

  router.put(
    "/users/:id",
    requireSuperAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = await queryOne<any>("SELECT * FROM admin_users WHERE id = ?", [id]);
      if (!existing) {
        res.status(404).json({ error: "User not found." });
        return;
      }

      const name = String(req.body?.name ?? existing.name).trim();
      const isActive = req.body?.isActive !== undefined ? (req.body.isActive ? 1 : 0) : existing.is_active;
      let roleId = existing.role_id;
      if (req.body?.role === "super_admin" || req.body?.role === "editor") {
        const r = await queryOne<{ id: number }>("SELECT id FROM roles WHERE name = ?", [req.body.role]);
        if (r) roleId = r.id;
      }

      if (id === req.adminUser!.id && !isActive) {
        res.status(400).json({ error: "You cannot deactivate your own active account." });
        return;
      }

      await execute(
        "UPDATE admin_users SET name = ?, role_id = ?, is_active = ?, updated_at = NOW() WHERE id = ?",
        [name, roleId, isActive, id]
      );

      if (req.body?.password && String(req.body.password).length >= 8) {
        await execute("UPDATE admin_users SET password_hash = ? WHERE id = ?", [
          hashPassword(String(req.body.password)),
          id,
        ]);
      }

      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "update",
        "admin_user",
        id,
        `Updated user "${existing.email}"`,
        getIp(req)
      );
      res.json({ ok: true });
    })
  );

  router.delete(
    "/users/:id",
    requireSuperAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      if (id === req.adminUser!.id) {
        res.status(400).json({ error: "You cannot delete your own account." });
        return;
      }
      const existing = await queryOne<{ email: string }>("SELECT email FROM admin_users WHERE id = ?", [id]);
      if (!existing) {
        res.status(404).json({ error: "User not found." });
        return;
      }
      await execute("DELETE FROM admin_users WHERE id = ?", [id]);
      await logAdminActivity(
        req.adminUser!.id,
        req.adminUser!.name,
        req.adminUser!.role,
        "delete",
        "admin_user",
        id,
        `Deleted admin user "${existing.email}"`,
        getIp(req)
      );
      res.json({ ok: true });
    })
  );

  router.get(
    "/activity-logs",
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      const logs = await query("SELECT * FROM activity_logs ORDER BY id DESC LIMIT 100");
      res.json({ logs });
    })
  );

  // ==========================================
  // 10b. PROTECTED DATABASE READ/WRITE DIAGNOSTIC (Rolled-Back Transaction)
  // ==========================================
  router.post(
    "/diagnostics/db",
    asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
      const dbCfg = getMysqlConfig();
      const dbStatus = getDbStatus();
      const probeKey = `__diag_rw_probe_${crypto.randomBytes(8).toString("hex")}`;

      const tableChecks = [
        "schema_migrations",
        "roles",
        "admin_users",
        "admin_sessions",
        "navigation_menus",
        "menu_items",
        "website_settings",
        "website_pages",
        "page_sections",
        "blog_categories",
        "blog_articles",
        "news_articles",
        "media_library",
        "seo_metadata",
        "slug_redirects",
        "content_revisions",
        "activity_logs",
      ];

      const tableCounts: Record<string, number> = {};
      for (const tbl of tableChecks) {
        const row = await queryOne<{ c: number }>(`SELECT COUNT(*) AS c FROM \`${tbl}\``);
        tableCounts[tbl] = Number(row?.c || 0);
      }

      const migrations = await query<{ id: string; applied_at: string }>(
        "SELECT id, applied_at FROM schema_migrations ORDER BY id ASC"
      );

      let writeInsideTx = false;
      let readInsideTx = false;
      let rolledBackCleanly = false;

      const conn = await getDbPool().getConnection();
      try {
        await conn.query("SET autocommit = 0");
        await conn.beginTransaction();
        await conn.execute(
          "INSERT INTO website_settings (`key`, value_json, updated_at) VALUES (?, ?, NOW())",
          [probeKey, JSON.stringify({ probe: true })]
        );
        writeInsideTx = true;
        const [rows]: any = await conn.query(
          "SELECT `key` FROM website_settings WHERE `key` = ? LIMIT 1",
          [probeKey]
        );
        readInsideTx = Array.isArray(rows) && rows.length === 1;
      } finally {
        try {
          await conn.rollback();
        } catch {
          // ignore rollback error
        }
        try {
          await conn.query("SET autocommit = 1");
        } catch {
          // ignore autocommit reset error
        }
        conn.release();
      }

      const afterRollback = await queryOne<{ c: number }>(
        "SELECT COUNT(*) AS c FROM website_settings WHERE `key` = ?",
        [probeKey]
      );
      rolledBackCleanly = Number(afterRollback?.c || 0) === 0;

      res.json({
        ok: writeInsideTx && readInsideTx && rolledBackCleanly,
        database: dbStatus.connected ? "connected" : "disconnected",
        databaseNameConfigured: Boolean(dbCfg.database),
        readOk: true,
        writeInsideTransactionOk: writeInsideTx,
        readInsideTransactionOk: readInsideTx,
        rolledBackCleanly,
        migrationsApplied: migrations.map((m) => m.id),
        tableCounts,
        timestamp: new Date().toISOString(),
      });
    })
  );

  // ==========================================
  // 11. DATABASE BACKUP & RESTORE (Super Admin Only)
  // ==========================================
  router.get("/backups", requireSuperAdmin, (_req: AuthenticatedRequest, res: Response) => {
    res.json({ backups: listDatabaseBackups() });
  });

  router.post(
    "/backups",
    requireSuperAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      try {
        const backup = await createDatabaseBackup("manual");
        await logAdminActivity(
          req.adminUser!.id,
          req.adminUser!.name,
          req.adminUser!.role,
          "backup",
          "database",
          backup.filename,
          `Created manual MySQL backup (${backup.filename})`,
          getIp(req)
        );
        res.status(201).json({ backup, backups: listDatabaseBackups() });
      } catch (err: any) {
        res.status(500).json({ error: err.message || "Failed to create database backup." });
      }
    })
  );

  router.get("/backups/:filename/download", requireSuperAdmin, (req: AuthenticatedRequest, res: Response) => {
    try {
      const fullPath = resolveSafeBackupPath(req.params.filename);
      if (!fs.existsSync(fullPath)) {
        res.status(404).json({ error: "Backup file not found." });
        return;
      }
      res.download(fullPath, path.basename(fullPath));
    } catch (err: any) {
      res.status(400).json({ error: err.message || "Invalid backup filename." });
    }
  });

  router.post(
    "/backups/restore",
    requireSuperAdmin,
    backupUpload.single("file"),
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      let tempUploadPath: string | null = null;
      try {
        let sourcePath = "";
        let sourceLabel = "";

        if (req.file) {
          if (!req.file.originalname.toLowerCase().endsWith(".json")) {
            res.status(400).json({
              error:
                "MySQL restore accepts .json snapshot files created by the CMS backup tool. Legacy .db archives cannot be restored directly into MySQL.",
            });
            return;
          }
          tempUploadPath = path.resolve(
            path.dirname(resolveSafeBackupPath("temp.json")),
            `.tmp_restore_${Date.now()}_${crypto.randomBytes(4).toString("hex")}.json`
          );
          fs.writeFileSync(tempUploadPath, req.file.buffer);
          sourcePath = tempUploadPath;
          sourceLabel = req.file.originalname;
        } else if (req.body?.filename) {
          sourcePath = resolveSafeBackupPath(String(req.body.filename));
          if (!fs.existsSync(sourcePath)) {
            res.status(404).json({ error: "Selected backup file does not exist." });
            return;
          }
          sourceLabel = path.basename(sourcePath);
        } else {
          res.status(400).json({ error: "Provide an existing backup filename or upload a .json backup file." });
          return;
        }

        const { safetyBackup } = await restoreDatabaseFromFile(sourcePath, req.adminSession?.id);
        await logAdminActivity(
          req.adminUser!.id,
          req.adminUser!.name,
          req.adminUser!.role,
          "restore",
          "database",
          sourceLabel,
          `Restored MySQL CMS database from "${sourceLabel}" (pre-restore snapshot: ${safetyBackup.filename})`,
          getIp(req)
        );
        res.json({
          ok: true,
          message: `Database restored safely from "${sourceLabel}". Pre-restore safety backup saved as "${safetyBackup.filename}".`,
          safetyBackup,
          backups: listDatabaseBackups(),
        });
      } catch (err: any) {
        res.status(400).json({ error: err.message || "Failed to restore database backup." });
      } finally {
        if (tempUploadPath && fs.existsSync(tempUploadPath)) {
          try {
            fs.unlinkSync(tempUploadPath);
          } catch {
            // ignore cleanup error
          }
        }
      }
    })
  );

  router.delete(
    "/backups/:filename",
    requireSuperAdmin,
    asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
      try {
        deleteDatabaseBackup(req.params.filename);
        await logAdminActivity(
          req.adminUser!.id,
          req.adminUser!.name,
          req.adminUser!.role,
          "delete",
          "database_backup",
          req.params.filename,
          `Deleted backup "${req.params.filename}"`,
          getIp(req)
        );
        res.json({ ok: true, backups: listDatabaseBackups() });
      } catch (err: any) {
        res.status(400).json({ error: err.message || "Failed to delete backup file." });
      }
    })
  );

  // Clean JSON error handler for multer/upload/route errors
  router.use((err: any, _req: express.Request, res: Response, _next: express.NextFunction) => {
    const status = err?.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    res.status(status).json({ error: err?.message || "Invalid request." });
  });

  app.use("/api/admin", router);
}
