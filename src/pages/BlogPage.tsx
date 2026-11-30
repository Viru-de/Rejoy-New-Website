import React, { useMemo, useState } from 'react';
import { PageType } from '../types';
import { BLOG_ARTICLES, imgCommercial, imgResidential, imgTechBattery } from '../data/solarData';
import { useCMS } from '../context/CMSContext';
import { Calendar, User, ArrowRight, Search } from 'lucide-react';

interface BlogPageProps {
  onNavigate: (page: PageType) => void;
  onNavigatePath?: (path: string) => void;
  onOpenQuoteModal: () => void;
}

const FALLBACK_BLOG_IMAGES = [imgResidential, imgCommercial, imgTechBattery];

export const BlogPage: React.FC<BlogPageProps> = ({ onNavigatePath }) => {
  const { cms } = useCMS();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [pageNum, setPageNum] = useState(1);
  const perPage = 6;

  const articles = useMemo(() => {
    if (cms?.blogs && cms.blogs.length > 0) {
      return cms.blogs.map((b, idx) => ({
        id: String(b.id),
        title: b.title,
        slug: b.slug,
        category: b.categoryName || 'Clean Energy',
        date: b.publishedAt
          ? new Date(b.publishedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
          : new Date(b.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
        snippet: b.excerpt,
        author: b.authorName,
        readTime: b.readTime,
        imageUrl: b.featuredImage || FALLBACK_BLOG_IMAGES[idx % FALLBACK_BLOG_IMAGES.length],
        tags: b.tags || [],
      }));
    }
    return BLOG_ARTICLES.map((b) => ({
      id: b.id,
      title: b.title,
      slug: b.slug,
      category: b.category,
      date: b.date,
      snippet: b.snippet || b.excerpt,
      author: b.author,
      readTime: b.readTime,
      imageUrl: b.imageUrl || b.image,
      tags: b.tags,
    }));
  }, [cms]);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const a of articles) {
      if (a.category) set.add(a.category);
    }
    return Array.from(set);
  }, [articles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return articles.filter((a) => {
      const catMatch = category === 'All' || a.category === category;
      const qMatch =
        !q ||
        a.title.toLowerCase().includes(q) ||
        a.snippet.toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q));
      return catMatch && qMatch;
    });
  }, [articles, category, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const paginated = filtered.slice((pageNum - 1) * perPage, pageNum * perPage);

  return (
    <div className="pt-28 pb-16 space-y-12">
      <section className="bg-gradient-to-r from-[#0B132B] via-[#0B4F6C] to-[#0B132B] text-white py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-3">
          <span className="text-xs font-bold uppercase text-[#FDB813] tracking-widest">
            Clean Energy Knowledge Hub
          </span>
          <h1 className="text-3xl sm:text-5xl font-black font-poppins">
            Solar Technology, Subsidies & Energy Blog
          </h1>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Search & Category Filter */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => {
                  setCategory(cat);
                  setPageNum(1);
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                  category === cat
                    ? 'bg-[#0B4F6C] text-white shadow-sm'
                    : 'bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPageNum(1);
              }}
              placeholder="Search solar articles..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0B4F6C]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {paginated.map((art) => (
            <div
              key={art.id}
              className="rounded-3xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xl hover:-translate-y-2 transition duration-300 flex flex-col justify-between"
            >
              <div>
                <img
                  src={art.imageUrl}
                  alt={art.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-48 object-cover"
                />
                <div className="p-6 space-y-3">
                  <div className="flex items-center gap-3 text-[11px] text-slate-400">
                    <span className="bg-[#0B4F6C] text-white font-bold px-2 py-0.5 rounded uppercase">
                      {art.category}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-[#FDB813]" /> {art.date}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-slate-900 dark:text-white font-poppins leading-snug">
                    {art.title}
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {art.snippet}
                  </p>
                </div>
              </div>

              <div className="p-6 pt-3 border-t border-slate-100 dark:border-slate-800/60 mt-4 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400 flex items-center gap-1 truncate">
                  <User className="w-3 h-3 shrink-0" /> {art.author}
                </span>
                <button
                  onClick={() => onNavigatePath?.(`/blog/${art.slug}`)}
                  className="text-xs font-bold text-[#0B4F6C] dark:text-[#FDB813] hover:underline flex items-center gap-1 shrink-0"
                >
                  Read Article <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-4">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                onClick={() => setPageNum(n)}
                className={`w-8 h-8 rounded-lg text-xs font-bold transition ${
                  pageNum === n
                    ? 'bg-[#0B4F6C] text-white'
                    : 'bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
