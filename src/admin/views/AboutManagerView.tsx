import React, { useEffect, useState } from 'react';
import { Plus, Save, Trash2, Image as ImageIcon } from 'lucide-react';
import { adminFetch } from '../api';
import type { AboutContentConfig } from '../../types/cms';
import { useCMS } from '../../context/CMSContext';
import { MediaPickerModal } from '../components/MediaPickerModal';

export const AboutManagerView: React.FC = () => {
  const { refreshCms } = useCMS();
  const [about, setAbout] = useState<AboutContentConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [mediaTargetIdx, setMediaTargetIdx] = useState<number | null>(null);

  useEffect(() => {
    adminFetch<{ about: AboutContentConfig }>('/api/admin/about')
      .then((res) => setAbout(res.about))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    if (!about) return;
    setSaving(true);
    setNotice('');
    setError('');
    try {
      await adminFetch('/api/admin/about', {
        method: 'PUT',
        body: JSON.stringify({ about }),
      });
      await refreshCms();
      setNotice('About Us & leadership content updated live.');
    } catch (err: any) {
      setError(err.message || 'Failed to save About Us content.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !about) {
    return <div className="p-8 text-xs text-slate-500">Loading About Us content...</div>;
  }

  return (
    <div className="space-y-6 text-xs">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white font-poppins">About Us & Company Profile</h2>
          <p className="text-xs text-slate-500">Edit story, mission, vision, milestones, directors, statistics, certifications & awards.</p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-[#0B4F6C] hover:bg-[#083a50] text-white font-bold flex items-center gap-2"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Publish About Us Changes'}</span>
        </button>
      </div>

      {notice && <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-semibold">{notice}</div>}
      {error && <div className="px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 font-semibold">{error}</div>}

      {/* Hero & Story */}
      <div className="p-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-4">
        <h3 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">Company Intro, Story, Mission & Vision</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold mb-1">Hero Title</label>
            <input type="text" value={about.heroTitle} onChange={(e) => setAbout({ ...about, heroTitle: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Hero Kicker</label>
            <input type="text" value={about.heroKicker} onChange={(e) => setAbout({ ...about, heroKicker: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700" />
          </div>
        </div>
        <div>
          <label className="block font-semibold mb-1">Company Overview</label>
          <textarea rows={3} value={about.companyIntroBody} onChange={(e) => setAbout({ ...about, companyIntroBody: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700" />
        </div>
        <div>
          <label className="block font-semibold mb-1">Our Beginnings / Story</label>
          <textarea rows={3} value={about.storyBody} onChange={(e) => setAbout({ ...about, storyBody: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold mb-1">Our Mission</label>
            <textarea rows={2} value={about.missionBody} onChange={(e) => setAbout({ ...about, missionBody: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Our Vision</label>
            <textarea rows={2} value={about.visionBody} onChange={(e) => setAbout({ ...about, visionBody: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700" />
          </div>
        </div>
      </div>

      {/* Leadership & Team Members */}
      <div className="p-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">Leadership & Directors</h3>
          <button
            type="button"
            onClick={() =>
              setAbout({
                ...about,
                teamMembers: [
                  ...about.teamMembers,
                  { id: `dir-${Date.now()}`, name: 'New Leader', role: 'Director', experience: '', photoUrl: '' },
                ],
              })
            }
            className="px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-bold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add Team Member
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {about.teamMembers.map((tm, idx) => (
            <div key={tm.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex justify-between items-center">
                <span className="font-bold">Director #{idx + 1}</span>
                <button
                  type="button"
                  onClick={() => setAbout({ ...about, teamMembers: about.teamMembers.filter((_, i) => i !== idx) })}
                  className="text-red-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                value={tm.name}
                onChange={(e) => {
                  const next = [...about.teamMembers];
                  next[idx] = { ...tm, name: e.target.value };
                  setAbout({ ...about, teamMembers: next });
                }}
                placeholder="Name"
                className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-bold"
              />
              <input
                type="text"
                value={tm.role}
                onChange={(e) => {
                  const next = [...about.teamMembers];
                  next[idx] = { ...tm, role: e.target.value };
                  setAbout({ ...about, teamMembers: next });
                }}
                placeholder="Role"
                className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={tm.photoUrl}
                  onChange={(e) => {
                    const next = [...about.teamMembers];
                    next[idx] = { ...tm, photoUrl: e.target.value };
                    setAbout({ ...about, teamMembers: next });
                  }}
                  placeholder="Photo URL (blank uses built-in asset)"
                  className="flex-1 px-2.5 py-1.5 rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                />
                <button
                  type="button"
                  onClick={() => setMediaTargetIdx(idx)}
                  className="px-2 rounded border border-slate-300 dark:border-slate-700"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                </button>
              </div>
              <textarea
                rows={4}
                value={tm.experience}
                onChange={(e) => {
                  const next = [...about.teamMembers];
                  next[idx] = { ...tm, experience: e.target.value };
                  setAbout({ ...about, teamMembers: next });
                }}
                placeholder="Bio & experience"
                className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Stats & Milestones */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">Key Statistics</h3>
            <button
              type="button"
              onClick={() => setAbout({ ...about, stats: [...about.stats, { value: '10+', label: 'New Stat', sublabel: '' }] })}
              className="text-[#0B4F6C] dark:text-[#FDB813] font-bold"
            >
              + Add Stat
            </button>
          </div>
          {about.stats.map((st, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <input
                type="text"
                value={st.value}
                onChange={(e) => {
                  const next = [...about.stats];
                  next[idx] = { ...st, value: e.target.value };
                  setAbout({ ...about, stats: next });
                }}
                className="col-span-3 px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
              />
              <input
                type="text"
                value={st.label}
                onChange={(e) => {
                  const next = [...about.stats];
                  next[idx] = { ...st, label: e.target.value };
                  setAbout({ ...about, stats: next });
                }}
                className="col-span-4 px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
              <input
                type="text"
                value={st.sublabel}
                onChange={(e) => {
                  const next = [...about.stats];
                  next[idx] = { ...st, sublabel: e.target.value };
                  setAbout({ ...about, stats: next });
                }}
                className="col-span-4 px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
              <button
                type="button"
                onClick={() => setAbout({ ...about, stats: about.stats.filter((_, i) => i !== idx) })}
                className="col-span-1 text-red-500 flex justify-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">Company Milestones</h3>
            <button
              type="button"
              onClick={() => setAbout({ ...about, milestones: [...about.milestones, { year: '2026', title: 'New Milestone', description: '' }] })}
              className="text-[#0B4F6C] dark:text-[#FDB813] font-bold"
            >
              + Add Milestone
            </button>
          </div>
          {about.milestones.map((ms, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <input
                type="text"
                value={ms.year}
                onChange={(e) => {
                  const next = [...about.milestones];
                  next[idx] = { ...ms, year: e.target.value };
                  setAbout({ ...about, milestones: next });
                }}
                className="col-span-2 px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
              />
              <input
                type="text"
                value={ms.title}
                onChange={(e) => {
                  const next = [...about.milestones];
                  next[idx] = { ...ms, title: e.target.value };
                  setAbout({ ...about, milestones: next });
                }}
                className="col-span-4 px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
              <input
                type="text"
                value={ms.description}
                onChange={(e) => {
                  const next = [...about.milestones];
                  next[idx] = { ...ms, description: e.target.value };
                  setAbout({ ...about, milestones: next });
                }}
                className="col-span-5 px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
              <button
                type="button"
                onClick={() => setAbout({ ...about, milestones: about.milestones.filter((_, i) => i !== idx) })}
                className="col-span-1 text-red-500 flex justify-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <MediaPickerModal
        isOpen={mediaTargetIdx !== null}
        onClose={() => setMediaTargetIdx(null)}
        acceptType="image"
        onSelect={(url) => {
          if (mediaTargetIdx !== null) {
            const next = [...about.teamMembers];
            next[mediaTargetIdx] = { ...next[mediaTargetIdx], photoUrl: url };
            setAbout({ ...about, teamMembers: next });
          }
          setMediaTargetIdx(null);
        }}
      />
    </div>
  );
};
