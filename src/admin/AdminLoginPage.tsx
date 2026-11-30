import React, { useEffect, useState } from 'react';
import { Lock, Mail, User, ArrowLeft, ShieldCheck, CheckCircle2, KeyRound } from 'lucide-react';
import { RejoyLogo } from '../components/RejoyLogo';
import { adminFetch, fetchAuthStatus, setCsrfToken } from './api';
import type { AdminUser } from '../types/cms';

interface AdminLoginPageProps {
  onAuthenticated: (user: AdminUser) => void;
  onNavigateHome: () => void;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({
  onAuthenticated,
  onNavigateHome,
}) => {
  const [mode, setMode] = useState<'login' | 'bootstrap' | 'forgot' | 'reset'>('login');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');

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
        if (status.needsBootstrap) {
          setMode('bootstrap');
        } else {
          setMode('login');
        }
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

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await adminFetch<{ user: AdminUser; csrfToken: string }>('/api/admin/auth/bootstrap', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      setCsrfToken(res.csrfToken);
      onAuthenticated(res.user);
    } catch (err: any) {
      setError(err.message || 'Failed to create initial Super Admin.');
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
            <ShieldCheck className="w-3.5 h-3.5" /> CMS Security
          </span>
        </div>

        <div className="rounded-2xl bg-[#0B132B] border border-slate-800 shadow-2xl p-7 sm:p-8 space-y-6">
          <div className="space-y-3 border-b border-slate-800 pb-5">
            <div className="inline-block bg-white px-3 py-2 rounded-xl">
              <RejoyLogo variant="dark" className="h-9 w-auto" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white font-poppins">
                {mode === 'bootstrap'
                  ? 'Initialize Super Admin Account'
                  : mode === 'forgot'
                    ? 'Reset Admin Password'
                    : mode === 'reset'
                      ? 'Set New Admin Password'
                      : 'Website CMS & Admin Login'}
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                {mode === 'bootstrap'
                  ? 'First-time setup: create the primary Super Admin account to manage website content.'
                  : mode === 'forgot'
                    ? 'Enter your admin email to generate a secure single-use reset link.'
                    : mode === 'reset'
                      ? 'Provide your reset token and choose a new strong password.'
                      : 'Sign in with your administrator credentials to manage pages, blogs, SEO, and navigation.'}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="py-10 text-center text-xs text-slate-400">Checking session status...</div>
          ) : (
            <>
              {error && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 font-medium">
                  {error}
                </div>
              )}
              {notice && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-400 font-medium flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{notice}</span>
                </div>
              )}

              {mode === 'bootstrap' && (
                <form onSubmit={handleBootstrap} className="space-y-4 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1.5">Full Name</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Abhijeet Roy"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-[#FDB813]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1.5">Admin Email</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@rejoysolarpower.in"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-[#FDB813]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1.5">Password (min 8 chars)</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Create a strong password"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-[#FDB813]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded-xl bg-[#FDB813] hover:bg-amber-400 text-slate-950 font-bold uppercase tracking-wider transition disabled:opacity-60"
                  >
                    {submitting ? 'Initializing...' : 'Create Super Admin & Continue'}
                  </button>
                </form>
              )}

              {mode === 'login' && (
                <form onSubmit={handleLogin} className="space-y-4 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1.5">Email Address</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@rejoysolarpower.in"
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
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter password"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-[#FDB813]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded-xl bg-[#0B4F6C] hover:bg-[#083a50] text-white font-bold uppercase tracking-wider transition disabled:opacity-60"
                  >
                    {submitting ? 'Signing In...' : 'Sign In to Admin Panel'}
                  </button>
                  <div className="flex items-center justify-between pt-2 text-[11px] text-slate-400">
                    <button type="button" onClick={() => setMode('forgot')} className="hover:text-[#FDB813]">
                      Forgot password?
                    </button>
                    <button type="button" onClick={() => setMode('reset')} className="hover:text-[#FDB813]">
                      Have a reset token?
                    </button>
                  </div>
                </form>
              )}

              {mode === 'forgot' && (
                <form onSubmit={handleForgot} className="space-y-4 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1.5">Admin Email</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@rejoysolarpower.in"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-[#FDB813]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded-xl bg-[#0B4F6C] hover:bg-[#083a50] text-white font-bold uppercase tracking-wider transition disabled:opacity-60"
                  >
                    {submitting ? 'Requesting Reset...' : 'Send Password Reset Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="w-full text-center text-[11px] text-slate-400 hover:text-white"
                  >
                    Return to Sign In
                  </button>
                </form>
              )}

              {mode === 'reset' && (
                <form onSubmit={handleReset} className="space-y-4 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1.5">Reset Token</label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={resetToken}
                        onChange={(e) => setResetToken(e.target.value)}
                        placeholder="Paste single-use reset token"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-[#FDB813]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1.5">New Password (min 8 chars)</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter new password"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-[#FDB813]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded-xl bg-[#FDB813] hover:bg-amber-400 text-slate-950 font-bold uppercase tracking-wider transition disabled:opacity-60"
                  >
                    {submitting ? 'Updating...' : 'Reset Password'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="w-full text-center text-[11px] text-slate-400 hover:text-white"
                  >
                    Return to Sign In
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
