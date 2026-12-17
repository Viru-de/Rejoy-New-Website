import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Menu as MenuIcon,
  PanelBottom,
  FileText,
  BookOpen,
  Newspaper,
  Users,
  Image as ImageIcon,
  Globe,
  Settings,
  LogOut,
  ExternalLink,
  X,
  PanelLeft,
  AlertTriangle,
  Mail,
} from 'lucide-react';
import type { AdminUser } from '../types/cms';
import { RejoyLogo } from '../components/RejoyLogo';
import { ERP_APP_NAME } from '../config/appConfig';
import { adminFetch, setCsrfToken } from './api';
import { DashboardView, type AdminSectionKey } from './views/DashboardView';
import { MenusManagerView } from './views/MenusManagerView';
import { FooterManagerView } from './views/FooterManagerView';
import { PagesManagerView } from './views/PagesManagerView';
import { BlogsManagerView } from './views/BlogsManagerView';
import { NewsManagerView } from './views/NewsManagerView';
import { AboutManagerView } from './views/AboutManagerView';
import { MediaLibraryView } from './views/MediaLibraryView';
import { SeoManagerView } from './views/SeoManagerView';
import { SettingsUsersView } from './views/SettingsUsersView';
import { EmailSettingsView } from './views/EmailSettingsView';

interface AdminLayoutProps {
  user: AdminUser;
  onLoggedOut: () => void;
  onNavigateHome: () => void;
}

const NAV_ITEMS: Array<{ key: AdminSectionKey; label: string; icon: React.FC<{ className?: string }> }> = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'menus', label: 'Header & Menus', icon: MenuIcon },
  { key: 'footer', label: 'Footer Manager', icon: PanelBottom },
  { key: 'pages', label: 'Website Pages', icon: FileText },
  { key: 'blogs', label: 'Blog & Articles', icon: BookOpen },
  { key: 'news', label: 'News & Updates', icon: Newspaper },
  { key: 'about', label: 'About Us & Team', icon: Users },
  { key: 'media', label: 'Media Library', icon: ImageIcon },
  { key: 'seo', label: 'SEO & Redirects', icon: Globe },
  { key: 'settings', label: 'Settings & Users', icon: Settings },
];

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  user,
  onLoggedOut,
  onNavigateHome,
}) => {
  const [section, setSection] = useState<AdminSectionKey>('dashboard');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await adminFetch('/api/admin/auth/logout', { method: 'POST' });
    } catch {
      // ignore error during logout cleanup
    }
    setCsrfToken(null);
    onLoggedOut();
  };

  const isSuperAdmin = user.role === 'super_admin';
  const activeNav =
    section === 'email-settings'
      ? { key: 'email-settings' as AdminSectionKey, label: 'Settings → Email Configuration (SMTP)' }
      : NAV_ITEMS.find((n) => n.key === section) || NAV_ITEMS[0];

  useEffect(() => {
    document.title = `${activeNav.label} | ${ERP_APP_NAME}`;
  }, [activeNav.label]);

  const renderContent = () => {
    switch (section) {
      case 'dashboard':
        return <DashboardView onSelectSection={setSection} />;
      case 'menus':
        return <MenusManagerView />;
      case 'footer':
        return <FooterManagerView />;
      case 'pages':
        return <PagesManagerView />;
      case 'blogs':
        return <BlogsManagerView />;
      case 'news':
        return <NewsManagerView />;
      case 'about':
        return <AboutManagerView />;
      case 'media':
        return <MediaLibraryView />;
      case 'seo':
        return <SeoManagerView />;
      case 'settings':
        return <SettingsUsersView currentUser={user} />;
      case 'email-settings':
        return <EmailSettingsView currentUser={user} />;
      default:
        return <DashboardView onSelectSection={setSection} />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-[#070D1E] text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex w-[260px] shrink-0 flex-col bg-[#082C43] text-white border-r border-slate-800 sticky top-0 h-screen">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="bg-white px-2.5 py-1.5 rounded-lg">
            <RejoyLogo variant="dark" className="h-7 w-auto" />
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#FDB813] whitespace-nowrap">
            {ERP_APP_NAME}
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.key;
            return (
              <React.Fragment key={item.key}>
                <button
                  onClick={() => setSection(item.key)}
                  className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-3 transition ${
                    active
                      ? 'bg-white/15 text-[#FDB813] font-bold'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
                {item.key === 'settings' && isSuperAdmin && (
                  <button
                    onClick={() => setSection('email-settings')}
                    className={`w-full pl-8 pr-3 py-2 rounded-lg text-[11px] font-semibold flex items-center gap-2.5 transition ${
                      section === 'email-settings'
                        ? 'bg-white/15 text-[#FDB813] font-bold'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Email Configuration (SMTP)</span>
                  </button>
                )}
              </React.Fragment>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3 text-xs">
          <div className="px-2">
            <div className="font-bold text-white truncate">{user.name}</div>
            <div className="text-[11px] text-slate-300 truncate">{user.roleLabel}</div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full py-2 rounded-lg bg-white/10 hover:bg-red-500/80 text-white font-bold flex items-center justify-center gap-2 transition"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-slate-950/70" onClick={() => setMobileSidebarOpen(false)} />
          <aside className="relative z-10 w-64 bg-[#082C43] text-white h-full flex flex-col">
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <span className="font-bold text-sm">{ERP_APP_NAME}</span>
              <button onClick={() => setMobileSidebarOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <React.Fragment key={item.key}>
                    <button
                      onClick={() => {
                        setSection(item.key);
                        setMobileSidebarOpen(false);
                      }}
                      className={`w-full px-3 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-3 ${
                        section === item.key ? 'bg-white/15 text-[#FDB813]' : 'text-slate-200'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                    {item.key === 'settings' && isSuperAdmin && (
                      <button
                        onClick={() => {
                          setSection('email-settings');
                          setMobileSidebarOpen(false);
                        }}
                        className={`w-full pl-8 pr-3 py-2 rounded-lg text-[11px] font-semibold flex items-center gap-2.5 ${
                          section === 'email-settings' ? 'bg-white/15 text-[#FDB813]' : 'text-slate-300'
                        }`}
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Email Configuration (SMTP)</span>
                      </button>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10">
              <button
                onClick={handleLogout}
                className="w-full py-2 rounded-lg bg-white/10 text-xs font-bold flex items-center justify-center gap-2"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white dark:bg-[#0B132B] border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
              aria-label={`Open ${ERP_APP_NAME} Menu`}
            >
              <PanelLeft className="w-5 h-5" />
            </button>
            <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white font-poppins">
              {ERP_APP_NAME} / <span className="text-[#0B4F6C] dark:text-[#FDB813]">{activeNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onNavigateHome}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              <span>View Live Website</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {user.mustChangePassword && section !== 'settings' && (
            <div className="mb-4 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  <strong>Security Notice:</strong> Please update your initial admin password in Settings &amp; Users.
                </span>
              </div>
              <button
                onClick={() => setSection('settings')}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold transition"
              >
                Change Password
              </button>
            </div>
          )}
          {renderContent()}
        </main>
      </div>
    </div>
  );
};
