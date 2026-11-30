import React, { useEffect, useState } from 'react';
import {
  Plus,
  Save,
  Trash2,
  ExternalLink,
  History,
  RotateCcw,
  Image as ImageIcon,
  Star,
} from 'lucide-react';
import { adminFetch, slugify } from '../api';
import type { BlogArticleRecord, BlogCategoryRecord, ContentRevisionRecord } from '../../types/cms';
import { useCMS } from '../../context/CMSContext';
import { RichTextEditor } from '../components/RichTextEditor';
import { MediaPickerModal } from '../components/MediaPickerModal';

export const BlogsManagerView: React.FC = () => {
  const { refreshCms } = useCMS();
  const [blogs, setBlogs] = useState<BlogArticleRecord[]>([]);
  const [categories, setCategories] = useState<BlogCategoryRecord[]>([]);
  const [selectedId, setSelectedId] = useState<number | 'new' | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [revisions, setRevisions] = useState<ContentRevisionRecord[]>([]);
  const [showRevisions, setShowRevisions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [mediaCallback, setMediaCallback] = useState<((url: string, alt?: string) => void) | null>(null);

  const [form, setForm] = useState({
    title: '',
    slug: '',
    categoryId: '',
    excerpt: '',
    contentHtml: '',
    featuredImage: '',
    galleryText: '',
    authorName: 'Rejoy Editorial Team',
    readTime: '5 min read',
    tagsText: 'Solar Subsidy, Chhattisgarh',
    status: 'draft' as 'draft' | 'scheduled' | 'published',
    scheduledAt: '',
    isFeatured: false,
    seoTitle: '',
    metaDescription: '',
    focusKeywords: '',
  });

  const loadData = async (keepId?: number) => {
    try {
      const [bRes, cRes] = await Promise.all([
        adminFetch<{ blogs: BlogArticleRecord[] }>('/api/admin/blogs'),
        adminFetch<{ categories: BlogCategoryRecord[] }>('/api/admin/blog-categories'),
      ]);
      setBlogs(bRes.blogs || []);
      setCategories(cRes.categories || []);
      const target = keepId ?? bRes.blogs[0]?.id;
      if (target && selectedId !== 'new') {
        const found = bRes.blogs.find((x) => x.id === target);
        if (found) selectArticle(found);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const selectArticle = (b: BlogArticleRecord) => {
    setSelectedId(b.id);
    setShowRevisions(false);
    setForm({
      title: b.title,
      slug: b.slug,
      categoryId: b.categoryId ? String(b.categoryId) : '',
      excerpt: b.excerpt,
      contentHtml: b.contentHtml,
      featuredImage: b.featuredImage,
      galleryText: (b.gallery || []).join('\n'),
      authorName: b.authorName,
      readTime: b.readTime,
      tagsText: (b.tags || []).join(', '),
      status: b.status,
      scheduledAt: b.scheduledAt ? b.scheduledAt.slice(0, 16) : '',
      isFeatured: b.isFeatured,
      seoTitle: b.seo?.seoTitle || '',
      metaDescription: b.seo?.metaDescription || '',
      focusKeywords: b.seo?.focusKeywords || '',
    });
  };

  const startNew = () => {
    setSelectedId('new');
    setShowRevisions(false);
    setForm({
      title: '',
      slug: '',
      categoryId: categories[0]?.id ? String(categories[0].id) : '',
      excerpt: '',
      contentHtml: '<p>Write your clean energy blog article here...</p>',
      featuredImage: '',
      galleryText: '',
      authorName: 'Rejoy Editorial Team',
      readTime: '5 min read',
      tagsText: 'Solar Subsidy, Chhattisgarh',
      status: 'draft',
      scheduledAt: '',
      isFeatured: false,
      seoTitle: '',
      metaDescription: '',
      focusKeywords: '',
    });
  };

  const handleSave = async (statusOverride?: 'draft' | 'scheduled' | 'published') => {
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const payload = {
        title: form.title,
        slug: form.slug || slugify(form.title),
        categoryId: form.categoryId ? Number(form.categoryId) : null,
        excerpt: form.excerpt,
        contentHtml: form.contentHtml,
        featuredImage: form.featuredImage,
        gallery: form.galleryText.split('\n').map((s) => s.trim()).filter(Boolean),
        authorName: form.authorName,
        readTime: form.readTime,
        tags: form.tagsText.split(',').map((s) => s.trim()).filter(Boolean),
        status: statusOverride || form.status,
        scheduledAt: form.scheduledAt || null,
        isFeatured: form.isFeatured,
        seo: {
          seoTitle: form.seoTitle || form.title,
          metaDescription: form.metaDescription || form.excerpt,
          focusKeywords: form.focusKeywords || form.tagsText,
        },
      };

      if (selectedId === 'new') {
        const res = await adminFetch<{ blog: BlogArticleRecord }>('/api/admin/blogs', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setNotice(`Article "${res.blog.title}" created (${res.blog.status}).`);
        await loadData(res.blog.id);
        selectArticle(res.blog);
      } else if (selectedId) {
        const res = await adminFetch<{ blog: BlogArticleRecord }>(`/api/admin/blogs/${selectedId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setNotice(`Article "${res.blog.title}" saved (${res.blog.status}).`);
        await loadData(res.blog.id);
        selectArticle(res.blog);
      }
      await refreshCms();
    } catch (err: any) {
      setError(err.message || 'Failed to save blog article.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedId || selectedId === 'new') return;
    if (!window.confirm(`Delete blog article "${form.title}"?`)) return;
    try {
      await adminFetch(`/api/admin/blogs/${selectedId}`, { method: 'DELETE' });
      setNotice('Article deleted.');
      setSelectedId(null);
      await loadData();
      await refreshCms();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) return;
    try {
      const cat = await adminFetch<BlogCategoryRecord>('/api/admin/blog-categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCategoryName.trim() }),
      });
      setCategories([...categories, cat]);
      setForm({ ...form, categoryId: String(cat.id) });
      setNewCategoryName('');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const loadRevisions = async () => {
    if (!selectedId || selectedId === 'new') return;
    const res = await adminFetch<{ revisions: ContentRevisionRecord[] }>(`/api/admin/blogs/${selectedId}/revisions`);
    setRevisions(res.revisions || []);
    setShowRevisions(true);
  };

  const restoreRevision = async (revId: number) => {
    if (!selectedId || selectedId === 'new') return;
    const res = await adminFetch<{ blog: BlogArticleRecord }>(`/api/admin/blogs/${selectedId}/restore/${revId}`, {
      method: 'POST',
    });
    setNotice('Blog revision restored.');
    setShowRevisions(false);
    await loadData(res.blog.id);
    selectArticle(res.blog);
    await refreshCms();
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
        {/* Left Articles List */}
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 overflow-hidden h-fit">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Blog Articles ({blogs.length})
            </span>
            <button
              onClick={startNew}
              className="px-2.5 py-1 rounded-lg bg-[#0B4F6C] text-white text-[11px] font-bold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> New Post
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[650px] overflow-y-auto">
            {blogs.map((b) => (
              <button
                key={b.id}
                onClick={() => selectArticle(b)}
                className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 text-xs transition ${
                  selectedId === b.id
                    ? 'bg-[#0B4F6C]/10 border-l-2 border-[#0B4F6C] dark:border-[#FDB813]'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-white truncate flex items-center gap-1">
                    {b.isFeatured && <Star className="w-3 h-3 text-[#FDB813] fill-[#FDB813] shrink-0" />}
                    <span className="truncate">{b.title}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {b.categoryName || 'General'} • /blog/{b.slug}
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                    b.status === 'published'
                      ? 'text-emerald-600 bg-emerald-500/10'
                      : 'text-amber-600 bg-amber-500/10'
                  }`}
                >
                  {b.status}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Right Article Editor */}
        <div className="lg:col-span-8">
          {selectedId === null ? (
            <div className="p-10 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
              Select a blog post or click "New Post" to publish a new clean energy guide.
            </div>
          ) : (
            <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white font-poppins">
                  {selectedId === 'new' ? 'Write New Blog Article' : 'Edit Blog Article'}
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  {selectedId !== 'new' && (
                    <>
                      <a
                        href={`/blog/${form.slug}?preview=true`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold flex items-center gap-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Preview
                      </a>
                      <button
                        type="button"
                        onClick={loadRevisions}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold flex items-center gap-1"
                      >
                        <History className="w-3.5 h-3.5" /> Revisions
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave('draft')}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave('published')}
                    className="px-4 py-1.5 rounded-lg bg-[#0B4F6C] text-white font-bold flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Publish'}
                  </button>
                  {selectedId !== 'new' && (
                    <button
                      type="button"
                      onClick={handleDelete}
                      className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {showRevisions && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex justify-between font-bold">
                    <span>Article Revisions</span>
                    <button type="button" onClick={() => setShowRevisions(false)} className="text-slate-400">Close</button>
                  </div>
                  {revisions.map((r) => (
                    <div key={r.id} className="flex justify-between py-1 border-b border-slate-200 dark:border-slate-800">
                      <span>v{r.versionNumber} — {r.changeSummary}</span>
                      <button type="button" onClick={() => restoreRevision(r.id)} className="text-[#0B4F6C] dark:text-[#FDB813] font-bold flex items-center gap-1">
                        <RotateCcw className="w-3 h-3" /> Restore
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Article Title *</label>
                  <input
                    type="text"
                    value={form.title}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        title: e.target.value,
                        slug: selectedId === 'new' ? slugify(e.target.value) : form.slug,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">URL Slug *</label>
                  <input
                    type="text"
                    value={form.slug}
                    onChange={(e) => setForm({ ...form, slug: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Category</label>
                  <select
                    value={form.categoryId}
                    onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Add New Category</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="New category"
                      className="flex-1 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                    />
                    <button type="button" onClick={handleAddCategory} className="px-2.5 rounded-lg bg-slate-200 dark:bg-slate-800 font-bold">
                      Add
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Author Name</label>
                  <input
                    type="text"
                    value={form.authorName}
                    onChange={(e) => setForm({ ...form, authorName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block font-semibold mb-1">Featured Image URL</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={form.featuredImage}
                      onChange={(e) => setForm({ ...form, featuredImage: e.target.value })}
                      placeholder="/uploads/..."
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
                <div>
                  <label className="block font-semibold mb-1">Status / Schedule</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  >
                    <option value="draft">Draft</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="published">Published</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 py-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                  />
                  <span className="font-semibold">Mark as Featured Article</span>
                </label>
              </div>

              {form.status === 'scheduled' && (
                <div>
                  <label className="block font-semibold mb-1">Publish Date & Time</label>
                  <input
                    type="datetime-local"
                    value={form.scheduledAt}
                    onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
                    className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1">Short Excerpt</label>
                <textarea
                  rows={2}
                  value={form.excerpt}
                  onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Article Content (Rich Text Editor)</label>
                <RichTextEditor
                  value={form.contentHtml}
                  onChange={(html) => setForm({ ...form, contentHtml: html })}
                  onOpenMediaPicker={(cb) => setMediaCallback(() => cb)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Tags (comma separated)</label>
                  <input
                    type="text"
                    value={form.tagsText}
                    onChange={(e) => setForm({ ...form, tagsText: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Read Time</label>
                  <input
                    type="text"
                    value={form.readTime}
                    onChange={(e) => setForm({ ...form, readTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block font-semibold mb-1">SEO Title</label>
                  <input
                    type="text"
                    value={form.seoTitle}
                    onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Meta Description</label>
                  <input
                    type="text"
                    value={form.metaDescription}
                    onChange={(e) => setForm({ ...form, metaDescription: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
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
