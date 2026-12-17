import { execute, isDbReady, query, queryOne, toIsoString } from "./db.js";
import type {
  AboutContentConfig,
  AboutMilestone,
  AboutStatItem,
  AboutTeamMember,
  BlogArticleRecord,
  BlogCategoryRecord,
  CmsPageRecord,
  CompanyDetailsRecord,
  CompanySettingsConfig,
  DistrictLocationCmsRecord,
  FaqCmsRecord,
  FooterConfig,
  HeroSlideCmsRecord,
  MenuItemRecord,
  NewsArticleRecord,
  PageBlock,
  ProjectCmsRecord,
  PublicCmsBootstrap,
  SeoMetadataRecord,
  ServiceCmsRecord,
  SlugRedirectRecord,
  SubsidyCmsRecord,
} from "../src/types/cms.js";

let cmsVersion = 1;
let cachedBootstrap: PublicCmsBootstrap | null = null;

export function invalidateCmsCache(): void {
  cmsVersion += 1;
  cachedBootstrap = null;
}

export function normalizeSlug(raw: string, ensureLeadingSlash = true): string {
  const cleaned = String(raw || "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-zA-Z0-9/_-]/g, "")
    .replace(/\/+/g, "/");
  if (!cleaned || cleaned === "/") {
    return ensureLeadingSlash ? "/" : "";
  }
  const withoutTrailing = cleaned.replace(/\/+$/, "");
  if (ensureLeadingSlash) {
    return withoutTrailing.startsWith("/") ? withoutTrailing.toLowerCase() : `/${withoutTrailing.toLowerCase()}`;
  }
  return withoutTrailing.replace(/^\/+/, "").toLowerCase();
}

export function sanitizeHtml(input: string): string {
  if (!input) return "";
  let html = String(input);
  html = html.replace(/<\s*(script|style|iframe|object|embed|form|input|button|meta|link|base)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "");
  html = html.replace(/<\s*(script|style|iframe|object|embed|form|input|button|meta|link|base)[^>]*\/?>/gi, "");
  html = html.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  html = html.replace(/(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data):[\s\S]*?\2/gi, '$1="#"');
  html = html.replace(/(href|src)\s*=\s*(?:javascript|vbscript|data):[^\s>]+/gi, '$1="#"');
  return html.trim();
}

export function sanitizeSvg(input: string): string {
  if (!input) return "";
  let svg = String(input);
  svg = svg.replace(/<\s*(script|foreignObject|iframe|object|embed|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "");
  svg = svg.replace(/<\s*(script|foreignObject|iframe|object|embed)[^>]*\/?>/gi, "");
  svg = svg.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  svg = svg.replace(/(?:xlink:)?(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html):[\s\S]*?\2/gi, '$1="#"');
  return svg;
}

export function sanitizeUrl(url: string, allowRelative = true): string {
  const trimmed = String(url || "").trim();
  if (!trimmed) return "";
  if (allowRelative && (trimmed.startsWith("/") || trimmed.startsWith("#"))) {
    return trimmed;
  }
  if (/^(https?:|mailto:|tel:)/i.test(trimmed)) {
    return trimmed;
  }
  return allowRelative ? `/${trimmed.replace(/^\/+/, "")}` : "";
}

export async function getSettingJson<T>(key: string, fallback: T): Promise<T> {
  const row = await queryOne<{ value_json: string }>(
    "SELECT value_json FROM website_settings WHERE `key` = ?",
    [key]
  );
  if (!row) return fallback;
  try {
    return JSON.parse(row.value_json) as T;
  } catch {
    return fallback;
  }
}

export async function setSettingJson(key: string, value: unknown): Promise<void> {
  await execute(
    `INSERT INTO website_settings (\`key\`, value_json, updated_at)
     VALUES (?, ?, NOW())
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = NOW()`,
    [key, JSON.stringify(value)]
  );
  invalidateCmsCache();
}

export async function getHeaderMenuTree(includeDisabled = false): Promise<MenuItemRecord[]> {
  const menu = await queryOne<{ id: number }>("SELECT id FROM navigation_menus WHERE location = 'header'");
  if (!menu) return [];

  const sql = includeDisabled
    ? "SELECT * FROM menu_items WHERE menu_id = ? ORDER BY sort_order ASC, id ASC"
    : "SELECT * FROM menu_items WHERE menu_id = ? AND is_enabled = 1 ORDER BY sort_order ASC, id ASC";
  const rows = await query<any>(sql, [menu.id]);

  const mapped: MenuItemRecord[] = rows.map((r) => ({
    id: Number(r.id),
    menuId: Number(r.menu_id),
    parentId: r.parent_id ? Number(r.parent_id) : null,
    label: String(r.label),
    url: String(r.url),
    pageKey: r.page_key || null,
    target: r.target === "_blank" ? "_blank" : "_self",
    itemType: r.item_type as "link" | "dropdown" | "cta",
    styleVariant: String(r.style_variant || "default"),
    sortOrder: Number(r.sort_order),
    isEnabled: Boolean(r.is_enabled),
    children: [],
  }));

  const byId = new Map<number, MenuItemRecord>();
  const roots: MenuItemRecord[] = [];
  for (const item of mapped) {
    byId.set(item.id, item);
  }
  for (const item of mapped) {
    if (item.parentId && byId.has(item.parentId)) {
      byId.get(item.parentId)!.children!.push(item);
    } else {
      roots.push(item);
    }
  }
  return roots;
}

export function mapSeoRow(r: any): SeoMetadataRecord {
  return {
    id: Number(r.id),
    entityType: r.entity_type,
    entityId: Number(r.entity_id),
    slug: String(r.slug || ""),
    seoTitle: String(r.seo_title || ""),
    metaDescription: String(r.meta_description || ""),
    focusKeywords: String(r.focus_keywords || ""),
    canonicalUrl: String(r.canonical_url || ""),
    ogTitle: String(r.og_title || ""),
    ogDescription: String(r.og_description || ""),
    ogImage: String(r.og_image || ""),
    robots: String(r.robots || "index, follow"),
    schemaType: String(r.schema_type || "Organization"),
    schemaJson: String(r.schema_json || "{}"),
    updatedAt: toIsoString(r.updated_at),
  };
}

export async function getPageSections(pageId: number, onlyVisible = false): Promise<PageBlock[]> {
  const sql = onlyVisible
    ? "SELECT * FROM page_sections WHERE page_id = ? AND is_visible = 1 ORDER BY sort_order ASC, id ASC"
    : "SELECT * FROM page_sections WHERE page_id = ? ORDER BY sort_order ASC, id ASC";
  const rows = await query<any>(sql, [pageId]);
  return rows.map((r) => {
    let parsedContent: PageBlock["content"] = {};
    try {
      parsedContent = JSON.parse(r.content_json || "{}");
    } catch {
      parsedContent = {};
    }
    return {
      id: Number(r.id),
      sectionType: r.section_type,
      title: String(r.title || ""),
      content: parsedContent,
      sortOrder: Number(r.sort_order),
      isVisible: Boolean(r.is_visible),
    };
  });
}

export async function getPageById(pageId: number, onlyVisibleSections = false): Promise<CmsPageRecord | null> {
  const r = await queryOne<any>(
    `SELECT p.*, u.name as author_name
     FROM website_pages p
     LEFT JOIN admin_users u ON u.id = p.author_id
     WHERE p.id = ?`,
    [pageId]
  );
  if (!r) return null;

  const [seoRow, sections] = await Promise.all([
    queryOne<any>("SELECT * FROM seo_metadata WHERE entity_type = 'page' AND entity_id = ?", [pageId]),
    getPageSections(pageId, onlyVisibleSections),
  ]);

  return {
    id: Number(r.id),
    slug: String(r.slug),
    pageKey: r.page_key || null,
    title: String(r.title),
    subtitle: String(r.subtitle || ""),
    heroKicker: String(r.hero_kicker || ""),
    status: r.status === "draft" ? "draft" : "published",
    isSystem: Boolean(r.is_system),
    template: String(r.template || "standard"),
    authorId: r.author_id ? Number(r.author_id) : null,
    authorName: r.author_name || "Admin",
    publishedAt: toIsoString(r.published_at) || null,
    createdAt: toIsoString(r.created_at),
    updatedAt: toIsoString(r.updated_at),
    sections,
    seo: seoRow ? mapSeoRow(seoRow) : undefined,
  };
}

export async function promoteDueScheduledBlogs(): Promise<void> {
  const due = await queryOne<{ c: number }>(
    "SELECT COUNT(*) as c FROM blog_articles WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= NOW()"
  );
  if ((due?.c || 0) > 0) {
    await execute(
      `UPDATE blog_articles
       SET status = 'published', published_at = COALESCE(published_at, scheduled_at, NOW()), updated_at = NOW()
       WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= NOW()`
    );
    invalidateCmsCache();
  }
}

function mapBlogRow(r: any, seoRow?: any): BlogArticleRecord {
  let gallery: string[] = [];
  let tags: string[] = [];
  try {
    gallery = JSON.parse(r.gallery_json || "[]");
  } catch {
    gallery = [];
  }
  try {
    tags = JSON.parse(r.tags_json || "[]");
  } catch {
    tags = [];
  }
  return {
    id: Number(r.id),
    title: String(r.title),
    slug: String(r.slug),
    categoryId: r.category_id ? Number(r.category_id) : null,
    categoryName: r.category_name || "Clean Energy",
    excerpt: String(r.excerpt || ""),
    contentHtml: String(r.content_html || ""),
    featuredImage: String(r.featured_image || ""),
    gallery,
    authorName: String(r.author_name || "Rejoy Editorial Team"),
    authorId: r.author_id ? Number(r.author_id) : null,
    readTime: String(r.read_time || "5 min read"),
    tags,
    status: r.status,
    isFeatured: Boolean(r.is_featured),
    publishedAt: toIsoString(r.published_at) || null,
    scheduledAt: toIsoString(r.scheduled_at) || null,
    createdAt: toIsoString(r.created_at),
    updatedAt: toIsoString(r.updated_at),
    seo: seoRow ? mapSeoRow(seoRow) : undefined,
  };
}

function mapNewsRow(r: any, seoRow?: any): NewsArticleRecord {
  return {
    id: Number(r.id),
    title: String(r.title),
    slug: String(r.slug),
    category: String(r.category || "Company Announcement"),
    shortDescription: String(r.short_description || ""),
    contentHtml: String(r.content_html || ""),
    featuredImage: String(r.featured_image || ""),
    authorName: String(r.author_name || "Rejoy Solar Press Desk"),
    authorId: r.author_id ? Number(r.author_id) : null,
    status: r.status,
    publishedAt: toIsoString(r.published_at) || null,
    createdAt: toIsoString(r.created_at),
    updatedAt: toIsoString(r.updated_at),
    seo: seoRow ? mapSeoRow(seoRow) : undefined,
  };
}

function safeParseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function syncBlogPostTags(articleId: number, tags: string[]): Promise<void> {
  const cleanTags = Array.from(
    new Set(
      (Array.isArray(tags) ? tags : [])
        .map((t) => String(t || "").trim())
        .filter(Boolean)
    )
  );
  await execute("DELETE FROM blog_post_tags WHERE article_id = ?", [articleId]);
  for (const tagName of cleanTags) {
    const tagSlug = normalizeSlug(tagName, false) || `tag-${Date.now()}`;
    await execute(
      "INSERT IGNORE INTO blog_tags (name, slug) VALUES (?, ?)",
      [tagName.slice(0, 128), tagSlug.slice(0, 128)]
    );
    const tagRow = await queryOne<{ id: number }>(
      "SELECT id FROM blog_tags WHERE slug = ? OR LOWER(name) = LOWER(?) LIMIT 1",
      [tagSlug.slice(0, 128), tagName.slice(0, 128)]
    );
    if (tagRow?.id) {
      await execute(
        "INSERT IGNORE INTO blog_post_tags (article_id, tag_id) VALUES (?, ?)",
        [articleId, tagRow.id]
      );
    }
  }
}

export async function getPublicBootstrap(): Promise<PublicCmsBootstrap> {
  await promoteDueScheduledBlogs();
  if (cachedBootstrap) {
    return cachedBootstrap;
  }

  const [
    settings,
    footer,
    about,
    headerMenu,
    pageRows,
    seoRows,
    blogCategories,
    blogRows,
    newsRows,
    redirectRows,
    companyDetailRow,
    statsRows,
    heroSlideRows,
    serviceRows,
    teamRows,
    milestoneRows,
    projectRows,
    faqRows,
    subsidyRows,
    locationRows,
  ] = await Promise.all([
    getSettingJson<CompanySettingsConfig>("company_info", {} as CompanySettingsConfig),
    getSettingJson<FooterConfig>("footer_config", {} as FooterConfig),
    getSettingJson<AboutContentConfig>("about_content", {} as AboutContentConfig),
    getHeaderMenuTree(false),
    query<any>(
      `SELECT p.*, u.name as author_name
       FROM website_pages p
       LEFT JOIN admin_users u ON u.id = p.author_id
       WHERE p.status = 'published'
       ORDER BY p.is_system DESC, p.id ASC`
    ),
    query<any>("SELECT * FROM seo_metadata"),
    query<BlogCategoryRecord>("SELECT * FROM blog_categories ORDER BY name ASC"),
    query<any>(
      `SELECT b.*, c.name as category_name
       FROM blog_articles b
       LEFT JOIN blog_categories c ON c.id = b.category_id
       WHERE b.status = 'published'
       ORDER BY b.is_featured DESC, COALESCE(b.published_at, b.created_at) DESC`
    ),
    query<any>(
      "SELECT * FROM news_articles WHERE status = 'published' ORDER BY COALESCE(published_at, created_at) DESC"
    ),
    query<any>("SELECT * FROM slug_redirects ORDER BY id DESC"),
    queryOne<any>("SELECT * FROM company_details WHERE detail_key = 'primary' LIMIT 1"),
    query<any>("SELECT * FROM company_statistics WHERE is_active = 1 ORDER BY sort_order ASC, id ASC"),
    query<any>("SELECT * FROM hero_slides WHERE is_active = 1 ORDER BY sort_order ASC, id ASC"),
    query<any>("SELECT * FROM services WHERE is_active = 1 ORDER BY sort_order ASC, id ASC"),
    query<any>("SELECT * FROM team_members WHERE is_active = 1 ORDER BY sort_order ASC, id ASC"),
    query<any>("SELECT * FROM company_milestones WHERE is_active = 1 ORDER BY sort_order ASC, id ASC"),
    query<any>("SELECT * FROM projects WHERE is_active = 1 ORDER BY sort_order ASC, id ASC"),
    query<any>("SELECT * FROM faqs WHERE is_active = 1 ORDER BY sort_order ASC, id ASC"),
    query<any>("SELECT * FROM solar_subsidy_data WHERE is_active = 1 ORDER BY sort_order ASC, id ASC"),
    query<any>("SELECT * FROM district_locations WHERE is_active = 1 ORDER BY sort_order ASC, id ASC"),
  ]);

  const seoList = seoRows.map(mapSeoRow);
  const seoByEntity = new Map<string, SeoMetadataRecord>();
  for (const s of seoList) {
    seoByEntity.set(`${s.entityType}:${s.entityId}`, s);
  }

  const allSections = await query<any>(
    "SELECT * FROM page_sections WHERE is_visible = 1 ORDER BY page_id ASC, sort_order ASC, id ASC"
  );
  const sectionsByPage = new Map<number, PageBlock[]>();
  for (const r of allSections) {
    let parsedContent: PageBlock["content"] = {};
    try {
      parsedContent = JSON.parse(r.content_json || "{}");
    } catch {
      parsedContent = {};
    }
    const list = sectionsByPage.get(Number(r.page_id)) || [];
    list.push({
      id: Number(r.id),
      sectionType: r.section_type,
      title: String(r.title || ""),
      content: parsedContent,
      sortOrder: Number(r.sort_order),
      isVisible: Boolean(r.is_visible),
    });
    sectionsByPage.set(Number(r.page_id), list);
  }

  const pages: CmsPageRecord[] = pageRows.map((r) => ({
    id: Number(r.id),
    slug: String(r.slug),
    pageKey: r.page_key || null,
    title: String(r.title),
    subtitle: String(r.subtitle || ""),
    heroKicker: String(r.hero_kicker || ""),
    status: "published",
    isSystem: Boolean(r.is_system),
    template: String(r.template || "standard"),
    authorId: r.author_id ? Number(r.author_id) : null,
    authorName: r.author_name || "Rejoy Editorial Team",
    publishedAt: toIsoString(r.published_at) || null,
    createdAt: toIsoString(r.created_at),
    updatedAt: toIsoString(r.updated_at),
    sections: sectionsByPage.get(Number(r.id)) || [],
    seo: seoByEntity.get(`page:${r.id}`),
  }));

  const blogs = blogRows.map((b) => mapBlogRow(b, seoByEntity.get(`blog:${b.id}`)));
  const news = newsRows.map((n) => mapNewsRow(n, seoByEntity.get(`news:${n.id}`)));
  const redirects: SlugRedirectRecord[] = redirectRows.map((r) => ({
    id: Number(r.id),
    oldSlug: String(r.old_slug),
    newSlug: String(r.new_slug),
    statusCode: Number(r.status_code || 301),
    createdAt: toIsoString(r.created_at),
  }));

  const companyDetails: CompanyDetailsRecord | null = companyDetailRow
    ? {
        name: String(companyDetailRow.name),
        legalName: String(companyDetailRow.legal_name),
        description: String(companyDetailRow.description),
        phone: String(companyDetailRow.phone),
        phoneRaw: String(companyDetailRow.phone_raw),
        whatsappRaw: String(companyDetailRow.whatsapp_raw),
        email: String(companyDetailRow.email),
        emailSecondary: String(companyDetailRow.email_secondary),
        address: String(companyDetailRow.address),
        city: String(companyDetailRow.city),
        state: String(companyDetailRow.state),
        pincode: String(companyDetailRow.pincode),
        developedBy: String(companyDetailRow.developed_by || ""),
        erpUrl: String(companyDetailRow.erp_url || "https://erp.rejoysolarpower.com/"),
        rating: Number(companyDetailRow.rating || 4.9),
        reviewsCount: Number(companyDetailRow.reviews_count || 1450),
      }
    : null;

  const stats: AboutStatItem[] = statsRows.map((r) => ({
    value: String(r.value_text),
    label: String(r.label),
    sublabel: String(r.sublabel || ""),
  }));

  const heroSlides: HeroSlideCmsRecord[] = heroSlideRows.map((r) => ({
    id: String(r.slide_key),
    title: String(r.title),
    subtitle: String(r.subtitle),
    description: String(r.description),
    videoUrl: String(r.video_url || ""),
    imageUrl: String(r.image_url || ""),
    assetKey: String(r.asset_key || ""),
    ctaText: String(r.cta_text),
    ctaPage: String(r.cta_page),
    targetPage: String(r.target_page),
  }));

  const services: ServiceCmsRecord[] = serviceRows.map((r) => ({
    id: String(r.service_key),
    title: String(r.title),
    shortDesc: String(r.short_desc),
    detailedDesc: String(r.detailed_desc),
    imageUrl: String(r.image_url || ""),
    assetKey: String(r.asset_key || ""),
    page: String(r.target_page),
    badge: String(r.badge || ""),
    features: safeParseJson<string[]>(r.features_json, []),
    techSpecs: safeParseJson<Array<{ label: string; value: string }>>(r.tech_specs_json, []),
  }));

  const teamMembers: AboutTeamMember[] = teamRows.map((r) => ({
    id: String(r.member_key),
    name: String(r.name),
    role: String(r.role),
    experience: String(r.experience),
    photoUrl: String(r.photo_url || ""),
    defaultAssetKey: String(r.asset_key || ""),
  }));

  const milestones: AboutMilestone[] = milestoneRows.map((r) => ({
    year: String(r.year_label),
    title: String(r.title),
    description: String(r.description),
  }));

  const projects: ProjectCmsRecord[] = projectRows.map((r) => ({
    id: String(r.project_key),
    title: String(r.title),
    category: String(r.category),
    capacityKw: Number(r.capacity_kw || 0),
    location: String(r.location),
    description: String(r.description),
    imageUrl: String(r.image_url || ""),
    assetKey: String(r.asset_key || ""),
    completionYear: String(r.completion_year || ""),
    co2SavedAnnualTons: Number(r.co2_saved_annual_tons || 0),
    annualSavings: String(r.annual_savings || ""),
    paybackPeriod: String(r.payback_period || ""),
    clientName: String(r.client_name || ""),
    highlights: safeParseJson<string[]>(r.highlights_json, []),
  }));

  const faqs: FaqCmsRecord[] = faqRows.map((r) => ({
    id: String(r.faq_key),
    category: String(r.category),
    question: String(r.question),
    answer: String(r.answer),
  }));

  const subsidies: SubsidyCmsRecord[] = subsidyRows.map((r) => ({
    stateKey: String(r.state_key),
    state: String(r.state_label),
    capacityLimitKw: Number(r.capacity_limit_kw || 0),
    subsidyRatePerKw: Number(r.subsidy_rate_per_kw || 0),
    maxSubsidyAmount: Number(r.max_subsidy_amount || 0),
    eligibility: safeParseJson<string[]>(r.eligibility_json, []),
    documentsRequired: safeParseJson<string[]>(r.documents_required_json, []),
    processSteps: safeParseJson<string[]>(r.process_steps_json, []),
    officialPortalUrl: String(r.official_portal_url || "https://pmsuryaghar.gov.in"),
  }));

  const locations: DistrictLocationCmsRecord[] = locationRows.map((r) => ({
    cityKey: String(r.city_key),
    name: String(r.name),
    district: String(r.district),
    solarRadiation: String(r.solar_radiation),
    avgSunHours: String(r.avg_sun_hours),
    installationsCount: String(r.installations_count),
    mwCapacity: String(r.mw_capacity),
    discomOffice: String(r.discom_office),
    credaOffice: String(r.creda_office),
    popularAreas: safeParseJson<string[]>(r.popular_areas_json, []),
    description: String(r.description),
    subsidyHighlights: String(r.subsidy_highlights),
  }));

  cachedBootstrap = {
    version: cmsVersion,
    settings,
    footer,
    about,
    headerMenu,
    pages,
    blogs,
    blogCategories,
    news,
    seoList,
    redirects,
    companyDetails,
    stats,
    heroSlides,
    services,
    teamMembers,
    milestones,
    projects,
    faqs,
    subsidies,
    locations,
  };

  return cachedBootstrap;
}

export async function recordRevision(
  entityType: string,
  entityId: number,
  snapshot: unknown,
  changeSummary: string,
  authorId: number | null,
  authorName: string
): Promise<void> {
  const row = await queryOne<{ max_v: number }>(
    "SELECT COALESCE(MAX(version_number), 0) as max_v FROM content_revisions WHERE entity_type = ? AND entity_id = ?",
    [entityType, entityId]
  );
  const nextVersion = Number(row?.max_v || 0) + 1;
  await execute(
    `INSERT INTO content_revisions (entity_type, entity_id, version_number, snapshot_json, change_summary, author_id, author_name)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [entityType, entityId, nextVersion, JSON.stringify(snapshot), changeSummary, authorId, authorName]
  );
}

export async function upsertSeoMetadata(
  entityType: "page" | "blog" | "news" | "global",
  entityId: number,
  data: Partial<SeoMetadataRecord>
): Promise<SeoMetadataRecord> {
  const existing = await queryOne<any>(
    "SELECT * FROM seo_metadata WHERE entity_type = ? AND entity_id = ?",
    [entityType, entityId]
  );

  const slug = data.slug ?? existing?.slug ?? "";
  const seoTitle = data.seoTitle ?? existing?.seo_title ?? "";
  const metaDescription = data.metaDescription ?? existing?.meta_description ?? "";
  const focusKeywords = data.focusKeywords ?? existing?.focus_keywords ?? "";
  const canonicalUrl = data.canonicalUrl ?? existing?.canonical_url ?? "";
  const ogTitle = data.ogTitle ?? existing?.og_title ?? seoTitle;
  const ogDescription = data.ogDescription ?? existing?.og_description ?? metaDescription;
  const ogImage = data.ogImage ?? existing?.og_image ?? "https://erp.rejoysolarpower.com/logo-dark.png";
  const robots = data.robots ?? existing?.robots ?? "index, follow";
  const schemaType = data.schemaType ?? existing?.schema_type ?? "WebPage";
  const schemaJson = data.schemaJson ?? existing?.schema_json ?? "{}";

  await execute(
    `INSERT INTO seo_metadata (entity_type, entity_id, slug, seo_title, meta_description, focus_keywords, canonical_url, og_title, og_description, og_image, robots, schema_type, schema_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE
       slug = VALUES(slug),
       seo_title = VALUES(seo_title),
       meta_description = VALUES(meta_description),
       focus_keywords = VALUES(focus_keywords),
       canonical_url = VALUES(canonical_url),
       og_title = VALUES(og_title),
       og_description = VALUES(og_description),
       og_image = VALUES(og_image),
       robots = VALUES(robots),
       schema_type = VALUES(schema_type),
       schema_json = VALUES(schema_json),
       updated_at = NOW()`,
    [
      entityType,
      entityId,
      slug,
      seoTitle,
      metaDescription,
      focusKeywords,
      canonicalUrl,
      ogTitle,
      ogDescription,
      ogImage,
      robots,
      schemaType,
      schemaJson,
    ]
  );

  invalidateCmsCache();
  const row = await queryOne<any>(
    "SELECT * FROM seo_metadata WHERE entity_type = ? AND entity_id = ?",
    [entityType, entityId]
  );
  return mapSeoRow(row);
}

const RESERVED_REDIRECT_PREFIXES = ["/admin", "/api", "/uploads", "/sitemap.xml", "/robots.txt", "/llms.txt", "/llms-full.txt"];

export function isReservedRedirectSource(slug: string): boolean {
  const norm = normalizeSlug(slug);
  return RESERVED_REDIRECT_PREFIXES.some((prefix) => norm === prefix || norm.startsWith(`${prefix}/`));
}

export async function createRedirectIfSlugChanged(
  oldSlug: string,
  newSlug: string
): Promise<{ ok: boolean; error?: string }> {
  const normOld = normalizeSlug(oldSlug);
  const normNew = normalizeSlug(newSlug);
  if (!normOld || !normNew || normOld === normNew || normOld === "/") {
    return { ok: false, error: "Old and new slugs must be distinct non-root paths." };
  }
  if (isReservedRedirectSource(normOld)) {
    return { ok: false, error: `Cannot create redirect from reserved system path "${normOld}".` };
  }

  const visited = new Set<string>([normOld]);
  let cursor = normNew;
  for (let hop = 0; hop < 15; hop++) {
    if (visited.has(cursor)) {
      return { ok: false, error: `Redirect loop detected: "${normOld}" -> "${normNew}" creates a cycle.` };
    }
    visited.add(cursor);
    const next = await queryOne<{ new_slug: string }>(
      "SELECT new_slug FROM slug_redirects WHERE old_slug = ?",
      [cursor]
    );
    if (!next) break;
    cursor = next.new_slug;
  }

  await execute("UPDATE slug_redirects SET new_slug = ? WHERE new_slug = ?", [cursor, normOld]);
  await execute(
    `INSERT INTO slug_redirects (old_slug, new_slug, status_code)
     VALUES (?, ?, 301)
     ON DUPLICATE KEY UPDATE new_slug = VALUES(new_slug), status_code = 301`,
    [normOld, cursor]
  );
  invalidateCmsCache();
  return { ok: true };
}

export async function resolveRedirectForPath(
  pathname: string
): Promise<{ newSlug: string; statusCode: number } | null> {
  if (!isDbReady()) return null;
  const norm = normalizeSlug(pathname);
  if (!norm || norm === "/" || isReservedRedirectSource(norm)) return null;

  const seen = new Set<string>([norm]);
  let cursor = norm;
  let statusCode = 301;
  let found = false;

  for (let hop = 0; hop < 10; hop++) {
    const row = await queryOne<{ new_slug: string; status_code: number }>(
      "SELECT new_slug, status_code FROM slug_redirects WHERE old_slug = ?",
      [cursor]
    );
    if (!row || !row.new_slug || seen.has(row.new_slug)) break;
    found = true;
    statusCode = row.status_code || 301;
    seen.add(row.new_slug);
    cursor = row.new_slug;
  }

  if (!found || cursor === norm) return null;
  return { newSlug: cursor, statusCode };
}

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escapeHtmlAttr(str: string): string {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function generateSitemapXml(baseUrl: string): Promise<string> {
  const [bootstrap, sitemapCfg] = await Promise.all([
    getPublicBootstrap(),
    queryOne<any>("SELECT * FROM sitemap_settings WHERE setting_key = 'default' LIMIT 1"),
  ]);

  const cleanBase = (sitemapCfg?.base_url || baseUrl).replace(/\/$/, "");
  const includePages = sitemapCfg ? Boolean(sitemapCfg.include_pages) : true;
  const includeBlogs = sitemapCfg ? Boolean(sitemapCfg.include_blogs) : true;
  const includeNews = sitemapCfg ? Boolean(sitemapCfg.include_news) : true;
  const defaultChangefreq = String(sitemapCfg?.default_changefreq || "weekly");
  const defaultPriority = sitemapCfg?.default_priority != null ? String(Number(sitemapCfg.default_priority).toFixed(1)) : "0.8";
  const excludedSet = new Set<string>(
    safeParseJson<string[]>(sitemapCfg?.excluded_paths_json, []).map((p) => normalizeSlug(p))
  );

  const urls: Array<{ loc: string; lastmod: string; changefreq: string; priority: string }> = [];

  if (includePages) {
    for (const page of bootstrap.pages) {
      if (page.seo?.robots?.toLowerCase().includes("noindex")) continue;
      if (excludedSet.has(normalizeSlug(page.slug))) continue;
      const loc = page.slug === "/" ? `${cleanBase}/` : `${cleanBase}${page.slug}`;
      urls.push({
        loc,
        lastmod: (page.updatedAt || new Date().toISOString()).slice(0, 10),
        changefreq: page.slug === "/" ? "daily" : defaultChangefreq,
        priority: page.slug === "/" ? "1.0" : defaultPriority,
      });
    }
  }

  if (includeBlogs) {
    for (const blog of bootstrap.blogs) {
      if (blog.seo?.robots?.toLowerCase().includes("noindex")) continue;
      const pathSlug = `/blog/${blog.slug}`;
      if (excludedSet.has(normalizeSlug(pathSlug))) continue;
      urls.push({
        loc: `${cleanBase}${pathSlug}`,
        lastmod: (blog.updatedAt || blog.publishedAt || new Date().toISOString()).slice(0, 10),
        changefreq: defaultChangefreq,
        priority: "0.75",
      });
    }
  }

  if (includeNews) {
    for (const item of bootstrap.news) {
      if (item.seo?.robots?.toLowerCase().includes("noindex")) continue;
      const pathSlug = `/news/${item.slug}`;
      if (excludedSet.has(normalizeSlug(pathSlug))) continue;
      urls.push({
        loc: `${cleanBase}${pathSlug}`,
        lastmod: (item.updatedAt || item.publishedAt || new Date().toISOString()).slice(0, 10),
        changefreq: defaultChangefreq,
        priority: "0.75",
      });
    }
  }

  const xmlItems = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${escapeXml(u.lastmod)}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xmlItems}\n</urlset>`;
}

export async function injectSeoIntoHtml(html: string, pathname: string): Promise<string> {
  if (!isDbReady()) {
    return html;
  }
  const bootstrap = await getPublicBootstrap();
  const norm = normalizeSlug(pathname);
  let matchedSeo: SeoMetadataRecord | undefined;
  let fallbackTitle = "Rejoy Solar Power | CREDA Approved Solar EPC Company in Chhattisgarh";
  let fallbackDesc =
    "Rejoy Solar Power Private Ltd - Chhattisgarh's leading CREDA approved solar rooftop company.";
  let ogType = "website";
  let extraSchema: Record<string, unknown> | null = null;

  if (norm.startsWith("/blog/") && norm.length > 6) {
    const slug = norm.slice(6);
    const blog = bootstrap.blogs.find((b) => b.slug === slug);
    if (blog) {
      matchedSeo = blog.seo;
      fallbackTitle = `${blog.title} | Rejoy Solar Power`;
      fallbackDesc = blog.excerpt;
      ogType = "article";
      extraSchema = {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: blog.title,
        description: blog.excerpt,
        author: { "@type": "Person", name: blog.authorName || "Rejoy Editorial Team" },
        datePublished: blog.publishedAt || blog.createdAt,
        dateModified: blog.updatedAt,
        mainEntityOfPage: `https://rejoysolarpower.in/blog/${blog.slug}`,
      };
    }
  } else if (norm.startsWith("/news/") && norm.length > 6) {
    const slug = norm.slice(6);
    const news = bootstrap.news.find((n) => n.slug === slug);
    if (news) {
      matchedSeo = news.seo;
      fallbackTitle = `${news.title} | Rejoy Solar Power News`;
      fallbackDesc = news.shortDescription;
      ogType = "article";
      extraSchema = {
        "@context": "https://schema.org",
        "@type": "NewsArticle",
        headline: news.title,
        description: news.shortDescription,
        author: { "@type": "Organization", name: news.authorName || "Rejoy Solar Press Desk" },
        datePublished: news.publishedAt || news.createdAt,
        dateModified: news.updatedAt,
        mainEntityOfPage: `https://rejoysolarpower.in/news/${news.slug}`,
      };
    }
  } else {
    const page = bootstrap.pages.find((p) => p.slug === norm);
    if (page) {
      matchedSeo = page.seo;
      fallbackTitle = page.title;
      fallbackDesc = page.subtitle || fallbackDesc;
    }
  }

  const title = matchedSeo?.seoTitle || fallbackTitle;
  const description = matchedSeo?.metaDescription || fallbackDesc;
  const keywords = matchedSeo?.focusKeywords || "";
  const canonical = matchedSeo?.canonicalUrl || `https://rejoysolarpower.in${norm === "/" ? "/" : norm}`;
  const robots = matchedSeo?.robots || "index, follow";
  const ogTitle = matchedSeo?.ogTitle || title;
  const ogDesc = matchedSeo?.ogDescription || description;
  const ogImage = matchedSeo?.ogImage || bootstrap.settings.logoUrl || "https://erp.rejoysolarpower.com/logo-dark.png";

  const companyName = bootstrap.settings.name || "Rejoy Solar Power";
  const logoUrl = bootstrap.settings.logoUrl || "https://erp.rejoysolarpower.com/logo-dark.png";
  const schemaGraph: Record<string, unknown>[] = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: companyName,
      url: "https://rejoysolarpower.in",
      logo: logoUrl,
      telephone: bootstrap.settings.phone || "+91 97705 77527",
      email: bootstrap.settings.email || "rejoysolarpower@gmail.com",
    },
    {
      "@context": "https://schema.org",
      "@type": "SolarEnergyContractor",
      name: companyName,
      image: logoUrl,
      telephone: bootstrap.settings.phone || "+91 97705 77527",
      address: {
        "@type": "PostalAddress",
        streetAddress: bootstrap.settings.address || "Pragati Nagar, Risali, Bhilai",
        addressLocality: bootstrap.settings.city || "Bhilai",
        addressRegion: bootstrap.settings.state || "Chhattisgarh",
        postalCode: bootstrap.settings.pincode || "490006",
        addressCountry: "IN",
      },
      areaServed: ["Bhilai", "Durg", "Raipur", "Bilaspur", "Korba", "Rajnandgaon", "Chhattisgarh"],
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: companyName,
      url: "https://rejoysolarpower.in",
    },
  ];

  if (extraSchema) {
    schemaGraph.push(extraSchema);
  }
  if (matchedSeo?.schemaJson && matchedSeo.schemaJson.trim() && matchedSeo.schemaJson.trim() !== "{}") {
    try {
      const custom = JSON.parse(matchedSeo.schemaJson);
      if (custom && typeof custom === "object" && Object.keys(custom).length > 0) {
        schemaGraph.push(custom);
      }
    } catch {
      // ignore invalid custom JSON-LD
    }
  }

  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(title)}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${escapeHtmlAttr(description)}" />`
  );
  if (keywords) {
    out = out.replace(
      /<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="keywords" content="${escapeHtmlAttr(keywords)}" />`
    );
  }
  out = out.replace(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="robots" content="${escapeHtmlAttr(robots)}" />`
  );
  out = out.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${escapeHtmlAttr(canonical)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:type" content="${escapeHtmlAttr(ogType)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${escapeHtmlAttr(canonical)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${escapeHtmlAttr(ogTitle)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${escapeHtmlAttr(ogDesc)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${escapeHtmlAttr(ogImage)}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${escapeHtmlAttr(ogTitle)}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${escapeHtmlAttr(ogDesc)}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${escapeHtmlAttr(ogImage)}" />`
  );

  const safeJsonLd = JSON.stringify(schemaGraph).replace(/</g, "\\u003c");
  const ldScript = `  <script type="application/ld+json">${safeJsonLd}</script>\n  </head>`;
  out = out.replace(/<\/head>/i, ldScript);

  return out;
}

export { mapBlogRow, mapNewsRow };
