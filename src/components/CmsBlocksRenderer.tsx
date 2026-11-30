import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, ChevronDown } from 'lucide-react';
import type { PageBlock } from '../types/cms';

interface CmsBlocksRendererProps {
  sections: PageBlock[];
  onNavigatePath?: (path: string) => void;
  onOpenQuoteModal?: () => void;
}

function getSafeVideoEmbed(rawUrl: string): { kind: 'embed' | 'mp4'; src: string } | null {
  const url = String(rawUrl || '').trim();
  if (!url) return null;
  if (url.startsWith('/uploads/') || /\.(mp4|webm|mov)(\?.*)?$/i.test(url)) {
    return { kind: 'mp4', src: url };
  }
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v) return { kind: 'embed', src: `https://www.youtube.com/embed/${encodeURIComponent(v)}` };
      if (parsed.pathname.startsWith('/embed/')) return { kind: 'embed', src: url };
    }
    if (parsed.hostname === 'youtu.be') {
      const id = parsed.pathname.slice(1);
      if (id) return { kind: 'embed', src: `https://www.youtube.com/embed/${encodeURIComponent(id)}` };
    }
    if (parsed.hostname.includes('vimeo.com')) {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      if (id) return { kind: 'embed', src: `https://player.vimeo.com/video/${encodeURIComponent(id)}` };
    }
  } catch {
    return null;
  }
  return null;
}

export const CmsBlocksRenderer: React.FC<CmsBlocksRendererProps> = ({
  sections,
  onNavigatePath,
  onOpenQuoteModal,
}) => {
  const [openFaq, setOpenFaq] = useState<string | null>(null);

  const visibleSections = (sections || []).filter((s) => s.isVisible !== false);
  if (visibleSections.length === 0) return null;

  const handleAction = (url?: string) => {
    if (!url) {
      onOpenQuoteModal?.();
      return;
    }
    if (/^https?:\/\//i.test(url) || url.startsWith('tel:') || url.startsWith('mailto:')) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (onNavigatePath) {
      onNavigatePath(url);
    } else {
      window.location.href = url;
    }
  };

  return (
    <div className="space-y-12">
      {visibleSections.map((block, index) => {
        const key = block.id || block.clientKey || index;
        const c = block.content || {};

        if (block.sectionType === 'hero') {
          return (
            <section
              key={key}
              className="rounded-3xl bg-gradient-to-br from-[#0B132B] via-[#0B4F6C] to-[#082C43] text-white p-8 sm:p-12 shadow-2xl border border-slate-800 relative overflow-hidden"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className={c.imageUrl ? 'lg:col-span-7 space-y-4' : 'lg:col-span-12 space-y-4 text-center max-w-4xl mx-auto'}>
                  {block.title && (
                    <h2 className="text-3xl sm:text-4xl font-black font-poppins leading-tight">
                      {block.title}
                    </h2>
                  )}
                  {c.subtitle && (
                    <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                      {c.subtitle}
                    </p>
                  )}
                  {(c.buttonText || c.secondaryButtonText) && (
                    <div className={`flex flex-wrap gap-3 pt-2 ${c.imageUrl ? '' : 'justify-center'}`}>
                      {c.buttonText && (
                        <button
                          onClick={() => handleAction(c.buttonUrl)}
                          className="px-5 py-3 rounded-xl bg-[#FDB813] hover:bg-amber-400 text-slate-950 font-bold text-xs uppercase tracking-wider flex items-center gap-2 transition"
                        >
                          <span>{c.buttonText}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      )}
                      {c.secondaryButtonText && (
                        <button
                          onClick={() => handleAction(c.secondaryButtonUrl)}
                          className="px-5 py-3 rounded-xl border border-white/25 hover:bg-white/10 text-white font-bold text-xs uppercase tracking-wider transition"
                        >
                          {c.secondaryButtonText}
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {c.imageUrl && (
                  <div className="lg:col-span-5">
                    <img
                      src={c.imageUrl}
                      alt={c.imageAlt || block.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-64 sm:h-72 object-cover rounded-2xl border border-white/15 shadow-xl"
                    />
                  </div>
                )}
              </div>
            </section>
          );
        }

        if (block.sectionType === 'rich_text') {
          return (
            <section
              key={key}
              className="p-8 sm:p-10 rounded-3xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 shadow-lg space-y-4"
            >
              {block.title && (
                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white font-poppins">
                  {block.title}
                </h2>
              )}
              {c.subtitle && (
                <p className="text-sm text-[#0B4F6C] dark:text-[#FDB813] font-semibold">
                  {c.subtitle}
                </p>
              )}
              {c.bodyHtml && (
                <div
                  className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed text-slate-700 dark:text-slate-300 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:mt-5 [&_h3]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-3"
                  dangerouslySetInnerHTML={{ __html: c.bodyHtml }}
                />
              )}
            </section>
          );
        }

        if (block.sectionType === 'image_banner') {
          return (
            <section
              key={key}
              className="rounded-3xl overflow-hidden bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 shadow-lg"
            >
              {c.imageUrl && (
                <img
                  src={c.imageUrl}
                  alt={c.imageAlt || block.title}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[460px] object-cover"
                />
              )}
              {(block.title || c.subtitle) && (
                <div className="p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    {block.title && (
                      <h3 className="text-xl font-bold text-slate-900 dark:text-white font-poppins">
                        {block.title}
                      </h3>
                    )}
                    {c.subtitle && <p className="text-xs text-slate-500 mt-1">{c.subtitle}</p>}
                  </div>
                  {c.buttonText && (
                    <button
                      onClick={() => handleAction(c.buttonUrl)}
                      className="px-4 py-2.5 rounded-xl bg-[#0B4F6C] text-white text-xs font-bold shrink-0 hover:bg-[#083c53] transition"
                    >
                      {c.buttonText}
                    </button>
                  )}
                </div>
              )}
            </section>
          );
        }

        if (block.sectionType === 'gallery') {
          return (
            <section key={key} className="space-y-5">
              {block.title && (
                <h2 className="text-2xl font-black text-slate-900 dark:text-white font-poppins">
                  {block.title}
                </h2>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {(c.items || []).map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl overflow-hidden bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 shadow-md"
                  >
                    {item.imageUrl && (
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-52 object-cover"
                      />
                    )}
                    {(item.title || item.description) && (
                      <div className="p-4">
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white">{item.title}</h4>
                        {item.description && <p className="text-xs text-slate-500 mt-1">{item.description}</p>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          );
        }

        if (block.sectionType === 'video') {
          const video = getSafeVideoEmbed(c.videoUrl || '');
          return (
            <section
              key={key}
              className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 shadow-lg space-y-4"
            >
              {block.title && (
                <h2 className="text-2xl font-black text-slate-900 dark:text-white font-poppins">
                  {block.title}
                </h2>
              )}
              {c.subtitle && <p className="text-xs text-slate-500">{c.subtitle}</p>}
              {video && video.kind === 'mp4' && (
                <video controls className="w-full rounded-2xl max-h-[480px] bg-black" src={video.src} />
              )}
              {video && video.kind === 'embed' && (
                <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black">
                  <iframe
                    src={video.src}
                    title={block.title || 'Solar Video'}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              )}
            </section>
          );
        }

        if (block.sectionType === 'features_grid') {
          return (
            <section key={key} className="space-y-6">
              {block.title && (
                <div className="space-y-1">
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white font-poppins">
                    {block.title}
                  </h2>
                  {c.subtitle && <p className="text-xs text-slate-500">{c.subtitle}</p>}
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {(c.items || []).map((item, idx) => (
                  <div
                    key={idx}
                    className="p-6 rounded-2xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 shadow-md space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <CheckCircle2 className="w-5 h-5 text-[#2ECC71]" />
                      {item.badge && (
                        <span className="text-[10px] font-bold uppercase text-[#0B4F6C] dark:text-[#FDB813]">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white font-poppins">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          );
        }

        if (block.sectionType === 'stats_bar') {
          return (
            <section
              key={key}
              className="p-8 rounded-3xl bg-[#0B132B] text-white border border-slate-800 shadow-xl"
            >
              {block.title && (
                <h2 className="text-xl font-bold font-poppins mb-6 text-center">{block.title}</h2>
              )}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
                {(c.items || []).map((item, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="text-2xl sm:text-3xl font-black text-[#FDB813] tabular-nums">
                      {item.value || item.title}
                    </div>
                    <div className="text-xs font-bold text-white">{item.title}</div>
                    {item.description && (
                      <div className="text-[11px] text-slate-400">{item.description}</div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          );
        }

        if (block.sectionType === 'faq') {
          return (
            <section key={key} className="space-y-4">
              {block.title && (
                <h2 className="text-2xl font-black text-slate-900 dark:text-white font-poppins">
                  {block.title}
                </h2>
              )}
              <div className="space-y-3">
                {(c.items || []).map((item, idx) => {
                  const id = `${key}-${idx}`;
                  const isOpen = openFaq === id;
                  return (
                    <div
                      key={id}
                      className="rounded-2xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : id)}
                        className="w-full p-5 text-left flex items-center justify-between gap-4 font-bold text-sm text-slate-900 dark:text-white"
                      >
                        <span>{item.title}</span>
                        <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                      </button>
                      {isOpen && (
                        <div className="px-5 pb-5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-3">
                          {item.description}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        }

        if (block.sectionType === 'cta_banner') {
          return (
            <section
              key={key}
              className="p-8 sm:p-10 rounded-3xl bg-gradient-to-r from-[#0B4F6C] to-[#082C43] text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-xl"
            >
              <div className="space-y-2 max-w-2xl">
                <h2 className="text-2xl sm:text-3xl font-black font-poppins">{block.title}</h2>
                {c.subtitle && <p className="text-xs sm:text-sm text-slate-200">{c.subtitle}</p>}
              </div>
              <button
                onClick={() => handleAction(c.buttonUrl)}
                className="px-6 py-3.5 rounded-xl bg-[#FDB813] hover:bg-amber-400 text-slate-950 font-bold text-xs uppercase tracking-wider flex items-center gap-2 shrink-0 transition"
              >
                <span>{c.buttonText || 'Get Free Quote'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </section>
          );
        }

        return null;
      })}
    </div>
  );
};
