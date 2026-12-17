import React, { useEffect, useState } from 'react';
import {
  Mail,
  Save,
  Send,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  ShieldCheck,
  Lock,
  Loader2,
  ExternalLink,
  KeyRound,
} from 'lucide-react';
import { adminFetch } from '../api';
import { ERP_APP_NAME, ERP_MAIL_FROM_NAME } from '../../config/appConfig';
import type {
  AdminUser,
  EmailSettingsAdminRecord,
  EmailSettingsRuntimeInfo,
} from '../../types/cms';

interface EmailSettingsViewProps {
  currentUser: AdminUser;
}

interface EmailSettingsResponse {
  ok?: boolean;
  message?: string;
  settings: EmailSettingsAdminRecord;
  runtime: EmailSettingsRuntimeInfo;
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Not yet tested successfully';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export const EmailSettingsView: React.FC<EmailSettingsViewProps> = ({ currentUser }) => {
  const isSuperAdmin = currentUser.role === 'super_admin';

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [provider, setProvider] = useState('Gmail');
  const [appName, setAppName] = useState(ERP_APP_NAME);
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState<number>(587);
  const [smtpSecurity, setSmtpSecurity] = useState<'STARTTLS' | 'SSL/TLS'>('STARTTLS');
  const [smtpUsername, setSmtpUsername] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [hasSavedPassword, setHasSavedPassword] = useState(false);
  const [passwordMask, setPasswordMask] = useState('');
  const [senderName, setSenderName] = useState(ERP_MAIL_FROM_NAME);
  const [senderEmail, setSenderEmail] = useState('');
  const [isEnabled, setIsEnabled] = useState(false);

  const [runtime, setRuntime] = useState<EmailSettingsRuntimeInfo | null>(null);
  const [lastTestStatus, setLastTestStatus] = useState<'success' | 'failed' | null>(null);
  const [lastTestError, setLastTestError] = useState<string | null>(null);
  const [lastTestedAt, setLastTestedAt] = useState<string | null>(null);
  const [lastSuccessfulTestAt, setLastSuccessfulTestAt] = useState<string | null>(null);

  const [testRecipient, setTestRecipient] = useState(currentUser.email || '');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [testFeedback, setTestFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const applyServerState = (data: EmailSettingsResponse) => {
    const s = data.settings;
    setProvider(s.provider || 'Gmail');
    setAppName(s.appName || ERP_APP_NAME);
    setSmtpHost(s.smtpHost || 'smtp.gmail.com');
    setSmtpPort(Number(s.smtpPort || 587));
    setSmtpSecurity(s.smtpSecurity || (s.smtpSecure ? 'SSL/TLS' : 'STARTTLS'));
    setSmtpUsername(s.smtpUsername || '');
    setHasSavedPassword(Boolean(s.hasPassword));
    setPasswordMask(s.passwordMask || '');
    setSenderName(s.senderName || ERP_MAIL_FROM_NAME);
    setSenderEmail(s.senderEmail || '');
    setIsEnabled(Boolean(s.isEnabled));
    setLastTestStatus(s.lastTestStatus);
    setLastTestError(s.lastTestError);
    setLastTestedAt(s.lastTestedAt);
    setLastSuccessfulTestAt(s.lastSuccessfulTestAt);
    setRuntime(data.runtime);
    setSmtpPassword('');
  };

  useEffect(() => {
    if (!isSuperAdmin) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    adminFetch<EmailSettingsResponse>('/api/admin/email-settings')
      .then((res) => {
        if (!cancelled) {
          applyServerState(res);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setError(err?.message || 'Failed to load SMTP email configuration.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isSuperAdmin]);

  if (!isSuperAdmin) {
    return (
      <div className="p-6 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs">
        <Lock className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h3 className="font-bold text-slate-900 dark:text-white text-sm">
            Restricted Access — Super Admin Required
          </h3>
          <p className="text-slate-500 dark:text-slate-400">
            Only Super Administrators are authorized to view or modify Gmail SMTP credentials and website email delivery settings.
          </p>
        </div>
      </div>
    );
  }

  const handleSecurityChange = (nextSecurity: 'STARTTLS' | 'SSL/TLS') => {
    setSmtpSecurity(nextSecurity);
    if (nextSecurity === 'STARTTLS' && smtpPort === 465) {
      setSmtpPort(587);
    } else if (nextSecurity === 'SSL/TLS' && smtpPort === 587) {
      setSmtpPort(465);
    }
  };

  const buildPayload = () => ({
    provider,
    appName: appName.trim() || ERP_APP_NAME,
    smtpHost: smtpHost.trim() || 'smtp.gmail.com',
    smtpPort: Number(smtpPort) || 587,
    smtpSecure: smtpSecurity === 'SSL/TLS',
    smtpSecurity,
    smtpUsername: smtpUsername.trim(),
    ...(smtpPassword.trim() ? { smtpPassword: smtpPassword.trim() } : {}),
    senderName: senderName.trim() || ERP_MAIL_FROM_NAME,
    senderEmail: (senderEmail.trim() || smtpUsername.trim()),
    isEnabled,
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    setTestFeedback(null);

    if (isEnabled) {
      if (!smtpUsername.trim()) {
        setError('Please enter your Gmail / SMTP Username before enabling email delivery.');
        return;
      }
      if ((!hasSavedPassword || runtime?.passwordDecryptable === false) && !smtpPassword.trim()) {
        setError('Please enter your 16-character Gmail App Password before enabling email delivery.');
        return;
      }
      if (!senderEmail.trim() && !smtpUsername.trim()) {
        setError('Please enter a valid Sender Email address.');
        return;
      }
    }

    setSaving(true);
    try {
      const res = await adminFetch<EmailSettingsResponse>('/api/admin/email-settings', {
        method: 'PUT',
        body: JSON.stringify(buildPayload()),
      });
      applyServerState(res);
      setNotice(res.message || 'SMTP email configuration saved and encrypted securely.');
    } catch (err: any) {
      setError(err?.message || 'Failed to save SMTP configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    setTestFeedback(null);

    const recipient = testRecipient.trim();
    if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      setTestFeedback({
        ok: false,
        text: 'Please enter a valid recipient email address for the test email.',
      });
      return;
    }

    setTesting(true);
    try {
      const res = await adminFetch<EmailSettingsResponse & { messageId?: string }>(
        '/api/admin/email-settings/test',
        {
          method: 'POST',
          body: JSON.stringify({
            recipientEmail: recipient,
            settings: buildPayload(),
          }),
        }
      );
      if (res.settings) {
        applyServerState(res);
      }
      setTestFeedback({
        ok: true,
        text: `Test email sent successfully to ${recipient} (Message ID: ${res.messageId || 'delivered'}).`,
      });
    } catch (err: any) {
      if (err?.data?.settings) {
        applyServerState(err.data as EmailSettingsResponse);
      }
      setTestFeedback({
        ok: false,
        text: err?.message || 'SMTP connection or test email delivery failed.',
      });
    } finally {
      setTesting(false);
    }
  };

  const connectionStatus = runtime?.connectionStatus || 'not_tested';

  const statusBadge =
    connectionStatus === 'connected' ? (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-bold text-[11px]">
        <CheckCircle2 className="w-3.5 h-3.5" /> Connected &amp; Verified
      </span>
    ) : connectionStatus === 'error' ? (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 font-bold text-[11px]">
        <XCircle className="w-3.5 h-3.5" /> Connection Error
      </span>
    ) : connectionStatus === 'disabled' ? (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-[11px]">
        Disabled
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 font-bold text-[11px]">
        <Clock className="w-3.5 h-3.5" /> Not Tested Yet
      </span>
    );

  if (loading) {
    return (
      <div className="p-8 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading Gmail SMTP email settings...
      </div>
    );
  }

  return (
    <div className="space-y-6 text-xs">
      {/* Top Status & Provider Overview Bar */}
      <div className="p-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#0B4F6C] to-[#082C43] text-white flex items-center justify-center shrink-0 shadow-md">
            <Mail className="w-5 h-5 text-[#FDB813]" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white font-poppins">
                Email Configuration (SMTP)
              </h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#0B4F6C]/10 text-[#0B4F6C] dark:bg-[#FDB813]/15 dark:text-[#FDB813] font-bold text-[10px] uppercase tracking-wider">
                Provider: {provider}
              </span>
              {statusBadge}
            </div>
            <p className="text-slate-500 dark:text-slate-400">
              Configure Gmail SMTP via STARTTLS for contact forms, quote inquiries, newsletter alerts, and admin password resets.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1">
                {lastTestStatus === 'success' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                ) : lastTestStatus === 'failed' ? (
                  <XCircle className="w-3.5 h-3.5 text-red-500" />
                ) : (
                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                )}
                <strong>Last Test Result:</strong>{' '}
                {lastTestStatus === 'success' ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    Success ({formatTimestamp(lastTestedAt)})
                  </span>
                ) : lastTestStatus === 'failed' ? (
                  <span className="text-red-600 dark:text-red-400 font-semibold">
                    Failed ({formatTimestamp(lastTestedAt)})
                  </span>
                ) : (
                  <span>Not tested yet</span>
                )}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#0B4F6C] dark:text-[#FDB813]" />
                <strong>Last Successful Test:</strong> {formatTimestamp(lastSuccessfulTestAt)}
              </span>
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                <strong>Password Encryption:</strong> AES-256-GCM
              </span>
            </div>
          </div>
        </div>

        {/* Enable / Disable Toggle */}
        <div className="flex items-center gap-3 self-start lg:self-center bg-slate-50 dark:bg-slate-900/70 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="text-right">
            <div className="font-bold text-slate-800 dark:text-slate-200">Enable Email</div>
            <div className="text-[10px] text-slate-500">
              {isEnabled ? 'Active for website alerts' : 'Email delivery paused'}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isEnabled}
            onClick={() => setIsEnabled((prev) => !prev)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
              isEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                isEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Encryption Key Warning if Hostinger Env Key is Missing */}
      {runtime && !runtime.hasEncryptionKey && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/60 flex items-start gap-3 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold">Server Encryption Key Required (SMTP_ENCRYPTION_KEY)</div>
            <p className="text-[11px] leading-relaxed">
              Add <code className="px-1.5 py-0.5 rounded bg-amber-200/60 dark:bg-amber-900/60 font-mono">SMTP_ENCRYPTION_KEY</code> (a 64-character hex secret) in Hostinger Environment Variables before saving a Gmail App Password in the database. Plaintext passwords are never stored.
            </p>
          </div>
        </div>
      )}

      {/* Missing or Undecryptable Saved Password Warning */}
      {runtime && runtime.hasEncryptionKey && (runtime.passwordWarning || !hasSavedPassword || !runtime.passwordDecryptable) && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/60 flex items-start gap-3 text-amber-900 dark:text-amber-200">
          <KeyRound className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold">Gmail App Password Attention Needed</div>
            <p className="text-[11px] leading-relaxed">
              {runtime.passwordWarning ||
                'No valid Gmail App Password is currently available. Enter your 16-character Google App Password below and click Save Configuration.'}
            </p>
          </div>
        </div>
      )}

      {/* Last Recorded Test Error */}
      {lastTestStatus === 'failed' && lastTestError && !testFeedback && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 flex items-start gap-2.5">
          <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>Last Test Error ({formatTimestamp(lastTestedAt)}):</strong> {lastTestError}
          </div>
        </div>
      )}

      {notice && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 font-semibold flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main SMTP Settings Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-8 p-5 sm:p-6 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                SMTP Server &amp; Sender Settings
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Saved passwords are encrypted with AES-256-GCM and never returned in API responses.
              </p>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#0B4F6C] hover:bg-[#083b52] disabled:opacity-60 text-white font-bold flex items-center gap-1.5 transition"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                Email Provider
              </label>
              <select
                value={provider}
                onChange={(e) => {
                  const next = e.target.value;
                  setProvider(next);
                  if (next === 'Gmail') {
                    setSmtpHost('smtp.gmail.com');
                    setSmtpPort(587);
                    setSmtpSecurity('STARTTLS');
                  }
                }}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
              >
                <option value="Gmail">Gmail (smtp.gmail.com)</option>
                <option value="Custom SMTP">Custom SMTP</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                Application Name
              </label>
              <input
                type="text"
                required
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                placeholder={ERP_APP_NAME}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                SMTP Host
              </label>
              <input
                type="text"
                required
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
                placeholder="smtp.gmail.com"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  SMTP Port
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={65535}
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(Number(e.target.value) || 587)}
                  placeholder="587"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  SMTP Security
                </label>
                <select
                  value={smtpSecurity}
                  onChange={(e) => handleSecurityChange(e.target.value as 'STARTTLS' | 'SSL/TLS')}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                >
                  <option value="STARTTLS">STARTTLS</option>
                  <option value="SSL/TLS">SSL/TLS</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                SMTP Username (Gmail Address)
              </label>
              <input
                type="email"
                value={smtpUsername}
                onChange={(e) => {
                  const val = e.target.value;
                  setSmtpUsername(val);
                  if (!senderEmail || senderEmail === smtpUsername) {
                    setSenderEmail(val);
                  }
                }}
                placeholder="rejoysolarpower@gmail.com"
                autoComplete="off"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  SMTP App Password (16-char Google App Password)
                </label>
                {hasSavedPassword && runtime?.passwordDecryptable !== false ? (
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                    Encrypted ({passwordMask || '••••••••••••••••'})
                  </span>
                ) : hasSavedPassword && runtime?.passwordDecryptable === false ? (
                  <span className="text-[10px] font-bold text-red-600 dark:text-red-400">
                    Decryption Failed — Re-enter
                  </span>
                ) : null}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={smtpPassword}
                  onChange={(e) => setSmtpPassword(e.target.value)}
                  placeholder={
                    hasSavedPassword && runtime?.passwordDecryptable !== false
                      ? 'Saved & masked — leave blank to keep or enter new App Password'
                      : 'Enter 16-character Google App Password (e.g., xxxx xxxx xxxx xxxx)'
                  }
                  autoComplete="new-password"
                  className="w-full pl-3 pr-10 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide SMTP password' : 'Show SMTP password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Use a Google App Password (not your regular Gmail password). Spaces are removed automatically during login. Leave blank to keep your existing saved password.
              </p>
            </div>

            <div>
              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                Email Sender Name
              </label>
              <input
                type="text"
                required
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder={ERP_MAIL_FROM_NAME}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                Sender Email
              </label>
              <input
                type="email"
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                placeholder="rejoysolarpower@gmail.com"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={(e) => setIsEnabled(e.target.checked)}
                className="w-4 h-4 rounded accent-[#0B4F6C]"
              />
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Enable SMTP email notifications across website forms &amp; admin alerts
              </span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-[#0B4F6C] hover:bg-[#083b52] disabled:opacity-60 text-white font-bold flex items-center gap-1.5 transition"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
            </button>
          </div>
        </form>

        {/* Right Column: Test Email & Gmail Setup Guide */}
        <div className="lg:col-span-4 space-y-5">
          <form
            onSubmit={handleSendTestEmail}
            className="p-5 rounded-xl bg-white dark:bg-[#0B132B] border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <div className="flex items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
              <Send className="w-4 h-4 text-[#0B4F6C] dark:text-[#FDB813]" />
              <h3 className="font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                Test Email Delivery
              </h3>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Validates your SMTP connection via {smtpSecurity} on port {smtpPort} and sends a test message with subject{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                &ldquo;{appName || ERP_APP_NAME} - SMTP Configuration Test&rdquo;
              </span>.
            </p>

            <div>
              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                Test Recipient Email
              </label>
              <input
                type="email"
                required
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                placeholder="recipient@example.com"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
              />
            </div>

            <button
              type="submit"
              disabled={testing}
              className="w-full py-2.5 rounded-lg bg-[#2ECC71] hover:bg-emerald-500 disabled:opacity-60 text-[#0B132B] font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition"
            >
              {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{testing ? 'Verifying & Sending...' : 'Test Email'}</span>
            </button>

            {testFeedback && (
              <div
                className={`p-3 rounded-lg border text-[11px] leading-relaxed flex items-start gap-2 ${
                  testFeedback.ok
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
                }`}
              >
                {testFeedback.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{testFeedback.text}</span>
              </div>
            )}
          </form>

          <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3 text-[11px] text-slate-600 dark:text-slate-300">
            <div className="font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#0B4F6C] dark:text-[#FDB813]" />
              How to Fix Gmail 535 Authentication Errors
            </div>
            <ol className="space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>
                Turn ON <strong>2-Step Verification</strong> in your Google Account security settings (Google rejects normal passwords on SMTP).
              </li>
              <li>
                Open Google App Passwords, create a password named <em>{ERP_APP_NAME}</em>, and copy the <strong>16-character App Password</strong>:
                <div className="mt-1">
                  <a
                    href="https://myaccount.google.com/apppasswords"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#0B4F6C] dark:text-[#FDB813] hover:underline break-all"
                  >
                    <span>https://myaccount.google.com/apppasswords</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </div>
              </li>
              <li>
                Enter your full <code className="font-mono">rejoysolarpower@gmail.com</code> address in <strong>SMTP Username</strong> &amp; <strong>Sender Email</strong>, and paste the 16-character App Password generated specifically for that account (spaces are automatically stripped).
              </li>
              <li>
                Keep Host: <strong>smtp.gmail.com</strong>, Port: <strong>587</strong>, Security: <strong>STARTTLS</strong>.
              </li>
              <li>
                Saved passwords are encrypted with <strong>AES-256-GCM</strong> using your server&apos;s <code className="font-mono">SMTP_ENCRYPTION_KEY</code>.
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
};
