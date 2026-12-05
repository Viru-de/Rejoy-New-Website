import React, { useEffect, useState } from 'react';
import type { CmsPageRecord } from '../types/cms';
import { CmsBlocksRenderer } from '../components/CmsBlocksRenderer';

interface DynamicPageProps {
  slug: string;
  isPreview?: boolean;
  onNavigatePath: (path: string) => void;
  onOpenQuoteModal: () => void;
}

export const DynamicPage: React.FC<DynamicPageProps> = ({
  slug,
  isPreview,
  onNavigatePath,
  onOpenQuoteModal,
}) => {
  const [page, setPage] = useState<CmsPageRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/cms/pages?slug=${encodeURIComponent(slug)}${isPreview ? '&preview=true' : ''}`)
      .then(async (res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.toLowerCase().includes('application/json')) return null;
        return res.json();
      })
      .then((data) => {
        if (active) setPage(data?.page || null);
      })
      .catch(() => {
        if (active) setPage(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, isPreview]);

  if (loading) {
    return (
      <div className="pt-32 pb-20 max-w-5xl mx-auto px-4 text-center text-sm text-slate-500">
        Loading page...
      </div>
    );
  }

  if (!page) {
    return (
      <div className="pt-32 pb-20 max-w-3xl mx-auto px-4 text-center space-y-4">
        <h1 className="text-3xl font-black text-slate-900 dark:text-white font-poppins">Page Not Found</h1>
        <p className="text-xs text-slate-500">The page "{slug}" does not exist or is currently saved as a draft.</p>
        <button
          onClick={() => onNavigatePath('/')}
          className="px-5 py-2.5 rounded-xl bg-[#0B4F6C] text-white text-xs font-bold"
        >
          Return to Home
        </button>
      </div>
    );
  }

  return (
    <div className="pt-28 pb-16 space-y-12">
      {isPreview && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center justify-between">
            <span>CMS Preview Mode — Status: {page.status.toUpperCase()}</span>
            <button onClick={() => onNavigatePath('/admin/dashboard')} className="underline">
              Back to Admin Panel
            </button>
          </div>
        </div>
      )}

      <section className="bg-gradient-to-r from-[#0B132B] via-[#0B4F6C] to-[#0B132B] text-white py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-3">
          {page.heroKicker && (
            <span className="text-xs font-bold uppercase text-[#FDB813] tracking-widest block">
              {page.heroKicker}
            </span>
          )}
          <h1 className="text-3xl sm:text-5xl font-black font-poppins max-w-4xl mx-auto">
            {page.title}
          </h1>
          {page.subtitle && (
            <p className="text-sm sm:text-base text-slate-300 max-w-3xl mx-auto leading-relaxed">
              {page.subtitle}
            </p>
          )}
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <CmsBlocksRenderer
          sections={page.sections}
          onNavigatePath={onNavigatePath}
          onOpenQuoteModal={onOpenQuoteModal}
        />
      </div>
    </div>
  );
};
