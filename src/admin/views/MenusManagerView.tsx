import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  GripVertical,
  Plus,
  Save,
  Trash2,
  ExternalLink,
  Edit3,
} from 'lucide-react';
import { adminFetch } from '../api';
import type { MenuItemRecord } from '../../types/cms';
import { useCMS } from '../../context/CMSContext';

export const MenusManagerView: React.FC = () => {
  const { refreshCms } = useCMS();
  const [items, setItems] = useState<MenuItemRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [draggedId, setDraggedId] = useState<number | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({
    label: '',
    url: '/',
    parentId: '',
    pageKey: '',
    target: '_self' as '_self' | '_blank',
    itemType: 'link' as 'link' | 'dropdown' | 'cta',
    styleVariant: 'default',
    isEnabled: true,
  });

  const loadMenus = async () => {
    setLoading(true);
    try {
      const res = await adminFetch<{ items: MenuItemRecord[] }>('/api/admin/menus');
      setItems(res.items || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMenus();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setForm({
      label: '',
      url: '/',
      parentId: '',
      pageKey: '',
      target: '_self',
      itemType: 'link',
      styleVariant: 'default',
      isEnabled: true,
    });
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const payload = {
        ...form,
        parentId: form.parentId ? Number(form.parentId) : null,
        pageKey: form.pageKey || null,
      };
      if (editingId) {
        const res = await adminFetch<{ items: MenuItemRecord[] }>(`/api/admin/menus/items/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setItems(res.items);
        setNotice('Menu item updated and published live.');
      } else {
        const res = await adminFetch<{ items: MenuItemRecord[] }>('/api/admin/menus/items', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setItems(res.items);
        setNotice('Menu item added to live header.');
      }
      resetForm();
      await refreshCms();
    } catch (err: any) {
      setError(err.message || 'Failed to save menu item.');
    }
  };

  const handleToggleEnabled = async (item: MenuItemRecord) => {
    try {
      const res = await adminFetch<{ items: MenuItemRecord[] }>(`/api/admin/menus/items/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isEnabled: !item.isEnabled }),
      });
      setItems(res.items);
      await refreshCms();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDelete = async (item: MenuItemRecord) => {
    if (!window.confirm(`Delete menu item "${item.label}"?`)) return;
    try {
      const res = await adminFetch<{ items: MenuItemRecord[] }>(`/api/admin/menus/items/${item.id}`, {
        method: 'DELETE',
      });
      setItems(res.items);
      setNotice(`Removed "${item.label}".`);
      await refreshCms();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const saveOrder = async (newTopLevel: MenuItemRecord[]) => {
    const flatUpdates: Array<{ id: number; parentId: number | null; sortOrder: number }> = [];
    newTopLevel.forEach((item, idx) => {
      flatUpdates.push({ id: item.id, parentId: null, sortOrder: idx + 1 });
      (item.children || []).forEach((ch, cIdx) => {
        flatUpdates.push({ id: ch.id, parentId: item.id, sortOrder: cIdx + 1 });
      });
    });
    setItems(newTopLevel);
    try {
      const res = await adminFetch<{ items: MenuItemRecord[] }>('/api/admin/menus/reorder', {
        method: 'PUT',
        body: JSON.stringify({ items: flatUpdates }),
      });
      setItems(res.items);
      setNotice('Menu order saved live.');
      await refreshCms();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const moveTopItem = (index: number, delta: -1 | 1) => {
    const next = [...items];
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= next.length) return;
    [next[index], next[targetIdx]] = [next[targetIdx], next[index]];
    saveOrder(next);
  };

  const handleDropOn = (targetId: number) => {
    if (draggedId === null || draggedId === targetId) return;
    const next = [...items];
    const fromIdx = next.findIndex((x) => x.id === draggedId);
    const toIdx = next.findIndex((x) => x.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setDraggedId(null);
    saveOrder(next);
  };

  return (
    <div className="space-y-6">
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

      {/* Live Preview Bar */}
      <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-sm space-y-2">
        <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider">
          <span>Desktop Header Preview</span>
          <a href="/" target="_blank" rel="noopener noreferrer" className="text-[#0B4F6C] flex items-center gap-1 hover:underline">
            Open Live Site <ExternalLink className="w-3 h-3" />
          </a>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1 text-slate-800">
          {items.filter((i) => i.isEnabled && i.itemType !== 'cta').map((i) => (
            <span key={i.id} className="px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-semibold">
              {i.label}
              {i.children && i.children.length > 0 ? ` (${i.children.length})` : ''}
            </span>
          ))}
          <div className="ml-auto flex items-center gap-2">
            {items.filter((i) => i.isEnabled && i.itemType === 'cta').map((cta) => (
              <span
                key={cta.id}
                className={`px-3 py-1 rounded-lg text-xs font-bold ${
                  cta.styleVariant === 'whatsapp'
                    ? 'bg-emerald-600 text-white'
                    : cta.styleVariant === 'outline'
                      ? 'border border-slate-300 text-slate-700'
                      : 'bg-[#0B4F6C] text-white'
                }`}
              >
                {cta.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Menu Tree List */}
        <div className="lg:col-span-7 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Header Menu & Submenus (Drag or Use Arrows to Reorder)
            </h3>
          </div>
          {loading ? (
            <p className="p-6 text-xs text-slate-500">Loading menu items...</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  draggable
                  onDragStart={() => setDraggedId(item.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropOn(item.id)}
                  className="p-4 space-y-2 hover:bg-slate-50/70 dark:hover:bg-slate-900/50 transition"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <GripVertical className="w-4 h-4 text-slate-400 cursor-grab shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`font-bold ${item.isEnabled ? 'text-slate-900 dark:text-white' : 'text-slate-400 line-through'}`}>
                            {item.label}
                          </span>
                          <span className="text-[10px] uppercase font-bold text-slate-400">
                            {item.itemType}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {item.url} ({item.target})
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => moveTopItem(idx, -1)} className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800" title="Move Up">
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => moveTopItem(idx, 1)} className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800" title="Move Down">
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleToggleEnabled(item)} className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800" title="Enable/Disable">
                        {item.isEnabled ? <Eye className="w-3.5 h-3.5 text-emerald-500" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
                      </button>
                      <button
                        onClick={() => {
                          setEditingId(item.id);
                          setForm({
                            label: item.label,
                            url: item.url,
                            parentId: item.parentId ? String(item.parentId) : '',
                            pageKey: item.pageKey || '',
                            target: item.target,
                            itemType: item.itemType,
                            styleVariant: item.styleVariant,
                            isEnabled: item.isEnabled,
                          });
                        }}
                        className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-[#0B4F6C] dark:text-[#FDB813]"
                        title="Edit"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDelete(item)} className="p-1.5 rounded hover:bg-red-500/10 text-red-500" title="Delete">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Nested Submenus */}
                  {item.children && item.children.length > 0 && (
                    <div className="pl-7 pt-1 space-y-1.5 border-l-2 border-slate-200 dark:border-slate-700 ml-2">
                      {item.children.map((sub) => (
                        <div key={sub.id} className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-lg bg-slate-50 dark:bg-slate-900">
                          <div>
                            <span className={`font-semibold ${sub.isEnabled ? 'text-slate-800 dark:text-slate-200' : 'text-slate-400 line-through'}`}>
                              {sub.label}
                            </span>
                            <span className="text-[11px] text-slate-400 ml-2">{sub.url}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button onClick={() => handleToggleEnabled(sub)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800">
                              {sub.isEnabled ? <Eye className="w-3 h-3 text-emerald-500" /> : <EyeOff className="w-3 h-3 text-slate-400" />}
                            </button>
                            <button
                              onClick={() => {
                                setEditingId(sub.id);
                                setForm({
                                  label: sub.label,
                                  url: sub.url,
                                  parentId: sub.parentId ? String(sub.parentId) : '',
                                  pageKey: sub.pageKey || '',
                                  target: sub.target,
                                  itemType: sub.itemType,
                                  styleVariant: sub.styleVariant,
                                  isEnabled: sub.isEnabled,
                                });
                              }}
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-[#0B4F6C] dark:text-[#FDB813]"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                            <button onClick={() => handleDelete(sub)} className="p-1 rounded hover:bg-red-500/10 text-red-500">
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Add / Edit Menu Item Form */}
        <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 p-5 space-y-4 h-fit">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              {editingId ? 'Edit Menu Item' : 'Add Navigation / CTA Item'}
            </h3>
            {editingId && (
              <button onClick={resetForm} className="text-[11px] text-slate-400 hover:text-white">
                Cancel Edit
              </button>
            )}
          </div>
          <form onSubmit={handleSaveItem} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Label *</label>
              <input
                type="text"
                required
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                placeholder="e.g. Get a Quote"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">URL / Destination *</label>
              <input
                type="text"
                required
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                placeholder="/contact or https://..."
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Item Type</label>
                <select
                  value={form.itemType}
                  onChange={(e) => setForm({ ...form, itemType: e.target.value as any })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  <option value="link">Navigation Link</option>
                  <option value="dropdown">Dropdown Parent</option>
                  <option value="cta">Header CTA Button</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Open Target</label>
                <select
                  value={form.target}
                  onChange={(e) => setForm({ ...form, target: e.target.value as any })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  <option value="_self">Same Tab (_self)</option>
                  <option value="_blank">New Tab (_blank)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Parent Dropdown</label>
                <select
                  value={form.parentId}
                  onChange={(e) => setForm({ ...form, parentId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  <option value="">Top-Level Menu</option>
                  {items
                    .filter((i) => i.itemType !== 'cta' && i.id !== editingId)
                    .map((i) => (
                      <option key={i.id} value={i.id}>
                        Under: {i.label}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Button Style</label>
                <select
                  value={form.styleVariant}
                  onChange={(e) => setForm({ ...form, styleVariant: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  <option value="default">Default Link</option>
                  <option value="primary">Primary Blue CTA</option>
                  <option value="outline">Outline CTA</option>
                  <option value="whatsapp">Emerald / WhatsApp CTA</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isEnabled}
                onChange={(e) => setForm({ ...form, isEnabled: e.target.checked })}
              />
              <span className="font-semibold text-slate-700 dark:text-slate-300">Visible on Website</span>
            </label>

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#0B4F6C] hover:bg-[#083a50] text-white font-bold flex items-center justify-center gap-2 transition"
            >
              {editingId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{editingId ? 'Save Menu Item' : 'Add Menu Item'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
