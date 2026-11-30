import React, { useEffect, useState } from 'react';
import { X, Upload, Search, CheckCircle2, Image as ImageIcon, Film } from 'lucide-react';
import { adminFetch, optimizeImageForUpload } from '../api';
import type { MediaFileRecord } from '../../types/cms';

interface MediaPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (url: string, altText?: string) => void;
  acceptType?: 'all' | 'image' | 'video';
}

export const MediaPickerModal: React.FC<MediaPickerModalProps> = ({
  isOpen,
  onClose,
  onSelect,
  acceptType = 'all',
}) => {
  const [files, setFiles] = useState<MediaFileRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  const loadFiles = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (acceptType !== 'all') q.set('type', acceptType);
      if (search.trim()) q.set('q', search.trim());
      const res = await adminFetch<{ files: MediaFileRecord[] }>(`/api/admin/media?${q.toString()}`);
      setFiles(res.files || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load media files.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadFiles();
    }
  }, [isOpen, acceptType]);

  if (!isOpen) return null;

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const opt = await optimizeImageForUpload(file);
      const fd = new FormData();
      fd.append('file', file);
      if (opt.webpBlob) {
        fd.append('webp', opt.webpBlob, 'optimized.webp');
      }
      if (opt.width) fd.append('width', String(opt.width));
      if (opt.height) fd.append('height', String(opt.height));
      fd.append('altText', file.name.replace(/\.[^.]+$/, ''));

      const res = await adminFetch<{ file: MediaFileRecord }>('/api/admin/media/upload', {
        method: 'POST',
        body: fd,
      });
      await loadFiles();
      onSelect(res.file.webpUrl || res.file.url, res.file.altText);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const filtered = files.filter((f) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      f.originalName.toLowerCase().includes(q) ||
      f.title.toLowerCase().includes(q) ||
      f.altText.toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white font-poppins">
              Select Media from Library
            </h3>
            <p className="text-xs text-slate-500">Pick an existing asset or upload a new WebP-optimized image/video.</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/40">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search uploaded files..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-none"
            />
          </div>
          <label className="px-4 py-2 rounded-lg bg-[#0B4F6C] hover:bg-[#083c53] text-white text-xs font-bold flex items-center gap-2 cursor-pointer shrink-0 transition">
            <Upload className="w-3.5 h-3.5" />
            <span>{uploading ? 'Uploading...' : 'Upload New File'}</span>
            <input
              type="file"
              accept={acceptType === 'video' ? 'video/*' : acceptType === 'image' ? 'image/*' : 'image/*,video/*'}
              onChange={handleUpload}
              disabled={uploading}
              className="hidden"
            />
          </label>
        </div>

        {error && (
          <div className="mx-6 mt-3 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-500">
            {error}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <p className="text-xs text-slate-500 text-center py-12">Loading media library...</p>
          ) : filtered.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-12">No media files match your filter.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect(item.webpUrl || item.url, item.altText || item.title);
                    onClose();
                  }}
                  className="group text-left rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-900 hover:border-[#0B4F6C] dark:hover:border-[#FDB813] transition"
                >
                  <div className="aspect-[4/3] bg-slate-200 dark:bg-slate-800 relative overflow-hidden flex items-center justify-center">
                    {item.mediaType === 'video' ? (
                      <Film className="w-8 h-8 text-slate-400" />
                    ) : (
                      <img
                        src={item.webpUrl || item.url}
                        alt={item.altText}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                      />
                    )}
                    <span className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 bg-[#0B4F6C] text-white p-1 rounded-md transition">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div className="p-2.5 space-y-0.5">
                    <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                      {item.title || item.originalName}
                    </p>
                    <p className="text-[10px] text-slate-400 flex items-center justify-between">
                      <span>{item.width && item.height ? `${item.width}x${item.height}` : item.mediaType}</span>
                      <span>{Math.round(item.fileSize / 1024)} KB</span>
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
