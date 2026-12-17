import React, { useEffect, useState } from 'react';
import { Save, UserPlus, Trash2, KeyRound, Image as ImageIcon, Database, Download, RotateCcw, Upload, ShieldAlert, Mail } from 'lucide-react';
import { adminFetch } from '../api';
import type { AdminUser, CompanySettingsConfig } from '../../types/cms';
import { useCMS } from '../../context/CMSContext';
import { MediaPickerModal } from '../components/MediaPickerModal';
import { EmailSettingsView } from './EmailSettingsView';

interface SettingsUsersViewProps {
  currentUser: AdminUser;
}

interface BackupFileInfo {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  reason: string;
}

export const SettingsUsersView: React.FC<SettingsUsersViewProps> = ({ currentUser }) => {
  const { refreshCms } = useCMS();
  const isSuperAdmin = currentUser.role === 'super_admin';

  const [tab, setTab] = useState<'settings' | 'email' | 'users' | 'backups' | 'password'>('settings');
  const [settings, setSettings] = useState<CompanySettingsConfig | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [backups, setBackups] = useState<BackupFileInfo[]>([]);
  const [backupBusy, setBackupBusy] = useState(false);
  const [diagBusy, setDiagBusy] = useState(false);
  const [dbDiagResult, setDbDiagResult] = useState<any | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [logoPickerOpen, setLogoPickerOpen] = useState(false);

  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'editor' });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });

  const loadData = async () => {
    try {
      const sRes = await adminFetch<{ companyInfo: CompanySettingsConfig }>('/api/admin/settings');
      setSettings(sRes.companyInfo);

      if (isSuperAdmin) {
        const [uRes, bRes] = await Promise.all([
          adminFetch<{ users: AdminUser[] }>('/api/admin/users'),
          adminFetch<{ backups: BackupFileInfo[] }>('/api/admin/backups'),
        ]);
        setUsers(uRes.users || []);
        setBackups(bRes.backups || []);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadData();
  }, [isSuperAdmin]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setNotice('');
    setError('');
    try {
      await adminFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ companyInfo: settings }),
      });
      await refreshCms();
      setNotice('Website & contact settings published live.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    try {
      await adminFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      setNewUser({ name: '', email: '', password: '', role: 'editor' });
      await loadData();
      setNotice('Admin user created.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleToggleUser = async (u: AdminUser) => {
    try {
      await adminFetch(`/api/admin/users/${u.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      await loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDeleteUser = async (u: AdminUser) => {
    if (!window.confirm(`Delete admin user "${u.email}"?`)) return;
    try {
      await adminFetch(`/api/admin/users/${u.id}`, { method: 'DELETE' });
      await loadData();
      setNotice(`Removed user "${u.email}".`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    try {
      const res = await adminFetch<{ message: string }>('/api/admin/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: pwForm.currentPassword, newPassword: pwForm.newPassword }),
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setNotice(res.message || 'Password changed successfully.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateBackup = async () => {
    setNotice('');
    setError('');
    setBackupBusy(true);
    try {
      const res = await adminFetch<{ backup: BackupFileInfo; backups: BackupFileInfo[] }>('/api/admin/backups', {
        method: 'POST',
      });
      setBackups(res.backups || []);
      setNotice(`Backup created safely: ${res.backup.filename}`);
    } catch (err: any) {
      setError(err.message || 'Failed to create backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreBackup = async (filename: string) => {
    if (!window.confirm(`Restore database from "${filename}"? A pre-restore safety snapshot of your current live database will be created automatically first.`)) {
      return;
    }
    setNotice('');
    setError('');
    setBackupBusy(true);
    try {
      const res = await adminFetch<{ message: string; backups: BackupFileInfo[] }>('/api/admin/backups/restore', {
        method: 'POST',
        body: JSON.stringify({ filename }),
      });
      setBackups(res.backups || []);
      await refreshCms();
      await loadData();
      setNotice(res.message);
    } catch (err: any) {
      setError(err.message || 'Failed to restore backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleUploadRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!window.confirm(`Upload and restore from "${file.name}"? Your current live database will be backed up automatically before restoring.`)) {
      return;
    }
    setNotice('');
    setError('');
    setBackupBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await adminFetch<{ message: string; backups: BackupFileInfo[] }>('/api/admin/backups/restore', {
        method: 'POST',
        body: fd,
      });
      setBackups(res.backups || []);
      await refreshCms();
      await loadData();
      setNotice(res.message);
    } catch (err: any) {
      setError(err.message || 'Restore failed.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleDeleteBackup = async (filename: string) => {
    if (!window.confirm(`Delete backup snapshot "${filename}"?`)) return;
    setNotice('');
    setError('');
    try {
      const res = await adminFetch<{ backups: BackupFileInfo[] }>(`/api/admin/backups/${encodeURIComponent(filename)}`, {
        method: 'DELETE',
      });
      setBackups(res.backups || []);
      setNotice(`Deleted backup "${filename}".`);
    } catch (err: any) {
      setError(err.message || 'Failed to delete backup.');
    }
  };

  const handleRunDbDiagnostic = async () => {
    setNotice('');
    setError('');
    setDiagBusy(true);
    try {
      const res = await adminFetch('/api/admin/diagnostics/db', { method: 'POST' });
      setDbDiagResult(res);
      setNotice('MySQL read & rolled-back write transaction verified cleanly.');
    } catch (err: any) {
      setDbDiagResult(null);
      setError(err.message || 'Database diagnostic failed.');
    } finally {
      setDiagBusy(false);
    }
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          onClick={() => setTab('settings')}
          className={`px-3.5 py-2 rounded-lg font-bold ${tab === 'settings' ? 'bg-[#0B4F6C] text-white' : 'bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800'}`}
        >
          Contact & Global Settings
        </button>
        {isSuperAdmin && (
          <button
            onClick={() => setTab('email')}
            className={`px-3.5 py-2 rounded-lg font-bold flex items-center gap-1.5 ${tab === 'email' ? 'bg-[#0B4F6C] text-white' : 'bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800'}`}
          >
            <Mail className="w-3.5 h-3.5" /> Email Configuration (SMTP)
          </button>
        )}
        {isSuperAdmin && (
          <button
            onClick={() => setTab('users')}
            className={`px-3.5 py-2 rounded-lg font-bold ${tab === 'users' ? 'bg-[#0B4F6C] text-white' : 'bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800'}`}
          >
            Admin Users & Roles
          </button>
        )}
        {isSuperAdmin && (
          <button
            onClick={() => setTab('backups')}
            className={`px-3.5 py-2 rounded-lg font-bold flex items-center gap-1.5 ${tab === 'backups' ? 'bg-[#0B4F6C] text-white' : 'bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800'}`}
          >
            <Database className="w-3.5 h-3.5" /> Database Backup & Restore
          </button>
        )}
        <button
          onClick={() => setTab('password')}
          className={`px-3.5 py-2 rounded-lg font-bold ${tab === 'password' ? 'bg-[#0B4F6C] text-white' : 'bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800'}`}
        >
          Change Password
        </button>
      </div>

      {notice && <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-semibold">{notice}</div>}
      {error && <div className="px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 font-semibold">{error}</div>}

      {tab === 'email' && isSuperAdmin && <EmailSettingsView currentUser={currentUser} />}

      {tab === 'settings' && settings && (
        <form onSubmit={handleSaveSettings} className="p-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Company Contact & Global Settings {!isSuperAdmin && '(View Only — Super Admin required to edit)'}
            </h3>
            {isSuperAdmin && (
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#0B4F6C] text-white font-bold flex items-center gap-1.5">
                <Save className="w-3.5 h-3.5" /> Save Global Settings
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Company Display Name</label>
              <input type="text" disabled={!isSuperAdmin} value={settings.name} onChange={(e) => setSettings({ ...settings, name: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Website Logo URL</label>
              <div className="flex gap-1.5">
                <input type="text" disabled={!isSuperAdmin} value={settings.logoUrl} onChange={(e) => setSettings({ ...settings, logoUrl: e.target.value })} className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700" />
                {isSuperAdmin && (
                  <button type="button" onClick={() => setLogoPickerOpen(true)} className="px-2.5 rounded-lg border border-slate-300 dark:border-slate-700">
                    <ImageIcon className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Primary Phone</label>
              <input type="text" disabled={!isSuperAdmin} value={settings.phone} onChange={(e) => setSettings({ ...settings, phone: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700" />
            </div>
            <div>
              <label className="block font-semibold mb-1">WhatsApp Number</label>
              <input type="text" disabled={!isSuperAdmin} value={settings.whatsapp} onChange={(e) => setSettings({ ...settings, whatsapp: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Primary Email</label>
              <input type="email" disabled={!isSuperAdmin} value={settings.email} onChange={(e) => setSettings({ ...settings, email: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Form Recipient Email</label>
              <input type="email" disabled={!isSuperAdmin} value={settings.contactRecipientEmail} onChange={(e) => setSettings({ ...settings, contactRecipientEmail: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700" />
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">Office Address</label>
            <input type="text" disabled={!isSuperAdmin} value={settings.address} onChange={(e) => setSettings({ ...settings, address: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">Business Hours</label>
              <input type="text" disabled={!isSuperAdmin} value={settings.businessHours} onChange={(e) => setSettings({ ...settings, businessHours: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Global CTA Button Text</label>
              <input type="text" disabled={!isSuperAdmin} value={settings.globalCtaText} onChange={(e) => setSettings({ ...settings, globalCtaText: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700" />
            </div>
            <div>
              <label className="block font-semibold mb-1">LinkedIn URL</label>
              <input
                type="text"
                disabled={!isSuperAdmin}
                value={settings.socialLinks?.linkedin || ''}
                onChange={(e) => setSettings({ ...settings, socialLinks: { ...settings.socialLinks, linkedin: e.target.value } })}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
              />
            </div>
          </div>
        </form>
      )}

      {tab === 'users' && isSuperAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-bold uppercase tracking-wider">
              Admin Accounts ({users.length})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => (
                <div key={u.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{u.name}</div>
                    <div className="text-slate-400">{u.email} • {u.roleLabel}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleToggleUser(u)}
                      className={`px-2.5 py-1 rounded font-bold text-[11px] ${
                        u.isActive ? 'bg-emerald-500/10 text-emerald-600' : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      {u.isActive ? 'Active' : 'Disabled'}
                    </button>
                    {u.id !== currentUser.id && (
                      <button onClick={() => handleDeleteUser(u)} className="p-1.5 text-red-500 hover:bg-red-500/10 rounded">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleCreateUser} className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-3 h-fit">
            <h3 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <UserPlus className="w-4 h-4 text-[#0B4F6C] dark:text-[#FDB813]" /> Add Admin User
            </h3>
            <input
              type="text"
              required
              placeholder="Full Name"
              value={newUser.name}
              onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            />
            <input
              type="email"
              required
              placeholder="Email Address"
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="Initial Password (min 8 chars)"
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            />
            <select
              value={newUser.role}
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
            >
              <option value="editor">Editor (Content, Blogs, News, Media, SEO)</option>
              <option value="super_admin">Super Admin (Full Control & Users)</option>
            </select>
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0B4F6C] text-white font-bold">
              Create Admin Account
            </button>
          </form>
        </div>
      )}

      {tab === 'backups' && isSuperAdmin && (
        <div className="space-y-4">
          <div className="p-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Database className="w-4 h-4 text-[#0B4F6C] dark:text-[#FDB813]" /> Persistent MySQL Backup & Restore
              </h3>
              <p className="text-slate-500">
                Daily automatic MySQL snapshots are stored in <code className="px-1 py-0.5 bg-slate-100 dark:bg-slate-800 rounded">data/backups/</code> outside <code className="px-1 py-0.5 bg-slate-100 dark:bg-slate-800 rounded">dist/</code>. Restoring validates snapshot integrity and automatically saves a pre-restore safety backup first.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={backupBusy}
                onClick={handleCreateBackup}
                className="px-3.5 py-2 rounded-lg bg-[#0B4F6C] hover:bg-[#083a50] text-white font-bold flex items-center gap-1.5 disabled:opacity-60"
              >
                <Database className="w-3.5 h-3.5" /> {backupBusy ? 'Working...' : 'Create Backup Now'}
              </button>
              <label className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-bold flex items-center gap-1.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                <Upload className="w-3.5 h-3.5" /> Restore from .json File
                <input type="file" accept=".json" className="hidden" onChange={handleUploadRestore} disabled={backupBusy} />
              </label>
              <button
                type="button"
                disabled={diagBusy}
                onClick={handleRunDbDiagnostic}
                className="px-3.5 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-1.5 hover:bg-emerald-500/20 disabled:opacity-60"
              >
                <Database className="w-3.5 h-3.5" /> {diagBusy ? 'Testing...' : 'Test DB Read/Write'}
              </button>
            </div>
          </div>

          {dbDiagResult && (
            <div className="p-4 rounded-xl bg-white dark:bg-[#0B132B] border border-emerald-500/30 space-y-2 text-[11px]">
              <div className="font-bold text-emerald-600 dark:text-emerald-400">
                MySQL Diagnostic Passed (Rolled-Back Transaction Verified)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-slate-600 dark:text-slate-300">
                <div>Database: <strong>{dbDiagResult.database}</strong></div>
                <div>Read Check: <strong>{dbDiagResult.readOk ? 'PASS' : 'FAIL'}</strong></div>
                <div>TX Write/Read: <strong>{dbDiagResult.writeInsideTransactionOk && dbDiagResult.readInsideTransactionOk ? 'PASS' : 'FAIL'}</strong></div>
                <div>Rollback Clean: <strong>{dbDiagResult.rolledBackCleanly ? 'PASS' : 'FAIL'}</strong></div>
              </div>
            </div>
          )}

          <div className="rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="font-bold uppercase tracking-wider">Available Snapshots ({backups.length})</span>
              <span className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5" /> Integrity-checked before restore
              </span>
            </div>
            {backups.length === 0 ? (
              <p className="p-6 text-slate-400">No backups recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {backups.map((b) => (
                  <div key={b.filename} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <span>{b.filename}</span>
                        <span className="px-2 py-0.5 rounded text-[10px] uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {b.reason}
                        </span>
                      </div>
                      <div className="text-slate-400 mt-0.5">
                        {(b.sizeBytes / 1024).toFixed(1)} KB • {new Date(b.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href={`/api/admin/backups/${encodeURIComponent(b.filename)}/download`}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-bold flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Download className="w-3.5 h-3.5" /> Download
                      </a>
                      <button
                        type="button"
                        disabled={backupBusy}
                        onClick={() => handleRestoreBackup(b.filename)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold flex items-center gap-1 hover:bg-amber-500/25 disabled:opacity-60"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Restore
                      </button>
                      <button
                        type="button"
                        disabled={backupBusy}
                        onClick={() => handleDeleteBackup(b.filename)}
                        className="p-1.5 text-red-500 hover:bg-red-500/10 rounded"
                        aria-label={`Delete ${b.filename}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'password' && (
        <form onSubmit={handleChangePassword} className="max-w-md p-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <KeyRound className="w-4 h-4 text-[#FDB813]" /> Update Your Password
          </h3>
          <input
            type="password"
            required
            placeholder="Current Password"
            value={pwForm.currentPassword}
            onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
            className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="New Password (min 8 chars)"
            value={pwForm.newPassword}
            onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
            className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Confirm New Password"
            value={pwForm.confirmPassword}
            onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
            className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
          />
          <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0B4F6C] text-white font-bold">
            Update Password
          </button>
        </form>
      )}

      <MediaPickerModal
        isOpen={logoPickerOpen}
        onClose={() => setLogoPickerOpen(false)}
        acceptType="image"
        onSelect={(url) => settings && setSettings({ ...settings, logoUrl: url })}
      />
    </div>
  );
};
