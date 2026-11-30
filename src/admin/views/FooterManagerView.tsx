import React, { useEffect, useState } from 'react';
import { Plus, Save, Trash2, ArrowUp, ArrowDown, Image as ImageIcon } from 'lucide-react';
import { adminFetch } from '../api';
import type { FooterConfig, FooterSectionColumn } from '../../types/cms';
import { useCMS } from '../../context/CMSContext';
import { MediaPickerModal } from '../components/MediaPickerModal';

export const FooterManagerView: React.FC = () => {
  const { refreshCms } = useCMS();
  const [footer, setFooter] = useState<FooterConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    adminFetch<{ footer: FooterConfig }>('/api/admin/footer')
      .then((res) => setFooter(res.footer))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    if (!footer) return;
    setSaving(true);
    setNotice('');
    setError('');
    try {
      await adminFetch('/api/admin/footer', {
        method: 'PUT',
        body: JSON.stringify({ footer }),
      });
      await refreshCms();
      setNotice('Footer configuration saved and updated live on website.');
    } catch (err: any) {
      setError(err.message || 'Failed to save footer configuration.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !footer) {
    return <div className="p-8 text-xs text-slate-500">Loading footer settings...</div>;
  }

  const updateSection = (idx: number, updated: FooterSectionColumn) => {
    const next = [...footer.sections];
    next[idx] = updated;
    setFooter({ ...footer, sections: next });
  };

  const moveSection = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= footer.sections.length) return;
    const next = [...footer.sections];
    [next[idx], next[target]] = [next[target], next[idx]];
    setFooter({ ...footer, sections: next });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white font-poppins">Footer Customization</h2>
          <p className="text-xs text-slate-500">Manage footer brand intro, logo, columns, quick links, CTA, and newsletter.</p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-[#0B4F6C] hover:bg-[#083a50] text-white text-xs font-bold flex items-center gap-2 transition disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Publish Footer Changes'}</span>
        </button>
      </div>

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

      {/* Brand & General Footer Info */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
          <h3 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Company Intro & Badges
          </h3>
          <div>
            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Footer Logo URL</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={footer.footerLogoUrl}
                onChange={(e) => setFooter({ ...footer, footerLogoUrl: e.target.value })}
                className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-1 font-bold"
              >
                <ImageIcon className="w-3.5 h-3.5" /> Pick
              </button>
            </div>
          </div>
          <div>
            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Company Intro Text</label>
            <textarea
              rows={3}
              value={footer.companyIntro}
              onChange={(e) => setFooter({ ...footer, companyIntro: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">CREDA Badge</label>
              <input
                type="text"
                value={footer.badgeText}
                onChange={(e) => setFooter({ ...footer, badgeText: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">ISO Certification Text</label>
              <input
                type="text"
                value={footer.isoText}
                onChange={(e) => setFooter({ ...footer, isoText: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
          <h3 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Newsletter, Footer CTA & Legal Credits
          </h3>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={footer.newsletterEnabled}
              onChange={(e) => setFooter({ ...footer, newsletterEnabled: e.target.checked })}
            />
            <span className="font-semibold text-slate-700 dark:text-slate-200">Show Newsletter Subscription Form</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Newsletter Heading</label>
              <input
                type="text"
                value={footer.newsletterTitle}
                onChange={(e) => setFooter({ ...footer, newsletterTitle: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Footer CTA Label</label>
              <input
                type="text"
                value={footer.ctaButtonText}
                onChange={(e) => setFooter({ ...footer, ctaButtonText: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Copyright Text</label>
            <input
              type="text"
              value={footer.copyrightText}
              onChange={(e) => setFooter({ ...footer, copyrightText: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Privacy Label</label>
              <input
                type="text"
                value={footer.privacyLabel}
                onChange={(e) => setFooter({ ...footer, privacyLabel: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Terms Label</label>
              <input
                type="text"
                value={footer.termsLabel}
                onChange={(e) => setFooter({ ...footer, termsLabel: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Footer Columns Editor */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Footer Link Columns
          </h3>
          <button
            type="button"
            onClick={() =>
              setFooter({
                ...footer,
                sections: [
                  ...footer.sections,
                  { id: `sec-${Date.now()}`, title: 'New Footer Section', accentColor: '#FDB813', links: [] },
                ],
              })
            }
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add Section
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {footer.sections.map((sec, sIdx) => (
            <div key={sec.id} className="p-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={sec.title}
                  onChange={(e) => updateSection(sIdx, { ...sec, title: e.target.value })}
                  className="font-bold text-sm bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 flex-1 text-slate-900 dark:text-white"
                />
                <button onClick={() => moveSection(sIdx, -1)} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => moveSection(sIdx, 1)} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    const next = footer.sections.filter((_, i) => i !== sIdx);
                    setFooter({ ...footer, sections: next });
                  }}
                  className="p-1.5 rounded text-red-500 hover:bg-red-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-2">
                {sec.links.map((lnk, lIdx) => (
                  <div key={lnk.id} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={lnk.label}
                      onChange={(e) => {
                        const nextLinks = [...sec.links];
                        nextLinks[lIdx] = { ...lnk, label: e.target.value };
                        updateSection(sIdx, { ...sec, links: nextLinks });
                      }}
                      placeholder="Label"
                      className="col-span-5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={lnk.url}
                      onChange={(e) => {
                        const nextLinks = [...sec.links];
                        nextLinks[lIdx] = { ...lnk, url: e.target.value };
                        updateSection(sIdx, { ...sec, links: nextLinks });
                      }}
                      placeholder="/path or https://..."
                      className="col-span-5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const nextLinks = sec.links.filter((_, i) => i !== lIdx);
                        updateSection(sIdx, { ...sec, links: nextLinks });
                      }}
                      className="col-span-2 p-1.5 rounded text-red-500 hover:bg-red-500/10 flex justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    updateSection(sIdx, {
                      ...sec,
                      links: [...sec.links, { id: `lnk-${Date.now()}`, label: 'New Link', url: '/', target: '_self' }],
                    })
                  }
                  className="text-xs font-bold text-[#0B4F6C] dark:text-[#FDB813] hover:underline flex items-center gap-1 pt-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Link to "{sec.title}"
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <MediaPickerModal
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        acceptType="image"
        onSelect={(url) => setFooter({ ...footer, footerLogoUrl: url })}
      />
    </div>
  );
};
