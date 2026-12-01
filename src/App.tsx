import React, { useState, useEffect, useCallback } from 'react';
import { PageType } from './types';
import { AdminUser } from './types/cms';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { LeadModal } from './components/LeadModal';
import { SEOGeoModal } from './components/SEOGeoModal';
import { SEOHeadAndSchema } from './components/SEOHeadAndSchema';
import { CmsBlocksRenderer } from './components/CmsBlocksRenderer';
import { useCMS } from './context/CMSContext';

// Public Pages
import { HomePage } from './pages/HomePage';
import { AboutPage } from './pages/AboutPage';
import { ResidentialPage } from './pages/ResidentialPage';
import { CommercialPage } from './pages/CommercialPage';
import { IndustrialPage } from './pages/IndustrialPage';
import { SolarEpcPage } from './pages/SolarEpcPage';
import { CalculatorPage } from './pages/CalculatorPage';
import { SubsidyPage } from './pages/SubsidyPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { GalleryPage } from './pages/GalleryPage';
import { BlogPage } from './pages/BlogPage';
import { BlogDetailPage } from './pages/BlogDetailPage';
import { NewsPage } from './pages/NewsPage';
import { NewsDetailPage } from './pages/NewsDetailPage';
import { FaqPage } from './pages/FaqPage';
import { ContactPage } from './pages/ContactPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { LocationsPage } from './pages/LocationsPage';
import { SitemapPage } from './pages/SitemapPage';
import { LLMsPage } from './pages/LLMsPage';
import { DynamicPage } from './pages/DynamicPage';

// Admin CMS Views
import { AdminLoginPage } from './admin/AdminLoginPage';
import { AdminSetupPage } from './admin/AdminSetupPage';
import { AdminLayout } from './admin/AdminLayout';
import { fetchAuthStatus } from './admin/api';

const PAGE_TO_PATH: Record<PageType, string> = {
  home: '/',
  about: '/about',
  residential: '/residential',
  commercial: '/commercial',
  industrial: '/industrial',
  'solar-epc': '/solar-epc',
  calculator: '/calculator',
  subsidy: '/subsidy',
  projects: '/projects',
  gallery: '/gallery',
  blog: '/blog',
  news: '/news',
  faq: '/faq',
  contact: '/contact',
  privacy: '/privacy',
  terms: '/terms',
  locations: '/locations',
  sitemap: '/sitemap',
  llms: '/llms',
};

const PATH_TO_PAGE: Record<string, PageType> = Object.fromEntries(
  Object.entries(PAGE_TO_PATH).map(([k, v]) => [v, k as PageType])
) as Record<string, PageType>;

function normalizePath(rawPath: string): string {
  const clean = (rawPath || '/').split('?')[0].split('#')[0];
  if (clean.length > 1 && clean.endsWith('/')) {
    return clean.slice(0, -1);
  }
  return clean || '/';
}

export default function App() {
  const { cms, refreshCms } = useCMS();
  const [currentPath, setCurrentPath] = useState<string>(() =>
    normalizePath(typeof window !== 'undefined' ? window.location.pathname : '/')
  );
  const [currentSearch, setCurrentSearch] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.search : ''
  );
  const [isDarkMode, setIsDarkMode] = useState<boolean>(true);
  const [isQuoteModalOpen, setIsQuoteModalOpen] = useState<boolean>(false);
  const [isGeoModalOpen, setIsGeoModalOpen] = useState<boolean>(false);

  // Admin auth state
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(false);

  // Sync dark class on html document
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  // Listen to browser back/forward navigation
  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(normalizePath(window.location.pathname));
      setCurrentSearch(window.location.search);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateUrl = useCallback((rawUrl: string, scrollTop = true) => {
    const [pathPart, searchPart] = (rawUrl || '/').split('?');
    const norm = normalizePath(pathPart);
    const search = searchPart ? `?${searchPart}` : '';
    const fullUrl = `${norm}${search}`;

    if (typeof window !== 'undefined' && window.location.pathname + window.location.search !== fullUrl) {
      window.history.pushState({}, '', fullUrl);
    }
    setCurrentPath(norm);
    setCurrentSearch(search);
    if (scrollTop) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleNavigate = useCallback(
    (page: PageType) => {
      const targetPath = PAGE_TO_PATH[page] || '/';
      navigateUrl(targetPath);
    },
    [navigateUrl]
  );

  const handleNavigatePath = useCallback(
    (path: string) => {
      navigateUrl(path);
    },
    [navigateUrl]
  );

  // Check admin session when accessing /admin/dashboard
  useEffect(() => {
    if (currentPath === '/admin/dashboard') {
      if (adminUser) {
        setAuthChecked(true);
        return;
      }
      setAuthChecked(false);
      fetchAuthStatus()
        .then((status) => {
          if (status.authenticated && status.user) {
            setAdminUser(status.user);
          } else {
            setAdminUser(null);
            navigateUrl('/admin/login', false);
          }
        })
        .catch(() => {
          setAdminUser(null);
          navigateUrl('/admin/login', false);
        })
        .finally(() => setAuthChecked(true));
    }
  }, [currentPath, adminUser, navigateUrl]);

  // Standalone Admin Routes (without public website Header/Footer)
  if (currentPath === '/admin/setup') {
    return (
      <AdminSetupPage
        onProvisioned={(user) => {
          setAdminUser(user);
          setAuthChecked(true);
          navigateUrl('/admin/dashboard');
        }}
        onNavigateLogin={() => navigateUrl('/admin/login')}
        onNavigateHome={() => {
          refreshCms();
          navigateUrl('/');
        }}
      />
    );
  }

  if (currentPath === '/admin' || currentPath === '/admin/login') {
    return (
      <AdminLoginPage
        onAuthenticated={(user) => {
          setAdminUser(user);
          setAuthChecked(true);
          navigateUrl('/admin/dashboard');
        }}
        onOpenSetup={() => navigateUrl('/admin/setup')}
        onNavigateHome={() => {
          refreshCms();
          navigateUrl('/');
        }}
      />
    );
  }

  if (currentPath === '/admin/dashboard') {
    if (!authChecked || !adminUser) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center text-sm font-medium">
          Verifying administrator session...
        </div>
      );
    }

    return (
      <AdminLayout
        user={adminUser}
        onLoggedOut={() => {
          setAdminUser(null);
          navigateUrl('/admin/login');
        }}
        onNavigateHome={() => {
          refreshCms();
          navigateUrl('/');
        }}
      />
    );
  }

  // Resolve public page type
  const searchParams = new URLSearchParams(currentSearch);
  const isPreview = searchParams.get('preview') === 'true';
  const currentPage: PageType = PATH_TO_PAGE[currentPath] || (
    currentPath.startsWith('/blog/') ? 'blog' :
    currentPath.startsWith('/news/') ? 'news' :
    'home'
  );

  const renderPage = () => {
    // Blog & News detail routes
    if (currentPath.startsWith('/blog/') && currentPath.length > '/blog/'.length) {
      const slug = decodeURIComponent(currentPath.slice('/blog/'.length));
      return (
        <BlogDetailPage
          slug={slug}
          isPreview={isPreview}
          onNavigatePath={handleNavigatePath}
          onOpenQuoteModal={() => setIsQuoteModalOpen(true)}
        />
      );
    }

    if (currentPath.startsWith('/news/') && currentPath.length > '/news/'.length) {
      const slug = decodeURIComponent(currentPath.slice('/news/'.length));
      return (
        <NewsDetailPage
          slug={slug}
          isPreview={isPreview}
          onNavigatePath={handleNavigatePath}
          onOpenQuoteModal={() => setIsQuoteModalOpen(true)}
        />
      );
    }

    const mappedSystemPage = PATH_TO_PAGE[currentPath];
    if (!mappedSystemPage) {
      return (
        <DynamicPage
          slug={currentPath}
          isPreview={isPreview}
          onNavigatePath={handleNavigatePath}
          onOpenQuoteModal={() => setIsQuoteModalOpen(true)}
        />
      );
    }

    // Check if an admin added custom CMS sections to this system page
    const matchedCmsPage = cms?.pages?.find(
      (p) => p.slug === currentPath || p.pageKey === mappedSystemPage
    );
    const extraBlocks = (matchedCmsPage?.sections || []).filter((s) => s.isVisible !== false);

    const renderSystemComponent = () => {
      switch (mappedSystemPage) {
        case 'home':
          return <HomePage onNavigate={handleNavigate} onOpenQuoteModal={() => setIsQuoteModalOpen(true)} />;
        case 'about':
          return <AboutPage onNavigate={handleNavigate} onOpenQuoteModal={() => setIsQuoteModalOpen(true)} />;
        case 'residential':
          return <ResidentialPage onNavigate={handleNavigate} onOpenQuoteModal={() => setIsQuoteModalOpen(true)} />;
        case 'commercial':
          return <CommercialPage onNavigate={handleNavigate} onOpenQuoteModal={() => setIsQuoteModalOpen(true)} />;
        case 'industrial':
          return <IndustrialPage onNavigate={handleNavigate} onOpenQuoteModal={() => setIsQuoteModalOpen(true)} />;
        case 'solar-epc':
          return <SolarEpcPage onNavigate={handleNavigate} onOpenQuoteModal={() => setIsQuoteModalOpen(true)} />;
        case 'calculator':
          return <CalculatorPage onNavigate={handleNavigate} onOpenQuoteModal={() => setIsQuoteModalOpen(true)} />;
        case 'subsidy':
          return <SubsidyPage onNavigate={handleNavigate} onOpenQuoteModal={() => setIsQuoteModalOpen(true)} />;
        case 'projects':
          return <ProjectsPage onNavigate={handleNavigate} onOpenQuoteModal={() => setIsQuoteModalOpen(true)} />;
        case 'gallery':
          return <GalleryPage onNavigate={handleNavigate} onOpenQuoteModal={() => setIsQuoteModalOpen(true)} />;
        case 'blog':
          return (
            <BlogPage
              onNavigate={handleNavigate}
              onNavigatePath={handleNavigatePath}
              onOpenQuoteModal={() => setIsQuoteModalOpen(true)}
            />
          );
        case 'news':
          return (
            <NewsPage
              onNavigate={handleNavigate}
              onNavigatePath={handleNavigatePath}
              onOpenQuoteModal={() => setIsQuoteModalOpen(true)}
            />
          );
        case 'faq':
          return <FaqPage onNavigate={handleNavigate} onOpenQuoteModal={() => setIsQuoteModalOpen(true)} />;
        case 'contact':
          return <ContactPage onNavigate={handleNavigate} onOpenQuoteModal={() => setIsQuoteModalOpen(true)} />;
        case 'privacy':
          return <PrivacyPage onNavigate={handleNavigate} onOpenQuoteModal={() => setIsQuoteModalOpen(true)} />;
        case 'terms':
          return (
            <DynamicPage
              slug="/terms"
              isPreview={isPreview}
              onNavigatePath={handleNavigatePath}
              onOpenQuoteModal={() => setIsQuoteModalOpen(true)}
            />
          );
        case 'locations':
          return <LocationsPage onNavigate={handleNavigate} onOpenQuoteModal={() => setIsQuoteModalOpen(true)} />;
        case 'sitemap':
          return (
            <SitemapPage
              onNavigate={handleNavigate}
              onNavigatePath={handleNavigatePath}
              onOpenQuoteModal={() => setIsQuoteModalOpen(true)}
            />
          );
        case 'llms':
          return <LLMsPage onNavigate={handleNavigate} onOpenQuoteModal={() => setIsQuoteModalOpen(true)} />;
        default:
          return <HomePage onNavigate={handleNavigate} onOpenQuoteModal={() => setIsQuoteModalOpen(true)} />;
      }
    };

    return (
      <>
        {renderSystemComponent()}
        {mappedSystemPage !== 'terms' && extraBlocks.length > 0 && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
            <CmsBlocksRenderer
              sections={extraBlocks}
              onNavigatePath={handleNavigatePath}
              onOpenQuoteModal={() => setIsQuoteModalOpen(true)}
            />
          </div>
        )}
      </>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B132B] text-slate-900 dark:text-slate-100 font-manrope selection:bg-[#FDB813] selection:text-slate-950 transition-colors duration-300">
      {/* Dynamic SEO Meta & Schema Injector */}
      <SEOHeadAndSchema currentPage={currentPage} currentPath={currentPath} />

      {/* Sticky Header with Mega Menu & Search */}
      <Header
        currentPage={currentPage}
        currentPath={currentPath}
        onNavigate={handleNavigate}
        onNavigatePath={handleNavigatePath}
        onOpenQuoteModal={() => setIsQuoteModalOpen(true)}
        darkMode={isDarkMode}
        onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
      />

      {/* Main Page View Area */}
      <main id="main-content" className="min-h-[80vh]">
        {renderPage()}
      </main>

      {/* Enterprise Dark Footer */}
      <Footer
        onNavigate={handleNavigate}
        onNavigatePath={handleNavigatePath}
        onOpenQuoteModal={() => setIsQuoteModalOpen(true)}
        onOpenGeoModal={() => setIsGeoModalOpen(true)}
      />

      {/* Lead Generation & Survey Modal */}
      <LeadModal
        isOpen={isQuoteModalOpen}
        onClose={() => setIsQuoteModalOpen(false)}
      />

      {/* GEO / SEO AI Indexing Modal */}
      <SEOGeoModal
        isOpen={isGeoModalOpen}
        onClose={() => setIsGeoModalOpen(false)}
      />
    </div>
  );
}
