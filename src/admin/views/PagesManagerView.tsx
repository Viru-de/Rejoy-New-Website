import React, { useEffect, useState } from 'react';
import {
  Plus,
  Save,
  Trash2,
  Eye,
  EyeOff,
  History,
  RotateCcw,
  ExternalLink,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Image as ImageIcon,
} from 'lucide-react';
import { adminFetch, slugify } from '../api';
import type { CmsPageRecord, ContentRevisionRecord, PageBlock } from '../../types/cms';
import { useCMS } from '../../context/CMSContext';
import { RichTextEditor } from '../components/RichTextEditor';
import { MediaPickerModal } from '../components/MediaPickerModal';

const BLOCK_TYPES: Array<{ type: PageBlock['sectionType']; label: string }> = [
  { type: 'hero', label: 'Hero Banner' },
  { type: 'rich_text', label: 'Rich Text Section' },
  { type: 'image_banner', label: 'Image Banner' },
  { type: 'gallery', label: 'Image Gallery Grid' },
  { type: 'video', label: 'Video Embed / MP4' },
  { type: 'features_grid', label: 'Features / Cards Grid' },
  { type: 'stats_bar', label: 'Statistics Bar' },
  { type: 'faq', label: 'FAQ Accordion' },
  { type: 'cta_banner', label: 'Call-to-Action Banner' },
];

export const PagesManagerView: React.FC = () => {
  const { refreshCms } = useCMS();
  const [pages, setPages] = useState<CmsPageRecord[]>([]);
  const [selectedId, setSelectedId] = useState<number | 'new' | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [revisions, setRevisions] = useState<ContentRevisionRecord[]>([]);
  const [showRevisions, setShowRevisions] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);

  const [mediaCallback, setMediaCallback] = useState<((url: string, alt?: string) => void) | null>(null);

  const [draft, setDraft] = useState<{
    slug: string;
    title: string;
    subtitle: string;
    heroKicker: string;
    status: 'draft' | 'published';
    isSystem: boolean;
    sections: PageBlock[];
    seoTitle: string;
    metaDescription: string;
    focusKeywords: string;
  }>({
    slug: '',
    title: '',
    subtitle: '',
    heroKicker: '',
    status: 'draft',
    isSystem: false,
    sections: [],
    seoTitle: '',
    metaDescription: '',
    focusKeywords: '',
  });

  const loadPages = async (keepSelected?: number) => {
    setLoading(true);
    try {
      const res = await adminFetch<{ pages: CmsPageRecord[] }>('/api/admin/pages');
      setPages(res.pages || []);
      const targetId = keepSelected ?? (res.pages[0]?.id ?? null);
      if (targetId && selectedId !== 'new') {
        const pg = res.pages.find((p) => p.id === targetId);
        if (pg) selectPage(pg);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPages();
  }, []);

  const selectPage = (pg: CmsPageRecord) => {
    if (dirty && !window.confirm('You have unsaved changes on the current page. Discard them?')) {
      return;
    }
    setSelectedId(pg.id);
    setShowRevisions(false);
    setDirty(false);
    setDraft({
      slug: pg.slug,
      title: pg.title,
      subtitle: pg.subtitle,
      heroKicker: pg.heroKicker,
      status: pg.status,
      isSystem: pg.isSystem,
      sections: (pg.sections || []).map((s) => ({ ...s, content: { ...(s.content || {}) } })),
      seoTitle: pg.seo?.seoTitle || '',
      metaDescription: pg.seo?.metaDescription || '',
      focusKeywords: pg.seo?.focusKeywords || '',
    });
  };

  const startNewPage = () => {
    if (dirty && !window.confirm('Discard unsaved changes?')) return;
    setSelectedId('new');
    setShowRevisions(false);
    setDirty(false);
    setDraft({
      slug: '/new-solar-page',
      title: 'New Custom Solar Page',
      subtitle: 'Custom landing page created via Rejoy CMS',
      heroKicker: 'Chhattisgarh Clean Energy',
      status: 'draft',
      isSystem: false,
      sections: [
        {
          clientKey: `blk-${Date.now()}`,
          sectionType: 'rich_text',
          title: 'Overview',
          content: { bodyHtml: '<p>Write your custom solar landing page content here.</p>' },
          sortOrder: 1,
          isVisible: true,
        },
      ],
      seoTitle: '',
      metaDescription: '',
      focusKeywords: '',
    });
  };

  const handleSave = async (targetStatus?: 'draft' | 'published') => {
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const payload = {
        slug: draft.slug,
        title: draft.title,
        subtitle: draft.subtitle,
        heroKicker: draft.heroKicker,
        status: targetStatus || draft.status,
        sections: draft.sections,
        seo: {
          seoTitle: draft.seoTitle || draft.title,
          metaDescription: draft.metaDescription || draft.subtitle,
          focusKeywords: draft.focusKeywords,
        },
      };

      if (selectedId === 'new') {
        const res = await adminFetch<{ page: CmsPageRecord }>('/api/admin/pages', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setNotice(`Page "${res.page.title}" created (${res.page.status}).`);
        setDirty(false);
        await loadPages(res.page.id);
        selectPage(res.page);
      } else if (selectedId) {
        const res = await adminFetch<{ page: CmsPageRecord }>(`/api/admin/pages/${selectedId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setNotice(`Page "${res.page.title}" saved (${res.page.status}).`);
        setDirty(false);
        await loadPages(res.page.id);
        selectPage(res.page);
      }
      await refreshCms();
    } catch (err: any) {
      setError(err.message || 'Failed to save page.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePage = async () => {
    if (!selectedId || selectedId === 'new' || draft.isSystem) return;
    if (!window.confirm(`Permanently delete custom page "${draft.title}"?`)) return;
    try {
      await adminFetch(`/api/admin/pages/${selectedId}`, { method: 'DELETE' });
      setNotice('Custom page deleted.');
      setDirty(false);
      await loadPages();
      await refreshCms();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const loadRevisions = async () => {
    if (!selectedId || selectedId === 'new') return;
    const res = await adminFetch<{ revisions: ContentRevisionRecord[] }>(`/api/admin/pages/${selectedId}/revisions`);
    setRevisions(res.revisions || []);
    setShowRevisions(true);
  };

  const restoreRevision = async (revId: number) => {
    if (!selectedId || selectedId === 'new') return;
    if (!window.confirm('Restore this previous page version?')) return;
    const res = await adminFetch<{ page: CmsPageRecord }>(`/api/admin/pages/${selectedId}/restore/${revId}`, {
      method: 'POST',
    });
    setNotice('Revision restored.');
    setShowRevisions(false);
    await loadPages(res.page.id);
    selectPage(res.page);
    await refreshCms();
  };

  const addBlock = (type: PageBlock['sectionType']) => {
    const baseItems =
      type === 'features_grid' || type === 'stats_bar' || type === 'faq' || type === 'gallery'
        ? [{ title: 'Item Title', description: 'Short description here', value: '100+', imageUrl: '' }]
        : undefined;
    const next: PageBlock = {
      clientKey: `blk-${Date.now()}`,
      sectionType: type,
      title: `New ${BLOCK_TYPES.find((b) => b.type === type)?.label || 'Section'}`,
      content: {
        subtitle: '',
        bodyHtml: type === 'rich_text' ? '<p>Add section details here.</p>' : '',
        items: baseItems,
      },
      sortOrder: draft.sections.length + 1,
      isVisible: true,
    };
    setDirty(true);
    setDraft({ ...draft, sections: [...draft.sections, next] });
  };

  const updateBlock = (idx: number, updated: PageBlock) => {
    const next = [...draft.sections];
    next[idx] = updated;
    setDirty(true);
    setDraft({ ...draft, sections: next });
  };

  const moveBlock = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= draft.sections.length) return;
    const next = [...draft.sections];
    [next[idx], next[target]] = [next[target], next[idx]];
    setDirty(true);
    setDraft({ ...draft, sections: next });
  };

  const handleDropBlock = (targetIdx: number) => {
    if (dragIdx === null || dragIdx === targetIdx) return;
    const next = [...draft.sections];
    const [moved] = next.splice(dragIdx, 1);
    next.splice(targetIdx, 0, moved);
    setDragIdx(null);
    setDirty(true);
    setDraft({ ...draft, sections: next });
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
        {/* Left Pages List */}
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 overflow-hidden h-fit">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Website Pages ({pages.length})
            </span>
            <button
              onClick={startNewPage}
              className="px-2.5 py-1 rounded-lg bg-[#0B4F6C] text-white text-[11px] font-bold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Create Page
            </button>
          </div>
          {loading ? (
            <p className="p-4 text-xs text-slate-500">Loading pages...</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[650px] overflow-y-auto">
              {pages.map((pg) => (
                <button
                  key={pg.id}
                  onClick={() => selectPage(pg)}
                  className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 text-xs transition ${
                    selectedId === pg.id
                      ? 'bg-[#0B4F6C]/10 border-l-2 border-[#0B4F6C] dark:border-[#FDB813]'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-white truncate">{pg.title}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {pg.slug} {pg.isSystem ? '• Core' : '• Custom'}
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                      pg.status === 'published'
                        ? 'text-emerald-600 bg-emerald-500/10'
                        : 'text-amber-600 bg-amber-500/10'
                    }`}
                  >
                    {pg.status}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Page Builder Editor */}
        <div className="lg:col-span-8 space-y-5">
          {selectedId === null ? (
            <div className="p-10 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
              Select a page on the left or click "Create Page" to build a new page.
            </div>
          ) : (
            <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-5 text-xs">
              {/* Header Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white font-poppins">
                    {selectedId === 'new' ? 'Create New Website Page' : `Edit Page: ${draft.title}`}
                  </h3>
                  {dirty && <span className="text-[11px] text-amber-500 font-semibold">Unsaved changes</span>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {selectedId !== 'new' && (
                    <>
                      <a
                        href={`${draft.slug}?preview=true`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Preview
                      </a>
                      <button
                        type="button"
                        onClick={loadRevisions}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <History className="w-3.5 h-3.5" /> Revisions
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave('draft')}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave('published')}
                    className="px-4 py-1.5 rounded-lg bg-[#0B4F6C] hover:bg-[#083a50] text-white font-bold flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Publish'}
                  </button>
                  {selectedId !== 'new' && !draft.isSystem && (
                    <button
                      type="button"
                      onClick={handleDeletePage}
                      className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                      title="Delete Custom Page"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {showRevisions && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex items-center justify-between font-bold text-slate-700 dark:text-slate-200">
                    <span>Revision History</span>
                    <button onClick={() => setShowRevisions(false)} className="text-[11px] text-slate-400">
                      Close
                    </button>
                  </div>
                  {revisions.length === 0 ? (
                    <p className="text-slate-400">No revisions recorded yet.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {revisions.map((r) => (
                        <div key={r.id} className="flex items-center justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                          <div>
                            <span className="font-bold">v{r.versionNumber}</span> • {r.changeSummary} ({r.authorName})
                          </div>
                          <button
                            type="button"
                            onClick={() => restoreRevision(r.id)}
                            className="text-[#0B4F6C] dark:text-[#FDB813] font-bold flex items-center gap-1 hover:underline"
                          >
                            <RotateCcw className="w-3 h-3" /> Restore
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Page Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Page Title *</label>
                  <input
                    type="text"
                    value={draft.title}
                    onChange={(e) => {
                      const title = e.target.value;
                      setDirty(true);
                      setDraft({
                        ...draft,
                        title,
                        slug: selectedId === 'new' ? `/${slugify(title)}` : draft.slug,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    URL Slug {draft.slug === '/' ? '(Home Root)' : '(Changing creates automatic 301 redirect)'}
                  </label>
                  <input
                    type="text"
                    disabled={draft.slug === '/'}
                    value={draft.slug}
                    onChange={(e) => {
                      setDirty(true);
                      setDraft({ ...draft, slug: e.target.value });
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Hero Kicker</label>
                  <input
                    type="text"
                    value={draft.heroKicker}
                    onChange={(e) => {
                      setDirty(true);
                      setDraft({ ...draft, heroKicker: e.target.value });
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Subtitle</label>
                  <input
                    type="text"
                    value={draft.subtitle}
                    onChange={(e) => {
                      setDirty(true);
                      setDraft({ ...draft, subtitle: e.target.value });
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Section Blocks Builder */}
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Page Content Sections ({draft.sections.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {BLOCK_TYPES.map((bt) => (
                      <button
                        key={bt.type}
                        type="button"
                        onClick={() => addBlock(bt.type)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-[#0B4F6C] hover:text-white text-[11px] font-semibold transition"
                      >
                        + {bt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {draft.sections.length === 0 ? (
                  <p className="text-slate-400 py-4 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
                    No custom CMS blocks yet. Add a section block above to append or build page content.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {draft.sections.map((blk, idx) => (
                      <div
                        key={blk.id || blk.clientKey || idx}
                        draggable
                        onDragStart={() => setDragIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDropBlock(idx)}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <GripVertical className="w-4 h-4 text-slate-400 cursor-grab" />
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#0B4F6C] text-white">
                              {blk.sectionType}
                            </span>
                            <input
                              type="text"
                              value={blk.title}
                              onChange={(e) => updateBlock(idx, { ...blk, title: e.target.value })}
                              placeholder="Section heading"
                              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="flex items-center gap-1">
                            <button type="button" onClick={() => moveBlock(idx, -1)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800">
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button type="button" onClick={() => moveBlock(idx, 1)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800">
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => updateBlock(idx, { ...blk, isVisible: !blk.isVisible })}
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
                              title="Show/Hide Section"
                            >
                              {blk.isVisible ? <Eye className="w-3.5 h-3.5 text-emerald-500" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDirty(true);
                                setDraft({ ...draft, sections: draft.sections.filter((_, i) => i !== idx) });
                              }}
                              className="p-1 rounded text-red-500 hover:bg-red-500/10"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {blk.sectionType === 'rich_text' ? (
                          <RichTextEditor
                            value={blk.content.bodyHtml || ''}
                            onChange={(html) => updateBlock(idx, { ...blk, content: { ...blk.content, bodyHtml: html } })}
                            onOpenMediaPicker={(cb) => setMediaCallback(() => cb)}
                          />
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input
                              type="text"
                              value={blk.content.subtitle || ''}
                              onChange={(e) => updateBlock(idx, { ...blk, content: { ...blk.content, subtitle: e.target.value } })}
                              placeholder="Subtitle / description"
                              className="px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                            />
                            {(blk.sectionType === 'hero' || blk.sectionType === 'image_banner') && (
                              <div className="flex gap-1.5">
                                <input
                                  type="text"
                                  value={blk.content.imageUrl || ''}
                                  onChange={(e) => updateBlock(idx, { ...blk, content: { ...blk.content, imageUrl: e.target.value } })}
                                  placeholder="Image URL"
                                  className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMediaCallback(() => (url: string) =>
                                      updateBlock(idx, { ...blk, content: { ...blk.content, imageUrl: url } })
                                    )
                                  }
                                  className="px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-1"
                                >
                                  <ImageIcon className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                            {blk.sectionType === 'video' && (
                              <input
                                type="text"
                                value={blk.content.videoUrl || ''}
                                onChange={(e) => updateBlock(idx, { ...blk, content: { ...blk.content, videoUrl: e.target.value } })}
                                placeholder="YouTube/Vimeo or /uploads/*.mp4 URL"
                                className="px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                              />
                            )}
                            {(blk.sectionType === 'hero' || blk.sectionType === 'cta_banner' || blk.sectionType === 'image_banner') && (
                              <>
                                <input
                                  type="text"
                                  value={blk.content.buttonText || ''}
                                  onChange={(e) => updateBlock(idx, { ...blk, content: { ...blk.content, buttonText: e.target.value } })}
                                  placeholder="Primary Button Text"
                                  className="px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                                />
                                <input
                                  type="text"
                                  value={blk.content.buttonUrl || ''}
                                  onChange={(e) => updateBlock(idx, { ...blk, content: { ...blk.content, buttonUrl: e.target.value } })}
                                  placeholder="Button URL (e.g. /contact)"
                                  className="px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                                />
                              </>
                            )}
                          </div>
                        )}

                        {['features_grid', 'stats_bar', 'faq', 'gallery'].includes(blk.sectionType) && (
                          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                            {(blk.content.items || []).map((item, iIdx) => (
                              <div key={iIdx} className="grid grid-cols-12 gap-2 items-center">
                                <input
                                  type="text"
                                  value={item.title}
                                  onChange={(e) => {
                                    const nextItems = [...(blk.content.items || [])];
                                    nextItems[iIdx] = { ...item, title: e.target.value };
                                    updateBlock(idx, { ...blk, content: { ...blk.content, items: nextItems } });
                                  }}
                                  placeholder="Title / Question"
                                  className="col-span-4 px-2 py-1.5 rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                                />
                                <input
                                  type="text"
                                  value={blk.sectionType === 'gallery' ? item.imageUrl || '' : blk.sectionType === 'stats_bar' ? item.value || '' : item.description}
                                  onChange={(e) => {
                                    const nextItems = [...(blk.content.items || [])];
                                    nextItems[iIdx] =
                                      blk.sectionType === 'gallery'
                                        ? { ...item, imageUrl: e.target.value }
                                        : blk.sectionType === 'stats_bar'
                                          ? { ...item, value: e.target.value }
                                          : { ...item, description: e.target.value };
                                    updateBlock(idx, { ...blk, content: { ...blk.content, items: nextItems } });
                                  }}
                                  placeholder={blk.sectionType === 'gallery' ? 'Image URL' : blk.sectionType === 'stats_bar' ? 'Stat Value (e.g. 100 MW)' : 'Description / Answer'}
                                  className="col-span-6 px-2 py-1.5 rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextItems = (blk.content.items || []).filter((_, k) => k !== iIdx);
                                    updateBlock(idx, { ...blk, content: { ...blk.content, items: nextItems } });
                                  }}
                                  className="col-span-2 text-red-500 flex justify-center"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() => {
                                const nextItems = [...(blk.content.items || []), { title: 'New Item', description: '', value: '' }];
                                updateBlock(idx, { ...blk, content: { ...blk.content, items: nextItems } });
                              }}
                              className="text-[11px] font-bold text-[#0B4F6C] dark:text-[#FDB813] hover:underline"
                            >
                              + Add Item
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Page SEO Metadata */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <h4 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Page SEO Metadata
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">SEO Title</label>
                    <input
                      type="text"
                      value={draft.seoTitle}
                      onChange={(e) => setDraft({ ...draft, seoTitle: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Focus Keywords</label>
                    <input
                      type="text"
                      value={draft.focusKeywords}
                      onChange={(e) => setDraft({ ...draft, focusKeywords: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Meta Description</label>
                  <textarea
                    rows={2}
                    value={draft.metaDescription}
                    onChange={(e) => setDraft({ ...draft, metaDescription: e.target.value })}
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
