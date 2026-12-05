import React, { useEffect, useState } from 'react';
import { ArrowLeft, Calendar, Clock, Share2, Tag, User, CheckCircle2, ArrowRight } from 'lucide-react';
import type { BlogArticleRecord } from '../types/cms';
import { BLOG_ARTICLES } from '../data/solarData';

interface BlogDetailPageProps {
  slug: string;
  isPreview?: boolean;
  onNavigatePath: (path: string) => void;
  onOpenQuoteModal: () => void;
}

export const BlogDetailPage: React.FC<BlogDetailPageProps> = ({
  slug,
  isPreview,
  onNavigatePath,
  onOpenQuoteModal,
}) => {
  const [article, setArticle] = useState<BlogArticleRecord | null>(null);
  const [related, setRelated] = useState<BlogArticleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const url = `/api/cms/blogs/${encodeURIComponent(slug)}${isPreview ? '?preview=true' : ''}`;
    fetch(url)
      .then(async (res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.toLowerCase().includes('application/json')) return null;
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        if (data?.article) {
          setArticle(data.article);
          setRelated(data.related || []);
        } else {
          setArticle(null);
        }
      })
      .catch(() => {
        if (active) setArticle(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, isPreview]);

  const fallbackImg = BLOG_ARTICLES[0]?.imageUrl || '';
  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';

  const handleCopyLink = () => {
    if (navigator.clipboard && shareUrl) {
      navigator.clipboard.writeText(shareUrl).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
    }
  };

  if (loading) {
    return (
      <div className="pt-32 pb-20 max-w-4xl mx-auto px-4 text-center">
        <p className="text-sm text-slate-500">Loading article...</p>
      </div>
    );
  }

  if (!article) {
    return (
      <div className="pt-32 pb-20 max-w-3xl mx-auto px-4 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Article Not Found</h1>
        <p className="text-xs text-slate-500">The requested solar blog article could not be found or is currently a draft.</p>
        <button
          onClick={() => onNavigatePath('/blog')}
          className="px-5 py-2.5 rounded-xl bg-[#0B4F6C] text-white text-xs font-bold"
        >
          Back to Blog Hub
        </button>
      </div>
    );
  }

  const displayDate = article.publishedAt
    ? new Date(article.publishedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
    : new Date(article.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="pt-28 pb-16 space-y-12">
      {isPreview && (
        <div className="max-w-4xl mx-auto px-4">
          <div className="px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center justify-between">
            <span>CMS Preview Mode ({article.status.toUpperCase()})</span>
            <button onClick={() => onNavigatePath('/admin/dashboard')} className="underline">
              Return to Admin Panel
            </button>
          </div>
        </div>
      )}

      <article className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8">
        <button
          onClick={() => onNavigatePath('/blog')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B4F6C] dark:text-[#FDB813] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" /> Back to All Articles
        </button>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="px-2.5 py-1 rounded-md bg-[#0B4F6C] text-white font-bold uppercase text-[10px]">
              {article.categoryName || 'Clean Energy'}
            </span>
            <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <Calendar className="w-3.5 h-3.5 text-[#FDB813]" /> {displayDate}
            </span>
            <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <Clock className="w-3.5 h-3.5 text-emerald-500" /> {article.readTime}
            </span>
            <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <User className="w-3.5 h-3.5 text-sky-500" /> {article.authorName}
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white font-poppins leading-tight">
            {article.title}
          </h1>

          {article.excerpt && (
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {article.excerpt}
            </p>
          )}
        </div>

        {(article.featuredImage || fallbackImg) && (
          <img
            src={article.featuredImage || fallbackImg}
            alt={article.title}
            referrerPolicy="no-referrer"
            className="w-full max-h-[440px] object-cover rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl"
          />
        )}

        {/* Article Body HTML (Sanitized server-side) */}
        <div
          className="p-6 sm:p-10 rounded-3xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 shadow-lg text-sm sm:text-base leading-relaxed text-slate-700 dark:text-slate-200 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:mt-6 [&_h2]:mb-3 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:mt-5 [&_h3]:mb-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-4 [&_a]:text-[#0B4F6C] dark:[&_a]:text-[#FDB813] [&_a]:underline"
          dangerouslySetInnerHTML={{ __html: article.contentHtml || `<p>${article.excerpt}</p>` }}
        />

        {/* Gallery */}
        {article.gallery && article.gallery.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {article.gallery.map((imgUrl, idx) => (
              <img
                key={idx}
                src={imgUrl}
                alt={`${article.title} gallery ${idx + 1}`}
                referrerPolicy="no-referrer"
                className="w-full h-56 object-cover rounded-2xl border border-slate-200 dark:border-slate-800"
              />
            ))}
          </div>
        )}

        {/* Tags & Social Share */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <Tag className="w-4 h-4 text-[#0B4F6C] dark:text-[#FDB813]" />
            {(article.tags || []).map((t) => (
              <span
                key={t}
                className="px-2.5 py-1 rounded-md bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300"
              >
                {t}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 flex items-center gap-1">
              <Share2 className="w-3.5 h-3.5" /> Share:
            </span>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`${article.title} ${shareUrl}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-[11px]"
            >
              WhatsApp
            </a>
            <a
              href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 rounded-lg bg-[#0B4F6C] text-white font-bold text-[11px]"
            >
              LinkedIn
            </a>
            <button
              onClick={handleCopyLink}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[11px] flex items-center gap-1"
            >
              {copied ? <CheckCircle2 className="w-3 h-3 text-emerald-500" /> : null}
              <span>{copied ? 'Copied' : 'Copy Link'}</span>
            </button>
          </div>
        </div>

        {/* Quote CTA */}
        <div className="p-8 rounded-3xl bg-gradient-to-r from-[#0B132B] via-[#0B4F6C] to-[#0B132B] text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-xl font-bold font-poppins">Plan Your Rooftop Solar System in Chhattisgarh</h3>
            <p className="text-xs text-slate-300">Book a free 3D shadow audit & claim up to ₹78,000 PM Surya Ghar subsidy.</p>
          </div>
          <button
            onClick={onOpenQuoteModal}
            className="px-5 py-3 rounded-xl bg-[#FDB813] hover:bg-amber-400 text-slate-950 font-bold text-xs uppercase tracking-wider shrink-0 transition"
          >
            Get Free Solar Quote
          </button>
        </div>
      </article>

      {/* Related Articles */}
      {related.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <h2 className="text-2xl font-black text-slate-900 dark:text-white font-poppins">
            Related Clean Energy Guides
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {related.map((rel) => (
              <div
                key={rel.id}
                className="rounded-2xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-lg p-6 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <span className="text-[10px] font-bold uppercase text-[#0B4F6C] dark:text-[#FDB813]">
                    {rel.categoryName || 'Clean Energy'}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white font-poppins leading-snug">
                    {rel.title}
                  </h3>
                  <p className="text-xs text-slate-500 line-clamp-2">{rel.excerpt}</p>
                </div>
                <button
                  onClick={() => onNavigatePath(`/blog/${rel.slug}`)}
                  className="text-xs font-bold text-[#0B4F6C] dark:text-[#FDB813] hover:underline flex items-center gap-1"
                >
                  Read Article <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
