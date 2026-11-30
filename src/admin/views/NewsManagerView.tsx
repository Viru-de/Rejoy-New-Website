import React, { useEffect, useState } from 'react';
import { Plus, Save, Trash2, ExternalLink, Image as ImageIcon } from 'lucide-react';
import { adminFetch, slugify } from '../api';
import type { NewsArticleRecord } from '../../types/cms';
import { useCMS } from '../../context/CMSContext';
import { RichTextEditor } from '../components/RichTextEditor';
import { MediaPickerModal } from '../components/MediaPickerModal';

export const NewsManagerView: React.FC = () => {
  const { refreshCms } = useCMS();
  const [items, setItems] = useState<NewsArticleRecord[]>([]);
  const [selectedId, setSelectedId] = useState<number | 'new' | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [mediaCallback, setMediaCallback] = useState<((url: string, alt?: string) => void) | null>(null);

  const [form, setForm] = useState({
    title: '',
    slug: '',
    category: 'Company Announcement',
    shortDescription: '',
    contentHtml: '',
    featuredImage: '',
    authorName: 'Rejoy Solar Press Desk',
    status: 'draft' as 'draft' | 'published',
    publishedAt: '',
  });

  const loadNews = async (keepId?: number) => {
    try {
      const res = await adminFetch<{ news: NewsArticleRecord[] }>('/api/admin/news');
      setItems(res.news || []);
      const target = keepId ?? res.news[0]?.id;
      if (target && selectedId !== 'new') {
        const found = res.news.find((x) => x.id === target);
        if (found) selectItem(found);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadNews();
  }, []);

  const selectItem = (n: NewsArticleRecord) => {
    setSelectedId(n.id);
    setForm({
      title: n.title,
      slug: n.slug,
      category: n.category,
      shortDescription: n.shortDescription,
      contentHtml: n.contentHtml,
      featuredImage: n.featuredImage,
      authorName: n.authorName,
      status: n.status,
      publishedAt: n.publishedAt ? n.publishedAt.slice(0, 10) : '',
    });
  };

  const startNew = () => {
    setSelectedId('new');
    setForm({
      title: '',
      slug: '',
      category: 'Company Announcement',
      shortDescription: '',
      contentHtml: '<p>Write announcement details here...</p>',
      featuredImage: '',
      authorName: 'Rejoy Solar Press Desk',
      status: 'draft',
      publishedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const handleSave = async (statusOverride?: 'draft' | 'published') => {
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const payload = {
        ...form,
        slug: form.slug || slugify(form.title),
        status: statusOverride || form.status,
        publishedAt: form.publishedAt ? new Date(form.publishedAt).toISOString() : undefined,
      };
      if (selectedId === 'new') {
        const res = await adminFetch<{ item: NewsArticleRecord }>('/api/admin/news', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setNotice(`News "${res.item.title}" created.`);
        await loadNews(res.item.id);
        selectItem(res.item);
      } else if (selectedId) {
        const res = await adminFetch<{ item: NewsArticleRecord }>(`/api/admin/news/${selectedId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setNotice(`News "${res.item.title}" updated (${res.item.status}).`);
        await loadNews(res.item.id);
        selectItem(res.item);
      }
      await refreshCms();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedId || selectedId === 'new') return;
    if (!window.confirm(`Delete news item "${form.title}"?`)) return;
    try {
      await adminFetch(`/api/admin/news/${selectedId}`, { method: 'DELETE' });
      setNotice('News item deleted.');
      setSelectedId(null);
      await loadNews();
      await refreshCms();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
          {notice}
        </div>
      )}
      {error && (
        <div className="px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-500 font-semibold">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 overflow-hidden h-fit">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              News & Updates ({items.length})
            </span>
            <button
              onClick={startNew}
              className="px-2.5 py-1 rounded-lg bg-[#0B4F6C] text-white text-[11px] font-bold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Post News
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[600px] overflow-y-auto">
            {items.map((n) => (
              <button
                key={n.id}
                onClick={() => selectItem(n)}
                className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 text-xs transition ${
                  selectedId === n.id
                    ? 'bg-[#0B4F6C]/10 border-l-2 border-[#0B4F6C] dark:border-[#FDB813]'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-white truncate">{n.title}</div>
                  <div className="text-[11px] text-slate-400 truncate">{n.category}</div>
                </div>
                <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${n.status === 'published' ? 'text-emerald-600 bg-emerald-500/10' : 'text-amber-600 bg-amber-500/10'}`}>
                  {n.status}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-8">
          {selectedId === null ? (
            <div className="p-10 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
              Select a news announcement or click "Post News".
            </div>
          ) : (
            <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white font-poppins">
                  {selectedId === 'new' ? 'Create News Announcement' : 'Edit News Announcement'}
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  {selectedId !== 'new' && (
                    <a
                      href={`/news/${form.slug}?preview=true`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold flex items-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Preview
                    </a>
                  )}
                  <button type="button" disabled={saving} onClick={() => handleSave('draft')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold">
                    Save Draft
                  </button>
                  <button type="button" disabled={saving} onClick={() => handleSave('published')} className="px-4 py-1.5 rounded-lg bg-[#0B4F6C] text-white font-bold flex items-center gap-1.5">
                    <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Publish'}
                  </button>
                  {selectedId !== 'new' && (
                    <button type="button" onClick={handleDelete} className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Title *</label>
                  <input
                    type="text"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value, slug: selectedId === 'new' ? slugify(e.target.value) : form.slug })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Slug *</label>
                  <input
                    type="text"
                    value={form.slug}
                    onChange={(e) => setForm({ ...form, slug: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Category</label>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    placeholder="Subsidy Update / Project Launch / Milestone"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Publish Date</label>
                  <input
                    type="date"
                    value={form.publishedAt}
                    onChange={(e) => setForm({ ...form, publishedAt: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Author</label>
                  <input
                    type="text"
                    value={form.authorName}
                    onChange={(e) => setForm({ ...form, authorName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Featured Image</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={form.featuredImage}
                      onChange={(e) => setForm({ ...form, featuredImage: e.target.value })}
                      className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                    />
                    <button
                      type="button"
                      onClick={() => setMediaCallback(() => (url: string) => setForm({ ...form, featuredImage: url }))}
                      className="px-2.5 rounded-lg border border-slate-300 dark:border-slate-700"
                    >
                      <ImageIcon className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Short Description</label>
                <textarea
                  rows={2}
                  value={form.shortDescription}
                  onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Full News Content</label>
                <RichTextEditor
                  value={form.contentHtml}
                  onChange={(html) => setForm({ ...form, contentHtml: html })}
                  onOpenMediaPicker={(cb) => setMediaCallback(() => cb)}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <MediaPickerModal
        isOpen={Boolean(mediaCallback)}
        onClose={() => setMediaCallback(null)}
        acceptType="image"
        onSelect={(url, alt) => {
          mediaCallback?.(url, alt);
          setMediaCallback(null);
        }}
      />
    </div>
  );
};
