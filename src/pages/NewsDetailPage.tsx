import React, { useEffect, useState } from 'react';
import { ArrowLeft, Calendar, User } from 'lucide-react';
import type { NewsArticleRecord } from '../types/cms';
import { imgResidential } from '../data/solarData';

interface NewsDetailPageProps {
  slug: string;
  isPreview?: boolean;
  onNavigatePath: (path: string) => void;
  onOpenQuoteModal: () => void;
}

export const NewsDetailPage: React.FC<NewsDetailPageProps> = ({
  slug,
  isPreview,
  onNavigatePath,
  onOpenQuoteModal,
}) => {
  const [item, setItem] = useState<NewsArticleRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/cms/news/${encodeURIComponent(slug)}${isPreview ? '?preview=true' : ''}`)
      .then(async (res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.toLowerCase().includes('application/json')) return null;
        return res.json();
      })
      .then((data) => {
        if (active) setItem(data?.article || null);
      })
      .catch(() => {
        if (active) setItem(null);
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
      <div className="pt-32 pb-20 max-w-4xl mx-auto px-4 text-center text-sm text-slate-500">
        Loading announcement...
      </div>
    );
  }

  if (!item) {
    return (
      <div className="pt-32 pb-20 max-w-3xl mx-auto px-4 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">News Update Not Found</h1>
        <button
          onClick={() => onNavigatePath('/news')}
          className="px-5 py-2.5 rounded-xl bg-[#0B4F6C] text-white text-xs font-bold"
        >
          Back to Newsroom
        </button>
      </div>
    );
  }

  const dateText = item.publishedAt
    ? new Date(item.publishedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
    : new Date(item.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="pt-28 pb-16">
      <article className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8">
        <button
          onClick={() => onNavigatePath('/news')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B4F6C] dark:text-[#FDB813] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Company News
        </button>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="px-2.5 py-1 rounded-md bg-[#0B4F6C] text-white font-bold uppercase text-[10px]">
              {item.category}
            </span>
            <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <Calendar className="w-3.5 h-3.5 text-[#FDB813]" /> {dateText}
            </span>
            <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <User className="w-3.5 h-3.5 text-sky-500" /> {item.authorName}
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white font-poppins leading-tight">
            {item.title}
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            {item.shortDescription}
          </p>
        </div>

        <img
          src={item.featuredImage || imgResidential}
          alt={item.title}
          referrerPolicy="no-referrer"
          className="w-full max-h-[420px] object-cover rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl"
        />

        <div
          className="p-6 sm:p-10 rounded-3xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 shadow-lg text-sm sm:text-base leading-relaxed text-slate-700 dark:text-slate-200 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:mt-5 [&_h3]:mb-2 [&_ul]:list-disc [&_ul]:pl-6 [&_p]:mb-4"
          dangerouslySetInnerHTML={{ __html: item.contentHtml || `<p>${item.shortDescription}</p>` }}
        />

        <div className="p-8 rounded-3xl bg-[#0B132B] text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border border-slate-800">
          <div>
            <h3 className="text-lg font-bold font-poppins">Need Consultation on This Announcement?</h3>
            <p className="text-xs text-slate-300 mt-1">Speak directly with Rejoy Solar Power engineers in Chhattisgarh.</p>
          </div>
          <button
            onClick={onOpenQuoteModal}
            className="px-5 py-3 rounded-xl bg-[#FDB813] text-slate-950 font-bold text-xs uppercase tracking-wider shrink-0"
          >
            Schedule Free Consultation
          </button>
        </div>
      </article>
    </div>
  );
};
