import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, KeyRound, Lock, Mail, RefreshCw, ShieldAlert, ShieldCheck, User } from 'lucide-react';
import { RejoyLogo } from '../components/RejoyLogo';
import { adminFetch, fetchProvisionStatus, setCsrfToken } from './api';
import type { AdminUser } from '../types/cms';

interface AdminSetupPageProps {
  onProvisioned: (user: AdminUser) => void;
  onNavigateLogin: () => void;
  onNavigateHome: () => void;
}

export const AdminSetupPage: React.FC<AdminSetupPageProps> = ({
  onProvisioned,
  onNavigateLogin,
  onNavigateHome,
}) => {
  const [loading, setLoading] = useState(true);
  const [canProvision, setCanProvision] = useState(false);
  const [hasSuperAdmin, setHasSuperAdmin] = useState(false);
  const [envConfigured, setEnvConfigured] = useState(false);
  const [statusLoadError, setStatusLoadError] = useState('');

  const [name, setName] = useState('Super Admin');
  const [email, setEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadProvisionStatus = useCallback(() => {
    setLoading(true);
    setStatusLoadError('');
    setError('');
    fetchProvisionStatus()
      .then((status) => {
        setCanProvision(Boolean(status.canProvision));
        setHasSuperAdmin(Boolean(status.hasSuperAdmin));
        setEnvConfigured(Boolean(status.envConfigured));
      })
      .catch((err: any) => {
        setStatusLoadError(err?.message || 'Unable to check provisioning status.');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadProvisionStatus();
  }, [loadProvisionStatus]);

  const passwordChecks = {
    length: newPassword.length >= 12,
    upper: /[A-Z]/.test(newPassword),
    lower: /[a-z]/.test(newPassword),
    digit: /[0-9]/.test(newPassword),
    special: /[^A-Za-z0-9]/.test(newPassword),
    matches: newPassword.length > 0 && newPassword === confirmPassword,
  };

  const allChecksPass = Object.values(passwordChecks).every(Boolean);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!allChecksPass) {
      setError('Please satisfy all strong password requirements and confirm your password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminFetch<{ user: AdminUser; csrfToken: string }>('/api/admin/auth/provision', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          setupPassword,
          newPassword,
          confirmPassword,
        }),
      });
      setCsrfToken(res.csrfToken);
      onProvisioned(res.user);
    } catch (err: any) {
      setError(err?.message || 'Provisioning failed.');
      if (err?.status === 403 || err?.status === 409) {
        fetchProvisionStatus()
          .then((s) => {
            setCanProvision(Boolean(s.canProvision));
            setHasSuperAdmin(Boolean(s.hasSuperAdmin));
          })
          .catch(() => undefined);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center items-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(11,79,108,0.28),transparent_55%)] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_left,rgba(253,184,19,0.12),transparent_50%)] pointer-events-none" />

      <div className="w-full max-w-md relative z-10 space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white transition"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Rejoy Website
          </button>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#FDB813] flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> Protected Setup
          </span>
        </div>

        <div className="rounded-2xl bg-[#0B132B] border border-slate-800 shadow-2xl p-7 sm:p-8 space-y-6">
          <div className="space-y-3 border-b border-slate-800 pb-5">
            <div className="inline-block bg-white px-3 py-2 rounded-xl">
              <RejoyLogo variant="dark" className="h-9 w-auto" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white font-poppins">
                One-Time Super Admin Provisioning
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                Verify your server-configured administrator email and setup password to initialize your Super Admin account.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Verifying provisioning eligibility...
            </div>
          ) : statusLoadError ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-xs space-y-2">
                <div className="flex items-center gap-2 font-bold text-red-400">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Unable to Verify Provisioning Status</span>
                </div>
                <p className="text-red-300/90 leading-relaxed">{statusLoadError}</p>
                <p className="text-slate-400 leading-relaxed">
                  Ensure the Node.js server is rebuilt and running with an active MySQL connection, then retry.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={loadProvisionStatus}
                  className="flex-1 py-3 rounded-xl bg-[#FDB813] hover:bg-amber-400 text-slate-950 text-xs font-bold uppercase tracking-wider transition inline-flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry Check
                </button>
                <button
                  type="button"
                  onClick={onNavigateLogin}
                  className="flex-1 py-3 rounded-xl bg-[#0B4F6C] hover:bg-[#083a50] text-white text-xs font-bold uppercase tracking-wider transition"
                >
                  Go to Admin Login
                </button>
              </div>
            </div>
          ) : !canProvision ? (
            <div className="space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 font-medium">
                  {error}
                </div>
              )}
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-xs space-y-2">
                <div className="flex items-center gap-2 font-bold text-amber-400">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>
                    {hasSuperAdmin
                      ? 'Super Admin Provisioning Permanently Disabled'
                      : 'Server Environment Configuration Required'}
                  </span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  {hasSuperAdmin
                    ? 'A Super Admin account already exists in the database. Browser provisioning is locked permanently to protect your CMS.'
                    : !envConfigured
                      ? 'Set valid ADMIN_EMAIL and ADMIN_PASSWORD (min 8 characters; wrap values containing # or $ in quotes if stored in a .env file) in Hostinger hPanel and restart the application.'
                      : 'Provisioning is currently unavailable.'}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                {!hasSuperAdmin && (
                  <button
                    type="button"
                    onClick={loadProvisionStatus}
                    className="flex-1 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold uppercase tracking-wider transition inline-flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Re-check Server
                  </button>
                )}
                <button
                  type="button"
                  onClick={onNavigateLogin}
                  className="flex-1 py-3 rounded-xl bg-[#0B4F6C] hover:bg-[#083a50] text-white text-xs font-bold uppercase tracking-wider transition"
                >
                  Go to Admin Login
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              {error && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 font-medium">
                  {error}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">Display Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Abhijeet Roy"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-[#FDB813]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">
                  Configured Admin Email (<code className="text-[#FDB813]">ADMIN_EMAIL</code>)
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter configured ADMIN_EMAIL"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-[#FDB813]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">
                  Server Setup Password (<code className="text-[#FDB813]">ADMIN_PASSWORD</code>)
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder="Verify configured ADMIN_PASSWORD"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-[#FDB813]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">New Strong Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={12}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Create a strong 12+ character password"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-[#FDB813]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">Confirm Strong Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={12}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-[#FDB813]"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 grid grid-cols-2 gap-1.5 text-[11px]">
                {[
                  { ok: passwordChecks.length, label: '12+ characters' },
                  { ok: passwordChecks.upper, label: 'Uppercase letter' },
                  { ok: passwordChecks.lower, label: 'Lowercase letter' },
                  { ok: passwordChecks.digit, label: 'Number (0-9)' },
                  { ok: passwordChecks.special, label: 'Special symbol' },
                  { ok: passwordChecks.matches, label: 'Passwords match' },
                ].map((item) => (
                  <div
                    key={item.label}
                    className={`flex items-center gap-1.5 ${item.ok ? 'text-emerald-400' : 'text-slate-500'}`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-[#FDB813] hover:bg-amber-400 text-slate-950 font-bold uppercase tracking-wider transition disabled:opacity-60"
              >
                {submitting ? 'Provisioning Super Admin...' : 'Verify & Provision Super Admin'}
              </button>

              <button
                type="button"
                onClick={onNavigateLogin}
                className="w-full text-center text-[11px] text-slate-400 hover:text-white"
              >
                Already provisioned? Return to Sign In
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
