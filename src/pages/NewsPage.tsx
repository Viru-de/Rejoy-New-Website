import React, { useMemo, useState } from 'react';
import { Calendar, Newspaper, Search, ArrowRight, User } from 'lucide-react';
import { useCMS } from '../context/CMSContext';
import type { PageType } from '../types';
import { imgResidential } from '../data/solarData';

interface NewsPageProps {
  onNavigate: (page: PageType) => void;
  onNavigatePath?: (path: string) => void;
  onOpenQuoteModal: () => void;
}

export const NewsPage: React.FC<NewsPageProps> = ({ onNavigatePath, onOpenQuoteModal }) => {
  const { cms } = useCMS();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const newsItems = cms?.news || [];

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const n of newsItems) {
      if (n.category) set.add(n.category);
    }
    return Array.from(set);
  }, [newsItems]);

  const filtered = useMemo(() => {
    return newsItems.filter((item) => {
      const matchesCat = selectedCategory === 'All' || item.category === selectedCategory;
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.shortDescription.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [newsItems, search, selectedCategory]);

  return (
    <div className="pt-28 pb-16 space-y-12">
      <section className="bg-gradient-to-r from-[#0B132B] via-[#0B4F6C] to-[#0B132B] text-white py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-[#FDB813] tracking-widest">
            <Newspaper className="w-4 h-4" /> Press Releases & Announcements
          </span>
          <h1 className="text-3xl sm:text-5xl font-black font-poppins">
            Company News & Solar Updates
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl mx-auto">
            Latest milestones, CREDA subsidy camps, CSPDCL policy announcements, and commissioning updates across Chhattisgarh.
          </p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                  selectedCategory === cat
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
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search announcements..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#0B4F6C]"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-12 rounded-3xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 text-center space-y-3">
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No news updates found.</p>
            <button
              onClick={onOpenQuoteModal}
              className="px-4 py-2 rounded-xl bg-[#0B4F6C] text-white text-xs font-bold"
            >
              Contact Solar Desk
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {filtered.map((item) => {
              const dateText = item.publishedAt
                ? new Date(item.publishedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                : new Date(item.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
              return (
                <div
                  key={item.id}
                  className="rounded-3xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xl flex flex-col justify-between hover:-translate-y-1 transition duration-200"
                >
                  <div>
                    <img
                      src={item.featuredImage || imgResidential}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-48 object-cover"
                    />
                    <div className="p-6 space-y-3">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span className="bg-[#0B4F6C] text-white font-bold px-2 py-0.5 rounded uppercase">
                          {item.category}
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-[#FDB813]" /> {dateText}
                        </span>
                      </div>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white font-poppins leading-snug">
                        {item.title}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {item.shortDescription}
                      </p>
                    </div>
                  </div>
                  <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400 flex items-center gap-1">
                      <User className="w-3 h-3" /> {item.authorName}
                    </span>
                    <button
                      onClick={() => onNavigatePath?.(`/news/${item.slug}`)}
                      className="text-xs font-bold text-[#0B4F6C] dark:text-[#FDB813] hover:underline flex items-center gap-1"
                    >
                      Read Full Update <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
