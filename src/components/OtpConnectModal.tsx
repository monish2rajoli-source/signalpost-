import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Lock,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  getCollectorStatus,
  requestEmailOtp,
  verifyEmailOtp,
  type CollectorStatusResponse,
  type OtpCollectorSession,
  type OtpRequestError,
} from '../lib/otpClient';

interface OtpConnectModalProps {
  isOpen: boolean;
  activeSession: OtpCollectorSession | null;
  onClose: () => void;
  onConnected: (session: OtpCollectorSession) => void;
  onScanNow?: () => void;
}

const ENV_TEMPLATE_SNIPPET = `COLLECTOR_EMAIL=your-real-gmail@gmail.com
COLLECTOR_APP_PASSWORD=xxxx xxxx xxxx xxxx
COLLECTOR_IMAP_HOST=imap.gmail.com
COLLECTOR_SMTP_HOST=smtp.gmail.com
COLLECTOR_SMTP_PORT=465`;

export function OtpConnectModal({
  isOpen,
  activeSession,
  onClose,
  onConnected,
  onScanNow,
}: OtpConnectModalProps) {
  const [statusLoading, setStatusLoading] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [collectorStatus, setCollectorStatus] = useState<CollectorStatusResponse | null>(null);

  const [step, setStep] = useState<'email' | 'code' | 'connected'>('email');
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [verifiedSession, setVerifiedSession] = useState<OtpCollectorSession | null>(null);

  const [busy, setBusy] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [smtpAuthDiag, setSmtpAuthDiag] = useState<{
    collectorHint?: string;
    passwordLength?: number;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<'addr' | 'env' | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setInfoMessage(null);
    setSmtpAuthDiag(null);

    if (activeSession) {
      setVerifiedSession(activeSession);
      setEmail(activeSession.email);
      setStep('connected');
    } else {
      setVerifiedSession(null);
      setOtpCode('');
      setStep('email');
    }

    let cancelled = false;
    setStatusLoading(true);
    void getCollectorStatus(false)
      .then((res) => {
        if (!cancelled) setCollectorStatus(res);
      })
      .finally(() => {
        if (!cancelled) setStatusLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, activeSession]);

  if (!isOpen) return null;

  const handleCopy = async (key: 'addr' | 'env', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleVerifySmtp = async () => {
    setTestingSmtp(true);
    setError(null);
    setInfoMessage(null);
    try {
      const res = await getCollectorStatus(true);
      setCollectorStatus(res);
      if (res.smtpVerified) {
        setSmtpAuthDiag(null);
        setInfoMessage(
          `SMTP login verified for ${res.collectorHint || 'collector mailbox'} (${res.smtpHost}). You can now send your 6-digit OTP.`
        );
      } else {
        setError(res.smtpError || 'SMTP credentials were rejected by the mail server.');
        if (res.smtpErrorCode === 'SMTP_AUTH_FAILED') {
          setSmtpAuthDiag({
            collectorHint: res.collectorHint,
            passwordLength: res.passwordLength,
          });
        }
      }
    } finally {
      setTestingSmtp(false);
    }
  };

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSmtpAuthDiag(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }

    setBusy(true);
    try {
      const res = await requestEmailOtp(cleanEmail);
      setStep('code');
      setOtpCode('');
      setInfoMessage(
        res.message ||
          `We sent a 6-digit verification code to ${cleanEmail}. It expires in ${res.expiresInMinutes || 5} minutes.`
      );
    } catch (err) {
      const otpErr = err as OtpRequestError;
      setError(otpErr.message || 'Failed to send verification code.');
      if (otpErr.code === 'SMTP_AUTH_FAILED') {
        setSmtpAuthDiag({
          collectorHint: otpErr.collectorHint,
          passwordLength: otpErr.passwordLength,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanCode = otpCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      setError('Enter the 6-digit numeric code sent to your email.');
      return;
    }

    setBusy(true);
    try {
      const session = await verifyEmailOtp(email, cleanCode);
      setVerifiedSession(session);
      setStep('connected');
      setInfoMessage(null);
      onConnected(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchEmail = () => {
    setVerifiedSession(null);
    setOtpCode('');
    setError(null);
    setInfoMessage(null);
    setSmtpAuthDiag(null);
    setStep('email');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="otp-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <MailCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <div>
              <h2
                id="otp-modal-title"
                className="font-[var(--font-display)] text-base font-bold text-slate-900 dark:text-white"
              >
                Connect via Email OTP (No Password)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Verify your email with a 6-digit code &amp; forward mail to your personal read-only address.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Email OTP connection dialog"
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 max-h-[82vh] overflow-y-auto">
          {statusLoading && !collectorStatus ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1124] p-4 text-xs text-slate-600 dark:text-slate-400">
              Checking server SMTP mailbox status…
            </div>
          ) : collectorStatus && !collectorStatus.configured && step !== 'connected' ? (
            <div className="space-y-3.5">
              <div className="rounded-xl border border-amber-300/70 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/25 p-3.5 text-xs text-amber-950 dark:text-amber-200 space-y-1.5">
                <div className="font-semibold">
                  One-time SMTP sender setup required (App Owner)
                </div>
                <p className="leading-relaxed opacity-90">
                  To deliver real 6-digit Email OTPs with zero user passwords, configure a dedicated Gmail (or SMTP) sender mailbox in <strong>Settings → Secrets</strong> (or your local <code className="font-mono">.env</code> file):
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 p-3.5 text-[11px] font-mono text-slate-100">
                <pre className="overflow-x-auto whitespace-pre leading-relaxed">
                  {ENV_TEMPLATE_SNIPPET}
                </pre>
                <button
                  type="button"
                  onClick={() => void handleCopy('env', ENV_TEMPLATE_SNIPPET)}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-sans font-medium text-slate-100 hover:bg-slate-700"
                >
                  {copiedKey === 'env' ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      Copied .env variables
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy .env snippet
                    </>
                  )}
                </button>
              </div>

              <ol className="list-decimal pl-4 space-y-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                <li>
                  Enable <strong>2-Step Verification</strong> on the sender Gmail account and create a 16-character{' '}
                  <a
                    href="https://myaccount.google.com/apppasswords"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 font-medium text-indigo-600 dark:text-indigo-400 underline underline-offset-2"
                  >
                    Google App Password
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  .
                </li>
                <li>
                  Save <span className="font-mono">COLLECTOR_EMAIL</span> and <span className="font-mono">COLLECTOR_APP_PASSWORD</span> (without quotes) in <strong>Settings → Secrets</strong>.
                </li>
                <li>
                  Once saved, every user enters only their email address and verifies with the 6-digit OTP delivered to their inbox.
                </li>
              </ol>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </div>
          ) : step === 'email' ? (
            <form onSubmit={(e) => void handleSendOtp(e)} className="space-y-4">
              <div>
                <label
                  htmlFor="otp-email-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Your Email Address
                </label>
                <input
                  id="otp-email-input"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1124] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Works with any Gmail, Outlook, Yahoo, iCloud, or work email. OTP expires in 5 minutes.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1124] p-3 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                    <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Passwordless 6-Digit OTP · Sender {collectorStatus?.collectorHint || 'Configured'}</span>
                  </div>
                </div>
                <p className="flex items-start gap-1.5 text-[11px] leading-relaxed">
                  <Lock className="h-3.5 w-3.5 mt-0.5 text-slate-400 shrink-0" />
                  <span>
                    Codes are scrypt-hashed, single-use, and expire after 5 minutes. After verification, SignalPost provides your private read-only forwarding address.
                  </span>
                </p>
              </div>

              {infoMessage && (
                <div className="rounded-xl border border-emerald-300/70 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/25 p-3 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                  {infoMessage}
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-900 dark:text-rose-200 space-y-2.5 leading-relaxed"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                    <span>{error}</span>
                  </div>

                  {smtpAuthDiag && (
                    <div className="border-t border-rose-200 dark:border-rose-500/30 pt-2.5 space-y-2 text-[11px] text-rose-800 dark:text-rose-200/90">
                      <div className="font-semibold">How to fix Gmail SMTP delivery (30 seconds):</div>
                      <ol className="list-decimal pl-4 space-y-1">
                        <li>
                          Sign into <strong className="font-mono">{smtpAuthDiag.collectorHint || 'your sender Gmail'}</strong>, turn on <strong>2-Step Verification</strong>, and create a 16-letter{' '}
                          <a
                            href="https://myaccount.google.com/apppasswords"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 font-semibold underline underline-offset-2"
                          >
                            Google App Password
                            <ExternalLink className="h-3 w-3" />
                          </a>
                          .
                        </li>
                        <li>
                          Update <strong>COLLECTOR_EMAIL</strong> (exact sender Gmail) and <strong>COLLECTOR_APP_PASSWORD</strong> (the 16-letter App Password, not your regular Gmail password) in AI Studio <strong>Settings → Secrets</strong>.
                        </li>
                      </ol>
                      <button
                        type="button"
                        disabled={testingSmtp}
                        onClick={() => void handleVerifySmtp()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 dark:border-rose-400/40 bg-white dark:bg-[#0E152B] px-2.5 py-1 text-[11px] font-semibold text-rose-800 dark:text-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                      >
                        <RefreshCw className={`h-3 w-3 ${testingSmtp ? 'animate-spin' : ''}`} />
                        {testingSmtp ? 'Testing SMTP…' : 'Re-test SMTP Credentials'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 whitespace-nowrap"
                >
                  {busy ? 'Sending Code…' : 'Send 6-Digit OTP'}
                </button>
              </div>
            </form>
          ) : step === 'code' ? (
            <form onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-4">
              {infoMessage && (
                <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-950/30 p-3 text-xs text-indigo-950 dark:text-indigo-200 leading-relaxed">
                  {infoMessage}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="otp-code-input"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    6-Digit Verification Code
                  </label>
                  <button
                    type="button"
                    onClick={handleSwitchEmail}
                    className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Change email
                  </button>
                </div>
                <input
                  id="otp-code-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1124] px-3 py-2.5 text-center text-lg font-mono tracking-[0.35em] text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-900 dark:text-rose-200 leading-relaxed"
                >
                  {error}
                </div>
              )}

              <div className="flex items-center justify-between gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={(e) => void handleSendOtp(e as unknown as FormEvent)}
                  className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white underline underline-offset-2"
                >
                  Resend code
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 whitespace-nowrap"
                  >
                    {busy ? 'Verifying…' : 'Verify & Connect'}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-300/70 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/25 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                    <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Email Verified · Passwordless Session Active</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSwitchEmail}
                    className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Switch Email
                  </button>
                </div>
                <p className="mt-1 font-mono text-xs text-slate-700 dark:text-slate-300">
                  {verifiedSession?.email}
                </p>
              </div>

              {verifiedSession?.isCollectorOwner ? (
                <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-950/25 p-3.5 space-y-1.5">
                  <div className="text-xs font-semibold text-indigo-950 dark:text-indigo-200">
                    Direct Read-Only Inbox Sync Active
                  </div>
                  <p className="text-xs text-indigo-900/80 dark:text-indigo-200/80 leading-relaxed">
                    Because you verified the configured collector mailbox itself, SignalPost automatically syncs your unread and recent INBOX emails in strict read-only mode — no forwarding required.
                  </p>
                </div>
              ) : (
                <>
                  <div>
                    <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Your Personal SignalPost Forwarding Address
                    </span>
                    <div className="flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1124] px-3 py-2">
                      <code className="min-w-0 flex-1 truncate font-mono text-xs text-slate-900 dark:text-slate-100">
                        {verifiedSession?.forwardingAddress}
                      </code>
                      <button
                        type="button"
                        onClick={() =>
                          verifiedSession &&
                          void handleCopy('addr', verifiedSession.forwardingAddress)
                        }
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100"
                      >
                        {copiedKey === 'addr' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1124] p-3.5 space-y-2">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      How Email OTP syncs your inbox (zero passwords):
                    </div>
                    <ol className="list-decimal pl-4 space-y-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      <li>
                        <strong>Instant test:</strong> Forward any email right now to the personal address above, then click <strong>Scan Forwarded Mail</strong>.
                      </li>
                      <li>
                        <strong>Automatic daily sync (Gmail):</strong> Open Gmail <strong>Settings → Forwarding and POP/IMAP → Add a forwarding address</strong>, paste your personal address above, and keep a copy in your inbox.
                      </li>
                      <li>
                        <strong>Want zero-forwarding full-inbox sync?</strong> Use <strong>Sign in with Google</strong> from the top bar to grant read-only Gmail API access directly.
                      </li>
                    </ol>
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50"
                >
                  Done
                </button>
                {onScanNow && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onScanNow();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 whitespace-nowrap"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {verifiedSession?.isCollectorOwner ? 'Sync Inbox Now' : 'Scan Forwarded Mail'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
