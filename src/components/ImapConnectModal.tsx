import { useState, type FormEvent } from 'react';
import { ExternalLink, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import {
  IMAP_PROVIDER_PRESETS,
  testImapConnection,
  type ImapCredentials,
} from '../lib/imapClient';
import { validateImapHost } from '../lib/security';

interface ImapConnectModalProps {
  isOpen: boolean;
  initialEmail?: string;
  onClose: () => void;
  onConnected: (creds: ImapCredentials) => Promise<void>;
}

export function ImapConnectModal({
  isOpen,
  initialEmail = '',
  onClose,
  onConnected,
}: ImapConnectModalProps) {
  const [presetId, setPresetId] = useState('gmail');
  const [customHost, setCustomHost] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [appPassword, setAppPassword] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const activePreset =
    IMAP_PROVIDER_PRESETS.find((p) => p.id === presetId) || IMAP_PROVIDER_PRESETS[0];
  const resolvedHost = presetId === 'custom' ? customHost.trim().toLowerCase() : activePreset.host;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const hostCheck = validateImapHost(resolvedHost, 993);
    if (!hostCheck.valid || !hostCheck.host) {
      setError(hostCheck.reason || 'Invalid IMAP server hostname.');
      return;
    }

    const cleanEmail = email.trim();
    const cleanPass = appPassword.replace(/\s+/g, '');
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (cleanPass.length < 6) {
      setError('Enter your 16-character App Password (spaces are stripped automatically).');
      return;
    }

    const creds: ImapCredentials = {
      host: hostCheck.host,
      port: 993,
      email: cleanEmail,
      appPassword: cleanPass,
      providerLabel: activePreset.label,
    };

    setIsTesting(true);
    try {
      await testImapConnection(creds);
      setAppPassword('');
      await onConnected(creds);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect via IMAP.');
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="imap-connect-title"
    >
      <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-blue-700" />
            <div>
              <h2 id="imap-connect-title" className="text-base font-semibold text-slate-900">
                Connect Any Email via Read-Only IMAP
              </h2>
              <p className="text-xs text-slate-500">
                Works on any PC & any inbox without Google Auth Platform test users.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close IMAP connection modal"
            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          <div>
            <label htmlFor="imap-provider" className="block text-xs font-medium text-slate-700 mb-1.5">
              Email Provider
            </label>
            <select
              id="imap-provider"
              value={presetId}
              onChange={(e) => {
                setPresetId(e.target.value);
                setError(null);
              }}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {IMAP_PROVIDER_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} {p.host ? `(${p.host})` : ''}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
              {activePreset.helpHint}
              {activePreset.helpUrl && (
                <>
                  {' '}
                  <a
                    href={activePreset.helpUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-medium text-blue-700 hover:text-blue-900 underline underline-offset-2"
                  >
                    Create Google App Password
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </>
              )}
            </p>
          </div>

          {presetId === 'custom' && (
            <div>
              <label htmlFor="imap-host" className="block text-xs font-medium text-slate-700 mb-1.5">
                IMAP Server Hostname (TLS Port 993)
              </label>
              <input
                id="imap-host"
                type="text"
                value={customHost}
                onChange={(e) => setCustomHost(e.target.value)}
                placeholder="imap.yourdomain.com"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="imap-email" className="block text-xs font-medium text-slate-700 mb-1.5">
              Email Address
            </label>
            <input
              id="imap-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@gmail.com"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="imap-password" className="block text-xs font-medium text-slate-700 mb-1.5">
              App Password (16 characters)
            </label>
            <input
              id="imap-password"
              type="password"
              autoComplete="current-password"
              required
              value={appPassword}
              onChange={(e) => setAppPassword(e.target.value)}
              placeholder="xxxx xxxx xxxx xxxx"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] text-slate-600 space-y-1">
            <div className="flex items-center gap-1.5 font-medium text-slate-800">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
              <span>Strict Read-Only IMAP (EXAMINE) · Memory-Only Session</span>
            </div>
            <p className="flex items-start gap-1.5">
              <Lock className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
              <span>
                Opens INBOX in read-only mode so unread emails stay unread. Your App Password is kept in memory only for this session and is never saved to disk or browser storage.
              </span>
            </p>
          </div>

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-900" role="alert">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isTesting}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
            >
              {isTesting ? 'Verifying Read-Only Login…' : 'Verify & Connect Inbox'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
