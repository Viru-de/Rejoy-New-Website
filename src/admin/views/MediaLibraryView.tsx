import React, { useEffect, useState } from 'react';
import {
  FolderPlus,
  Search,
  Upload,
  Trash2,
  RefreshCw,
  Save,
  Film,
  Copy,
  CheckCircle2,
} from 'lucide-react';
import { adminFetch, optimizeImageForUpload } from '../api';
import type { MediaFileRecord, MediaFolderRecord } from '../../types/cms';

export const MediaLibraryView: React.FC = () => {
  const [files, setFiles] = useState<MediaFileRecord[]>([]);
  const [folders, setFolders] = useState<MediaFolderRecord[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<number | null>(null);
  const [typeFilter, setTypeFilter] = useState<'all' | 'image' | 'video'>('all');
  const [search, setSearch] = useState('');
  const [selectedFile, setSelectedFile] = useState<MediaFileRecord | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const loadAll = async () => {
    try {
      const [mRes, fRes] = await Promise.all([
        adminFetch<{ files: MediaFileRecord[] }>('/api/admin/media'),
        adminFetch<{ folders: MediaFolderRecord[] }>('/api/admin/media/folders'),
      ]);
      setFiles(mRes.files || []);
      setFolders(fRes.folders || []);
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    setNotice('');
    try {
      const opt = await optimizeImageForUpload(file);
      const fd = new FormData();
      fd.append('file', file);
      if (opt.webpBlob) fd.append('webp', opt.webpBlob, 'optimized.webp');
      if (opt.width) fd.append('width', String(opt.width));
      if (opt.height) fd.append('height', String(opt.height));
      if (selectedFolder) fd.append('folderId', String(selectedFolder));
      fd.append('altText', file.name.replace(/\.[^.]+$/, ''));

      const res = await adminFetch<{ file: MediaFileRecord }>('/api/admin/media/upload', {
        method: 'POST',
        body: fd,
      });
      setNotice(`Uploaded "${res.file.originalName}"${res.file.webpUrl ? ' (+ WebP optimized)' : ''}.`);
      await loadAll();
      setSelectedFile(res.file);
    } catch (err: any) {
      setError(err.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleReplaceInPlace = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedFile) return;
    setUploading(true);
    setError('');
    setNotice('');
    try {
      const opt = await optimizeImageForUpload(file);
      const fd = new FormData();
      fd.append('file', file);
      if (opt.width) fd.append('width', String(opt.width));
      if (opt.height) fd.append('height', String(opt.height));

      await adminFetch(`/api/admin/media/${selectedFile.id}/replace`, {
        method: 'POST',
        body: fd,
      });
      setNotice(`Replaced "${selectedFile.originalName}" in-place while preserving its URL.`);
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to replace file.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveMeta = async () => {
    if (!selectedFile) return;
    try {
      await adminFetch(`/api/admin/media/${selectedFile.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: selectedFile.title,
          altText: selectedFile.altText,
          description: selectedFile.description,
          originalName: selectedFile.originalName,
          folderId: selectedFile.folderId,
        }),
      });
      setNotice('Media metadata saved.');
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDelete = async (file: MediaFileRecord) => {
    if (!window.confirm(`Delete "${file.originalName}" from media library?`)) return;
    try {
      await adminFetch(`/api/admin/media/${file.id}`, { method: 'DELETE' });
      setNotice(`Deleted "${file.originalName}".`);
      if (selectedFile?.id === file.id) setSelectedFile(null);
      await loadAll();
    } catch (err: any) {
      if (err.status === 409) {
        if (window.confirm(`${err.message}\n\nForce delete anyway?`)) {
          await adminFetch(`/api/admin/media/${file.id}?force=true`, { method: 'DELETE' });
          setNotice(`Force deleted "${file.originalName}".`);
          if (selectedFile?.id === file.id) setSelectedFile(null);
          await loadAll();
        }
      } else {
        setError(err.message);
      }
    }
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    try {
      await adminFetch('/api/admin/media/folders', {
        method: 'POST',
        body: JSON.stringify({ name: newFolderName.trim() }),
      });
      setNewFolderName('');
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const filtered = files.filter((f) => {
    if (selectedFolder && f.folderId !== selectedFolder) return false;
    if (typeFilter !== 'all' && f.mediaType !== typeFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      f.originalName.toLowerCase().includes(q) ||
      f.title.toLowerCase().includes(q) ||
      f.altText.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white font-poppins">Media Library</h2>
          <p className="text-xs text-slate-500">Upload images (with automatic WebP conversion) and videos, manage folders, alt tags & in-place replacements.</p>
        </div>
        <label className="px-4 py-2 rounded-lg bg-[#0B4F6C] hover:bg-[#083a50] text-white font-bold flex items-center gap-2 cursor-pointer transition">
          <Upload className="w-4 h-4" />
          <span>{uploading ? 'Uploading...' : 'Upload Image / Video'}</span>
          <input type="file" accept="image/*,video/*" onChange={handleUpload} disabled={uploading} className="hidden" />
        </label>
      </div>

      {notice && <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-semibold">{notice}</div>}
      {error && <div className="px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 font-semibold">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Folders & Filters */}
        <div className="lg:col-span-3 space-y-4">
          <div className="p-4 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">Folders</h3>
            <div className="space-y-1">
              <button
                onClick={() => setSelectedFolder(null)}
                className={`w-full text-left px-3 py-2 rounded-lg font-semibold ${
                  selectedFolder === null ? 'bg-[#0B4F6C] text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                All Media ({files.length})
              </button>
              {folders.map((fld) => (
                <button
                  key={fld.id}
                  onClick={() => setSelectedFolder(fld.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg font-semibold ${
                    selectedFolder === fld.id ? 'bg-[#0B4F6C] text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {fld.name}
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex gap-1.5">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="New folder"
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
              <button
                type="button"
                onClick={handleCreateFolder}
                className="px-2.5 rounded-lg bg-slate-200 dark:bg-slate-800 font-bold flex items-center"
                title="Create Folder"
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Media Grid */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search filename, alt text, title..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800"
              />
            </div>
            {(['all', 'image', 'video'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-2 rounded-lg font-bold uppercase text-[11px] ${
                  typeFilter === t
                    ? 'bg-[#0B4F6C] text-white'
                    : 'bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {filtered.map((item) => (
              <div
                key={item.id}
                onClick={() => setSelectedFile(item)}
                className={`cursor-pointer rounded-xl overflow-hidden border bg-white dark:bg-[#0B132B] transition ${
                  selectedFile?.id === item.id
                    ? 'border-[#FDB813] ring-2 ring-[#FDB813]/40'
                    : 'border-slate-200 dark:border-slate-800 hover:border-[#0B4F6C]'
                }`}
              >
                <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-900 flex items-center justify-center overflow-hidden">
                  {item.mediaType === 'video' ? (
                    <Film className="w-8 h-8 text-slate-400" />
                  ) : (
                    <img
                      src={item.webpUrl || item.url}
                      alt={item.altText}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="p-2.5 space-y-0.5">
                  <div className="font-bold text-slate-900 dark:text-white truncate">{item.originalName}</div>
                  <div className="text-[10px] text-slate-400 flex justify-between">
                    <span>{item.width && item.height ? `${item.width}x${item.height}` : item.mediaType}</span>
                    <span>{Math.round(item.fileSize / 1024)} KB</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* File Inspector */}
        <div className="lg:col-span-3">
          {selectedFile ? (
            <div className="p-4 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">File Inspector</h3>

              {selectedFile.mediaType === 'image' ? (
                <img
                  src={selectedFile.webpUrl || selectedFile.url}
                  alt={selectedFile.altText}
                  referrerPolicy="no-referrer"
                  className="w-full h-36 object-contain bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800"
                />
              ) : (
                <video src={selectedFile.url} controls className="w-full h-36 rounded-lg bg-black" />
              )}

              <div className="text-[11px] text-slate-500 space-y-1">
                <div>Size: <strong className="text-slate-800 dark:text-slate-200">{Math.round(selectedFile.fileSize / 1024)} KB</strong></div>
                {selectedFile.width && (
                  <div>Dimensions: <strong className="text-slate-800 dark:text-slate-200">{selectedFile.width} × {selectedFile.height} px</strong></div>
                )}
                {selectedFile.webpUrl && (
                  <div className="text-emerald-600 font-semibold">WebP Optimized Variant Available</div>
                )}
              </div>

              <div className="flex gap-1.5 items-center">
                <input
                  type="text"
                  readOnly
                  value={selectedFile.webpUrl || selectedFile.url}
                  className="flex-1 px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(selectedFile.webpUrl || selectedFile.url);
                    setCopiedUrl(true);
                    setTimeout(() => setCopiedUrl(false), 2000);
                  }}
                  className="p-1.5 rounded border border-slate-300 dark:border-slate-700"
                  title="Copy URL"
                >
                  {copiedUrl ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>

              <div>
                <label className="block font-semibold mb-1">Filename</label>
                <input
                  type="text"
                  value={selectedFile.originalName}
                  onChange={(e) => setSelectedFile({ ...selectedFile, originalName: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Title</label>
                <input
                  type="text"
                  value={selectedFile.title}
                  onChange={(e) => setSelectedFile({ ...selectedFile, title: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Alt Text (SEO)</label>
                <input
                  type="text"
                  value={selectedFile.altText}
                  onChange={(e) => setSelectedFile({ ...selectedFile, altText: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={selectedFile.description}
                  onChange={(e) => setSelectedFile({ ...selectedFile, description: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={handleSaveMeta}
                  className="w-full py-2 rounded-lg bg-[#0B4F6C] text-white font-bold flex items-center justify-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" /> Save Metadata
                </button>
                {selectedFile.url.startsWith('/uploads/') && (
                  <label className="w-full py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                    <RefreshCw className="w-3.5 h-3.5" /> Replace File In-Place
                    <input type="file" accept="image/*,video/*" onChange={handleReplaceInPlace} className="hidden" />
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(selectedFile)}
                  className="w-full py-2 rounded-lg bg-red-500/10 text-red-500 font-bold flex items-center justify-center gap-1.5 hover:bg-red-500/20"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete File
                </button>
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 text-center text-slate-400">
              Select any image or video to inspect dimensions, edit alt text, replace in-place, or copy URL.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
