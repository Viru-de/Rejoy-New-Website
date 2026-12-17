import React, { useEffect, useState } from 'react';
import { Lock, Mail, ArrowLeft, ShieldCheck, CheckCircle2, KeyRound } from 'lucide-react';
import { RejoyLogo } from '../components/RejoyLogo';
import { ERP_APP_NAME } from '../config/appConfig';
import { adminFetch, fetchAuthStatus, setCsrfToken } from './api';
import type { AdminUser } from '../types/cms';

interface AdminLoginPageProps {
  onAuthenticated: (user: AdminUser) => void;
  onOpenSetup?: () => void;
  onNavigateHome: () => void;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({
  onAuthenticated,
  onOpenSetup,
  onNavigateHome,
}) => {
  const [mode, setMode] = useState<'login' | 'forgot' | 'reset'>('login');
  const [loading, setLoading] = useState(true);
  const [canProvision, setCanProvision] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');

  useEffect(() => {
    document.title =
      mode === 'forgot'
        ? `Reset Password | ${ERP_APP_NAME}`
        : mode === 'reset'
          ? `Set New Password | ${ERP_APP_NAME}`
          : `Login | ${ERP_APP_NAME}`;
  }, [mode]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('resetToken');
    if (token) {
      setResetToken(token);
      setMode('reset');
      setLoading(false);
      return;
    }

    fetchAuthStatus()
      .then((status) => {
        if (status.authenticated && status.user) {
          onAuthenticated(status.user);
          return;
        }
        setCanProvision(Boolean(status.canProvision));
        setMode('login');
      })
      .catch((err: any) => {
        setMode('login');
        if (err?.message) {
          setError(err.message);
        }
      })
      .finally(() => setLoading(false));
  }, [onAuthenticated]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const res = await adminFetch<{ user: AdminUser; csrfToken: string }>('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setCsrfToken(res.csrfToken);
      onAuthenticated(res.user);
    } catch (err: any) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const res = await adminFetch<{ message: string }>('/api/admin/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setNotice(res.message || 'If an active account exists, a password reset email has been issued.');
    } catch (err: any) {
      setError(err.message || 'Unable to process reset request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const res = await adminFetch<{ message: string }>('/api/admin/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, newPassword: password }),
      });
      setNotice(res.message || 'Password updated. Please sign in.');
      setPassword('');
      setMode('login');
    } catch (err: any) {
      setError(err.message || 'Invalid or expired reset token.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-center items-center px-4 py-8 sm:px-6 relative overflow-hidden">
      <div className="w-full max-w-md relative z-10 space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B4F6C] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Rejoy Website
          </button>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#0B4F6C] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" /> {ERP_APP_NAME} Security
          </span>
        </div>

        {/* Brand logo displayed directly on page background without any box, border, or card */}
        <div className="flex justify-center pt-1 pb-1">
          <RejoyLogo
            variant="dark"
            className="h-14 sm:h-16 w-auto max-w-[240px] sm:max-w-[280px] object-contain"
          />
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
          <div className="border-b border-slate-100 pb-4 text-center">
            <h1 className="text-xl font-bold text-slate-900 font-poppins">
              {mode === 'forgot'
                ? `Reset ${ERP_APP_NAME} Password`
                : mode === 'reset'
                  ? `Set New ${ERP_APP_NAME} Password`
                  : `${ERP_APP_NAME} Login`}
            </h1>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              {mode === 'forgot'
                ? `Enter your ${ERP_APP_NAME} administrator email to generate a secure single-use reset link.`
                : mode === 'reset'
                  ? 'Provide your reset token and choose a new strong password.'
                  : `Sign in to ${ERP_APP_NAME} with your administrator credentials to manage pages, blogs, SEO, and system settings.`}
            </p>
          </div>

          {loading ? (
            <div className="py-10 text-center text-xs text-slate-500">Checking session status...</div>
          ) : (
            <>
              {canProvision && onOpenSetup && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                  <p className="font-semibold">
                    No Super Admin exists yet. Complete one-time protected provisioning using your server environment credentials.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenSetup}
                    className="w-full py-2.5 rounded-lg bg-[#FDB813] hover:bg-amber-400 text-slate-950 font-bold uppercase tracking-wider transition-colors"
                  >
                    Open Protected Super Admin Setup
                  </button>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                  {error}
                </div>
              )}
              {notice && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 font-medium flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{notice}</span>
                </div>
              )}

              {mode === 'login' && (
                <form onSubmit={handleLogin} className="space-y-4 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">Email Address</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@rejoysolarpower.in"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0B4F6C] focus:ring-2 focus:ring-[#0B4F6C]/15 transition"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">Password</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter password"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0B4F6C] focus:ring-2 focus:ring-[#0B4F6C]/15 transition"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded-xl bg-[#0B4F6C] hover:bg-[#083a50] text-white font-bold uppercase tracking-wider transition-colors disabled:opacity-60"
                  >
                    {submitting ? 'Signing In...' : `Sign In to ${ERP_APP_NAME}`}
                  </button>
                  <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
                    <button type="button" onClick={() => setMode('forgot')} className="hover:text-[#0B4F6C] font-medium">
                      Forgot password?
                    </button>
                    <button type="button" onClick={() => setMode('reset')} className="hover:text-[#0B4F6C] font-medium">
                      Have a reset token?
                    </button>
                  </div>
                </form>
              )}

              {mode === 'forgot' && (
                <form onSubmit={handleForgot} className="space-y-4 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">Admin Email</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@rejoysolarpower.in"
                      className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0B4F6C] focus:ring-2 focus:ring-[#0B4F6C]/15 transition"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded-xl bg-[#0B4F6C] hover:bg-[#083a50] text-white font-bold uppercase tracking-wider transition-colors disabled:opacity-60"
                  >
                    {submitting ? 'Requesting Reset...' : 'Send Password Reset Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="w-full text-center text-[11px] text-slate-500 hover:text-slate-900 font-medium"
                  >
                    Return to Sign In
                  </button>
                </form>
              )}

              {mode === 'reset' && (
                <form onSubmit={handleReset} className="space-y-4 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">Reset Token</label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={resetToken}
                        onChange={(e) => setResetToken(e.target.value)}
                        placeholder="Paste single-use reset token"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0B4F6C] focus:ring-2 focus:ring-[#0B4F6C]/15 transition"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">New Password (min 8 chars)</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter new password"
                      className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#0B4F6C] focus:ring-2 focus:ring-[#0B4F6C]/15 transition"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded-xl bg-[#FDB813] hover:bg-amber-400 text-slate-950 font-bold uppercase tracking-wider transition-colors disabled:opacity-60"
                  >
                    {submitting ? 'Updating...' : 'Reset Password'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="w-full text-center text-[11px] text-slate-500 hover:text-slate-900 font-medium"
                  >
                    Return to Sign In
                  </button>
                </form>
              )}
            </>
          )}

          <div className="border-t border-slate-100 pt-4 text-center">
            <p className="text-[11px] text-slate-500 font-medium">
              {ERP_APP_NAME} &bull; Developed by <span className="font-semibold text-slate-700">Klyia Technology</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
