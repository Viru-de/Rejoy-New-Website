import React, { useEffect, useState } from 'react';
import { Globe, Plus, Save, Trash2, ExternalLink } from 'lucide-react';
import { adminFetch } from '../api';
import type { SeoMetadataRecord, SlugRedirectRecord } from '../../types/cms';
import { useCMS } from '../../context/CMSContext';

export const SeoManagerView: React.FC = () => {
  const { refreshCms } = useCMS();
  const [seoList, setSeoList] = useState<SeoMetadataRecord[]>([]);
  const [redirects, setRedirects] = useState<SlugRedirectRecord[]>([]);
  const [selected, setSelected] = useState<SeoMetadataRecord | null>(null);
  const [newOldSlug, setNewOldSlug] = useState('');
  const [newTargetSlug, setNewTargetSlug] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadSeo = async () => {
    try {
      const res = await adminFetch<{ seoList: SeoMetadataRecord[]; redirects: SlugRedirectRecord[] }>('/api/admin/seo');
      setSeoList(res.seoList || []);
      setRedirects(res.redirects || []);
      if (!selected && res.seoList?.length) {
        setSelected(res.seoList[0]);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadSeo();
  }, []);

  const handleSaveSeo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setNotice('');
    setError('');
    try {
      await adminFetch('/api/admin/seo', {
        method: 'PUT',
        body: JSON.stringify(selected),
      });
      await refreshCms();
      await loadSeo();
      setNotice(`SEO metadata saved for "${selected.slug}".`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAddRedirect = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    try {
      await adminFetch('/api/admin/redirects', {
        method: 'POST',
        body: JSON.stringify({ oldSlug: newOldSlug, newSlug: newTargetSlug }),
      });
      setNewOldSlug('');
      setNewTargetSlug('');
      await refreshCms();
      await loadSeo();
      setNotice('301 Redirect added.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDeleteRedirect = async (id: number) => {
    await adminFetch(`/api/admin/redirects/${id}`, { method: 'DELETE' });
    await refreshCms();
    await loadSeo();
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white font-poppins">SEO, GEO & 301 Redirects</h2>
          <p className="text-xs text-slate-500">Manage titles, descriptions, keywords, OpenGraph, robots, schema markup & automatic XML sitemap.</p>
        </div>
        <a
          href="/sitemap.xml"
          target="_blank"
          rel="noopener noreferrer"
          className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-bold flex items-center gap-1.5"
        >
          <Globe className="w-3.5 h-3.5 text-[#0B4F6C] dark:text-[#FDB813]" /> View Live sitemap.xml <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {notice && <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-semibold">{notice}</div>}
      {error && <div className="px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 font-semibold">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Entity List */}
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 overflow-hidden h-fit">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 font-bold uppercase tracking-wider">
            Indexed Pages & Articles ({seoList.length})
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
            {seoList.map((s) => (
              <button
                key={`${s.entityType}-${s.entityId}`}
                onClick={() => setSelected(s)}
                className={`w-full px-4 py-2.5 text-left transition ${
                  selected?.entityType === s.entityType && selected?.entityId === s.entityId
                    ? 'bg-[#0B4F6C]/10 border-l-2 border-[#0B4F6C] dark:border-[#FDB813]'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                }`}
              >
                <div className="font-bold text-slate-900 dark:text-white truncate">{s.slug || '/'}</div>
                <div className="text-[11px] text-slate-400 truncate">
                  {s.entityType.toUpperCase()} • {s.seoTitle}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right SEO Form */}
        <div className="lg:col-span-8 space-y-6">
          {selected && (
            <form onSubmit={handleSaveSeo} className="p-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Editing SEO for <span className="text-[#0B4F6C] dark:text-[#FDB813]">{selected.slug}</span>
                </h3>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-[#0B4F6C] text-white font-bold flex items-center gap-1.5">
                  <Save className="w-3.5 h-3.5" /> Save SEO
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">SEO Title</label>
                  <input
                    type="text"
                    value={selected.seoTitle}
                    onChange={(e) => setSelected({ ...selected, seoTitle: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Canonical URL</label>
                  <input
                    type="text"
                    value={selected.canonicalUrl}
                    onChange={(e) => setSelected({ ...selected, canonicalUrl: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Meta Description</label>
                <textarea
                  rows={2}
                  value={selected.metaDescription}
                  onChange={(e) => setSelected({ ...selected, metaDescription: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Focus Keywords</label>
                  <input
                    type="text"
                    value={selected.focusKeywords}
                    onChange={(e) => setSelected({ ...selected, focusKeywords: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Robots Directive</label>
                  <select
                    value={selected.robots}
                    onChange={(e) => setSelected({ ...selected, robots: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  >
                    <option value="index, follow">index, follow</option>
                    <option value="noindex, follow">noindex, follow</option>
                    <option value="noindex, nofollow">noindex, nofollow</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Schema Markup Type</label>
                  <select
                    value={selected.schemaType}
                    onChange={(e) => setSelected({ ...selected, schemaType: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  >
                    <option value="Organization">Organization</option>
                    <option value="SolarEnergyContractor">SolarEnergyContractor / LocalBusiness</option>
                    <option value="Service">Service / Product</option>
                    <option value="Article">Article</option>
                    <option value="NewsArticle">NewsArticle</option>
                    <option value="FAQPage">FAQPage</option>
                    <option value="WebPage">WebPage</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">OG Title</label>
                  <input
                    type="text"
                    value={selected.ogTitle}
                    onChange={(e) => setSelected({ ...selected, ogTitle: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">OG Description</label>
                  <input
                    type="text"
                    value={selected.ogDescription}
                    onChange={(e) => setSelected({ ...selected, ogDescription: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">OG Image URL</label>
                  <input
                    type="text"
                    value={selected.ogImage}
                    onChange={(e) => setSelected({ ...selected, ogImage: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>
            </form>
          )}

          {/* 301 Redirects Manager */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              HTTP 301 Redirects (Preserve SEO Rankings)
            </h3>
            <form onSubmit={handleAddRedirect} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                required
                value={newOldSlug}
                onChange={(e) => setNewOldSlug(e.target.value)}
                placeholder="Old path (e.g. /old-solar-page)"
                className="sm:col-span-5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
              />
              <input
                type="text"
                required
                value={newTargetSlug}
                onChange={(e) => setNewTargetSlug(e.target.value)}
                placeholder="New target path (e.g. /residential)"
                className="sm:col-span-5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
              />
              <button type="submit" className="sm:col-span-2 py-2 rounded-lg bg-[#0B4F6C] text-white font-bold flex items-center justify-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Add 301
              </button>
            </form>

            {redirects.length === 0 ? (
              <p className="text-slate-400">No redirects configured yet. Renaming a published page or blog automatically adds a 301 redirect here.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {redirects.map((r) => (
                  <div key={r.id} className="py-2 flex items-center justify-between gap-3">
                    <div>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-100">{r.oldSlug}</span>
                      <span className="mx-2 text-slate-400">&rarr;</span>
                      <span className="font-mono text-emerald-600 dark:text-emerald-400">{r.newSlug}</span>
                      <span className="ml-2 text-[10px] font-bold text-slate-400">({r.statusCode})</span>
                    </div>
                    <button onClick={() => handleDeleteRedirect(r.id)} className="text-red-500 p-1 hover:bg-red-500/10 rounded">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
