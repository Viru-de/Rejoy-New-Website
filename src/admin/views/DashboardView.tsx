import React, { useEffect, useState } from 'react';
import {
  FileText,
  Newspaper,
  BookOpen,
  Image as ImageIcon,
  FileEdit,
  Plus,
  Clock,
  Activity,
  Users,
  CheckCircle2,
} from 'lucide-react';
import { adminFetch } from '../api';
import { ERP_APP_NAME } from '../../config/appConfig';
import type { ActivityLogRecord } from '../../types/cms';

export type AdminSectionKey =
  | 'dashboard'
  | 'menus'
  | 'footer'
  | 'pages'
  | 'blogs'
  | 'news'
  | 'about'
  | 'media'
  | 'seo'
  | 'settings'
  | 'email-settings';

interface DashboardViewProps {
  onSelectSection: (section: AdminSectionKey) => void;
}

interface DashboardPayload {
  stats: {
    publishedPages: number;
    draftPages: number;
    publishedBlogs: number;
    publishedNews: number;
    draftArticles: number;
    totalMedia: number;
    totalLeads: number;
    newLeads: number;
  };
  recentUpdates: Array<{
    kind: string;
    id: number;
    title: string;
    slug: string;
    status: string;
    updated_at: string;
  }>;
  recentActivities: ActivityLogRecord[];
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onSelectSection }) => {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminFetch<DashboardPayload>('/api/admin/dashboard')
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="p-8 text-xs text-slate-500">Loading dashboard analytics...</div>;
  }

  const stats = data?.stats || {
    publishedPages: 0,
    draftPages: 0,
    publishedBlogs: 0,
    publishedNews: 0,
    draftArticles: 0,
    totalMedia: 0,
    totalLeads: 0,
    newLeads: 0,
  };

  const kpis = [
    { label: 'Published Pages', value: stats.publishedPages, icon: FileText, color: 'text-[#0B4F6C] bg-sky-500/10' },
    { label: 'Published Blogs', value: stats.publishedBlogs, icon: BookOpen, color: 'text-emerald-600 bg-emerald-500/10' },
    { label: 'News Updates', value: stats.publishedNews, icon: Newspaper, color: 'text-amber-600 bg-amber-500/10' },
    { label: 'Draft Items', value: stats.draftArticles, icon: FileEdit, color: 'text-purple-600 bg-purple-500/10' },
    { label: 'Media Files', value: stats.totalMedia, icon: ImageIcon, color: 'text-cyan-600 bg-cyan-500/10' },
    { label: 'Customer Leads', value: stats.totalLeads, icon: Users, color: 'text-rose-600 bg-rose-500/10' },
  ];

  return (
    <div className="space-y-6">
      {/* Quick Create Bar */}
      <div className="p-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white font-poppins">
            {ERP_APP_NAME} Overview
          </h2>
          <p className="text-xs text-slate-500">
            All published changes take effect immediately on the live website without redeployment.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onSelectSection('pages')}
            className="px-3.5 py-2 rounded-lg bg-[#0B4F6C] hover:bg-[#083a50] text-white text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Plus className="w-3.5 h-3.5" /> New Page
          </button>
          <button
            onClick={() => onSelectSection('blogs')}
            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Plus className="w-3.5 h-3.5" /> New Blog Post
          </button>
          <button
            onClick={() => onSelectSection('news')}
            className="px-3.5 py-2 rounded-lg bg-[#FDB813] hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Plus className="w-3.5 h-3.5" /> Post News
          </button>
          <button
            onClick={() => onSelectSection('media')}
            className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            <Plus className="w-3.5 h-3.5" /> Upload Media
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div
              key={k.label}
              className="p-4 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-2"
            >
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${k.color}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                {k.value}
              </div>
              <div className="text-[11px] font-semibold text-slate-500">{k.label}</div>
            </div>
          );
        })}
      </div>

      {/* Content Status & Recent Updates + Activity Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#0B4F6C] dark:text-[#FDB813]" /> Recent Content Updates
            </h3>
            <span className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Live Sync Active
            </span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(data?.recentUpdates || []).map((item, idx) => (
              <div key={`${item.kind}-${item.id}-${idx}`} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-white truncate">{item.title}</div>
                  <div className="text-[11px] text-slate-400">
                    {item.kind.toUpperCase()} • {item.slug}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                      item.status === 'published'
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {item.status}
                  </span>
                  <button
                    onClick={() =>
                      onSelectSection(item.kind === 'blog' ? 'blogs' : item.kind === 'news' ? 'news' : 'pages')
                    }
                    className="text-[11px] font-bold text-[#0B4F6C] dark:text-[#FDB813] hover:underline"
                  >
                    Edit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#FDB813]" /> Recent Admin Activity
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[380px] overflow-y-auto">
            {(data?.recentActivities || []).map((act) => (
              <div key={act.id} className="px-5 py-3 text-xs space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-100">{act.userName}</span>
                  <span className="text-[10px] text-slate-400 tabular-nums">
                    {new Date(act.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{act.details}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
