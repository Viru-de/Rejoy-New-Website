import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, KeyRound, Lock, Mail, ShieldAlert, ShieldCheck, User } from 'lucide-react';
import { RejoyLogo } from '../components/RejoyLogo';
import { ERP_APP_NAME } from '../config/appConfig';
import { adminFetch, setCsrfToken } from './api';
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
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = `Super Admin Setup | ${ERP_APP_NAME}`;
  }, []);

  const passwordChecks = {
    length: password.length >= 12,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    digit: /[0-9]/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
    matches: password.length > 0 && password === confirmPassword,
  };

  const allChecksPass = Object.values(passwordChecks).every(Boolean);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim() || name.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!email.trim()) {
      setError('Please enter your administrator email address.');
      return;
    }
    if (!allChecksPass) {
      setError('Please satisfy all strong password requirements and confirm your password.');
      return;
    }
    if (!setupToken.trim()) {
      setError('Please enter the one-time setup token (ADMIN_SETUP_TOKEN).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminFetch<{ user: AdminUser; csrfToken: string }>('/api/admin/auth/initialize', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          confirmPassword,
          setupToken: setupToken.trim(),
        }),
      });
      setCsrfToken(res.csrfToken);
      onProvisioned(res.user);
    } catch (err: any) {
      if (err?.status === 403) {
        setLocked(true);
      }
      setError(err?.message || 'Super Admin initialization failed.');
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
            <ShieldCheck className="w-3.5 h-3.5" /> {ERP_APP_NAME} Setup
          </span>
        </div>

        <div className="rounded-2xl bg-[#0B132B] border border-slate-800 shadow-2xl p-7 sm:p-8 space-y-6">
          <div className="space-y-3 border-b border-slate-800 pb-5">
            <div className="inline-block bg-white px-3 py-2 rounded-xl">
              <RejoyLogo variant="dark" className="h-9 w-auto" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white font-poppins">
                {ERP_APP_NAME} — Super Admin Initialization
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                Create the initial {ERP_APP_NAME} Super Admin account using your server-configured one-time setup token.
              </p>
            </div>
          </div>

          {locked ? (
            <div className="space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 font-medium">
                  {error}
                </div>
              )}
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-xs space-y-2">
                <div className="flex items-center gap-2 font-bold text-amber-400">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Super Admin Initialization Permanently Locked</span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  A Super Admin account already exists in the database. First-time initialization is permanently disabled to protect your CMS.
                </p>
              </div>
              <button
                type="button"
                onClick={onNavigateLogin}
                className="w-full py-3 rounded-xl bg-[#0B4F6C] hover:bg-[#083a50] text-white text-xs font-bold uppercase tracking-wider transition"
              >
                Go to Admin Login
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              {error && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 font-medium">
                  {error}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">Full Name</label>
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
                <label className="block font-semibold text-slate-300 mb-1.5">Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ceo@rejoysolarpower.in"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-[#FDB813]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={12}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong 12+ character password"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-[#FDB813]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">Confirm Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={12}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-[#FDB813]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">
                  One-Time Setup Token (<code className="text-[#FDB813]">ADMIN_SETUP_TOKEN</code>)
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    autoComplete="off"
                    value={setupToken}
                    onChange={(e) => setSetupToken(e.target.value)}
                    placeholder="Enter server-configured setup token"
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
                {submitting ? 'Initializing Super Admin...' : 'Initialize Super Admin'}
              </button>

              <button
                type="button"
                onClick={onNavigateLogin}
                className="w-full text-center text-[11px] text-slate-400 hover:text-white"
              >
                Already initialized? Return to Sign In
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
