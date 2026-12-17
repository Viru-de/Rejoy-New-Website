export type AdminRoleName = 'super_admin' | 'editor';

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: AdminRoleName;
  roleLabel: string;
  isActive: boolean;
  mustChangePassword?: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface MenuItemRecord {
  id: number;
  menuId: number;
  parentId: number | null;
  label: string;
  url: string;
  pageKey: string | null;
  target: '_self' | '_blank';
  itemType: 'link' | 'dropdown' | 'cta';
  styleVariant: string;
  sortOrder: number;
  isEnabled: boolean;
  children?: MenuItemRecord[];
}

export interface PageBlock {
  id?: number;
  clientKey?: string;
  sectionType:
    | 'hero'
    | 'rich_text'
    | 'image_banner'
    | 'gallery'
    | 'video'
    | 'features_grid'
    | 'stats_bar'
    | 'faq'
    | 'cta_banner';
  title: string;
  content: {
    subtitle?: string;
    bodyHtml?: string;
    imageUrl?: string;
    imageAlt?: string;
    videoUrl?: string;
    buttonText?: string;
    buttonUrl?: string;
    secondaryButtonText?: string;
    secondaryButtonUrl?: string;
    items?: Array<{
      title: string;
      description: string;
      imageUrl?: string;
      value?: string;
      badge?: string;
      url?: string;
    }>;
  };
  sortOrder: number;
  isVisible: boolean;
}

export interface CmsPageRecord {
  id: number;
  slug: string;
  pageKey: string | null;
  title: string;
  subtitle: string;
  heroKicker: string;
  status: 'draft' | 'published';
  isSystem: boolean;
  template: string;
  authorId: number | null;
  authorName?: string;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  sections: PageBlock[];
  seo?: SeoMetadataRecord;
}

export interface BlogCategoryRecord {
  id: number;
  name: string;
  slug: string;
  description: string;
}

export interface BlogArticleRecord {
  id: number;
  title: string;
  slug: string;
  categoryId: number | null;
  categoryName?: string;
  excerpt: string;
  contentHtml: string;
  featuredImage: string;
  gallery: string[];
  authorName: string;
  authorId: number | null;
  readTime: string;
  tags: string[];
  status: 'draft' | 'scheduled' | 'published';
  isFeatured: boolean;
  publishedAt: string | null;
  scheduledAt: string | null;
  createdAt: string;
  updatedAt: string;
  seo?: SeoMetadataRecord;
}

export interface NewsArticleRecord {
  id: number;
  title: string;
  slug: string;
  category: string;
  shortDescription: string;
  contentHtml: string;
  featuredImage: string;
  authorName: string;
  authorId: number | null;
  status: 'draft' | 'published';
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  seo?: SeoMetadataRecord;
}

export interface AboutMilestone {
  year: string;
  title: string;
  description: string;
}

export interface AboutTeamMember {
  id: string;
  name: string;
  role: string;
  experience: string;
  photoUrl: string;
  defaultAssetKey?: string;
}

export interface AboutStatItem {
  value: string;
  label: string;
  sublabel: string;
}

export interface AboutCertification {
  title: string;
  issuer: string;
  description: string;
}

export interface AboutAward {
  year: string;
  title: string;
  description: string;
}

export interface AboutContentConfig {
  heroKicker: string;
  heroTitle: string;
  heroSubtitle: string;
  companyIntroTitle: string;
  companyIntroBody: string;
  storyTitle: string;
  storyBody: string;
  missionTitle: string;
  missionBody: string;
  visionTitle: string;
  visionBody: string;
  milestones: AboutMilestone[];
  teamMembers: AboutTeamMember[];
  stats: AboutStatItem[];
  certifications: AboutCertification[];
  awards: AboutAward[];
  mediaGallery: Array<{ title: string; type: 'image' | 'video'; url: string }>;
}

export interface MediaFolderRecord {
  id: number;
  name: string;
  parentId: number | null;
  createdAt: string;
}

export interface MediaFileRecord {
  id: number;
  folderId: number | null;
  folderName?: string;
  filename: string;
  originalName: string;
  mimeType: string;
  mediaType: 'image' | 'video';
  url: string;
  webpUrl: string | null;
  fileSize: number;
  width: number | null;
  height: number | null;
  altText: string;
  title: string;
  description: string;
  uploadedBy: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface SeoMetadataRecord {
  id?: number;
  entityType: 'page' | 'blog' | 'news' | 'global';
  entityId: number;
  slug: string;
  seoTitle: string;
  metaDescription: string;
  focusKeywords: string;
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  robots: string;
  schemaType: string;
  schemaJson: string;
  updatedAt?: string;
}

export interface CompanySettingsConfig {
  name: string;
  legalName: string;
  tagline: string;
  logoUrl: string;
  faviconUrl: string;
  phone: string;
  phoneSecondary: string;
  whatsapp: string;
  email: string;
  emailSecondary: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  businessHours: string;
  contactRecipientEmail: string;
  globalCtaText: string;
  globalCtaUrl: string;
  socialLinks: {
    facebook: string;
    instagram: string;
    linkedin: string;
    youtube: string;
    twitter: string;
  };
}

export interface FooterLinkItem {
  id: string;
  label: string;
  url: string;
  pageKey?: string;
  target?: '_self' | '_blank';
  highlight?: boolean;
}

export interface FooterSectionColumn {
  id: string;
  title: string;
  accentColor: string;
  links: FooterLinkItem[];
}

export interface FooterConfig {
  companyIntro: string;
  footerLogoUrl: string;
  badgeText: string;
  isoText: string;
  copyrightText: string;
  privacyLabel: string;
  privacyUrl: string;
  termsLabel: string;
  termsUrl: string;
  ctaTitle: string;
  ctaButtonText: string;
  ctaButtonUrl: string;
  newsletterEnabled: boolean;
  newsletterTitle: string;
  newsletterDescription: string;
  sections: FooterSectionColumn[];
}

export interface ContentRevisionRecord {
  id: number;
  entityType: string;
  entityId: number;
  versionNumber: number;
  snapshot: Record<string, unknown>;
  changeSummary: string;
  authorId: number | null;
  authorName: string;
  createdAt: string;
}

export interface ActivityLogRecord {
  id: number;
  userId: number | null;
  userName: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  ipAddress: string;
  createdAt: string;
}

export interface SlugRedirectRecord {
  id: number;
  oldSlug: string;
  newSlug: string;
  statusCode: number;
  createdAt: string;
}

export interface CompanyDetailsRecord {
  name: string;
  legalName: string;
  description: string;
  phone: string;
  phoneRaw: string;
  whatsappRaw: string;
  email: string;
  emailSecondary: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  developedBy: string;
  erpUrl: string;
  rating: number;
  reviewsCount: number;
}

export interface HeroSlideCmsRecord {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  videoUrl: string;
  imageUrl: string;
  assetKey: string;
  ctaText: string;
  ctaPage: string;
  targetPage: string;
}

export interface ServiceCmsRecord {
  id: string;
  title: string;
  shortDesc: string;
  detailedDesc: string;
  imageUrl: string;
  assetKey: string;
  page: string;
  badge: string;
  features: string[];
  techSpecs: Array<{ label: string; value: string }>;
}

export interface ProjectCmsRecord {
  id: string;
  title: string;
  category: string;
  capacityKw: number;
  location: string;
  description: string;
  imageUrl: string;
  assetKey: string;
  completionYear: string;
  co2SavedAnnualTons: number;
  annualSavings: string;
  paybackPeriod: string;
  clientName: string;
  highlights: string[];
}

export interface FaqCmsRecord {
  id: string;
  category: string;
  question: string;
  answer: string;
}

export interface SubsidyCmsRecord {
  stateKey: string;
  state: string;
  capacityLimitKw: number;
  subsidyRatePerKw: number;
  maxSubsidyAmount: number;
  eligibility: string[];
  documentsRequired: string[];
  processSteps: string[];
  officialPortalUrl: string;
}

export interface DistrictLocationCmsRecord {
  cityKey: string;
  name: string;
  district: string;
  solarRadiation: string;
  avgSunHours: string;
  installationsCount: string;
  mwCapacity: string;
  discomOffice: string;
  credaOffice: string;
  popularAreas: string[];
  description: string;
  subsidyHighlights: string;
}

export interface PublicCmsBootstrap {
  version: number;
  settings: CompanySettingsConfig;
  footer: FooterConfig;
  about: AboutContentConfig;
  headerMenu: MenuItemRecord[];
  pages: CmsPageRecord[];
  blogs: BlogArticleRecord[];
  blogCategories: BlogCategoryRecord[];
  news: NewsArticleRecord[];
  seoList: SeoMetadataRecord[];
  redirects: SlugRedirectRecord[];
  companyDetails?: CompanyDetailsRecord | null;
  stats?: AboutStatItem[];
  heroSlides?: HeroSlideCmsRecord[];
  services?: ServiceCmsRecord[];
  projects?: ProjectCmsRecord[];
  faqs?: FaqCmsRecord[];
  subsidies?: SubsidyCmsRecord[];
  locations?: DistrictLocationCmsRecord[];
  teamMembers?: AboutTeamMember[];
  milestones?: AboutMilestone[];
}

export interface EmailSettingsAdminRecord {
  id: number | null;
  provider: string;
  appName: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpSecurity: 'STARTTLS' | 'SSL/TLS';
  smtpUsername: string;
  hasPassword: boolean;
  passwordMask: string;
  senderName: string;
  senderEmail: string;
  isEnabled: boolean;
  lastTestStatus: 'success' | 'failed' | null;
  lastTestError: string | null;
  lastTestedAt: string | null;
  lastSuccessfulTestAt: string | null;
  updatedAt: string | null;
}

export interface EmailSettingsRuntimeInfo {
  source: 'database' | 'env' | 'unconfigured';
  hasEncryptionKey: boolean;
  envFallbackConfigured: boolean;
  connectionStatus: 'connected' | 'error' | 'not_tested' | 'disabled';
  passwordDecryptable: boolean;
  passwordWarning: string | null;
}
