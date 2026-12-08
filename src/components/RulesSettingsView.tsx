import { useState, type FormEvent } from 'react';
import {
  KeyRound,
  MailCheck,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
  Unlink,
  UserCircle2,
} from 'lucide-react';
import { validateWebhookUrl } from '../lib/security';
import type {
  AgentConfig,
  ClassificationOverride,
  DeliveryChannel,
  DigestInterval,
} from '../lib/types';

interface RulesSettingsViewProps {
  config: AgentConfig;
  overrides: ClassificationOverride[];
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  userEmail: string | null;
  connectedVia: 'gmail' | 'imap' | 'otp-imap' | null;
  onConnectGmail: () => void;
  onOpenOtpConnect: () => void;
  onOpenImapConnect: () => void;
  onDisconnectAccount: () => void;
  onSaveConfig: (next: AgentConfig) => void;
  onRemoveOverride: (id: string) => void;
  onTestWebhook: (url: string) => Promise<void>;
  onResetWorkspace: () => void;
  onDeleteAllCloudData?: () => Promise<void>;
}

const TIMEZONE_OPTIONS = [
  'IST',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Asia/Tokyo',
];

export function RulesSettingsView({
  config,
  overrides,
  theme,
  onToggleTheme,
  userEmail,
  connectedVia,
  onConnectGmail,
  onOpenOtpConnect,
  onOpenImapConnect,
  onDisconnectAccount,
  onSaveConfig,
  onRemoveOverride,
  onTestWebhook,
  onResetWorkspace,
  onDeleteAllCloudData,
}: RulesSettingsViewProps) {
  const [interval, setIntervalVal] = useState<DigestInterval>(config.interval);
  const [timeStart, setTimeStart] = useState(config.preferredTimes[0] || '08:00');
  const [timeEnd, setTimeEnd] = useState(config.preferredTimes[1] || '20:00');
  const [timezone, setTimezone] = useState(config.timezone);
  const [waitingDays, setWaitingDays] = useState(config.waitingDaysThreshold);
  const [channel, setChannel] = useState<DeliveryChannel>(config.channel);
  const [webhookUrl, setWebhookUrl] = useState(config.webhookUrl);
  const [replyDraftsEnabled, setReplyDraftsEnabled] = useState(config.replyDraftsEnabled);
  const [weeklyRollupEnabled, setWeeklyRollupEnabled] = useState(config.weeklyRollupEnabled);
  const [outputLanguage, setOutputLanguage] = useState(config.outputLanguage);

  const [newVip, setNewVip] = useState('');
  const [newMute, setNewMute] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingData, setDeletingData] = useState(false);

  const inputClass =
    'w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1124] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none';

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    let webhookProvider: 'slack' | 'teams' | 'none' = 'none';
    if (webhookUrl.trim()) {
      const check = validateWebhookUrl(webhookUrl);
      if (!check.valid || !check.provider) {
        setErrorMessage(check.reason || 'Invalid Slack/Teams webhook URL.');
        return;
      }
      webhookProvider = check.provider;
    }

    onSaveConfig({
      ...config,
      interval,
      preferredTimes: [timeStart, timeEnd],
      timezone,
      waitingDaysThreshold: Math.min(Math.max(Number(waitingDays) || 3, 1), 30),
      channel,
      webhookUrl: webhookUrl.trim(),
      webhookProvider,
      replyDraftsEnabled,
      weeklyRollupEnabled,
      outputLanguage,
    });
    setStatusMessage('Settings saved and synced.');
    window.setTimeout(() => setStatusMessage(null), 2400);
  };

  const handleAddVip = (e: FormEvent) => {
    e.preventDefault();
    const token = newVip.trim();
    if (!token) return;
    const isAddress = token.includes('@') || token.includes('.');
    if (isAddress) {
      if (!config.vipSenders.includes(token)) {
        onSaveConfig({ ...config, vipSenders: [...config.vipSenders, token] });
      }
    } else if (!config.vipKeywords.includes(token)) {
      onSaveConfig({ ...config, vipKeywords: [...config.vipKeywords, token] });
    }
    setNewVip('');
  };

  const handleAddMute = (e: FormEvent) => {
    e.preventDefault();
    const token = newMute.trim().toLowerCase();
    if (!token) return;
    if (!config.mutedSenders.includes(token)) {
      onSaveConfig({ ...config, mutedSenders: [...config.mutedSenders, token] });
    }
    setNewMute('');
  };

  const handleTestHook = async () => {
    setErrorMessage(null);
    setStatusMessage('Testing webhook…');
    try {
      await onTestWebhook(webhookUrl);
      setStatusMessage('Test message delivered.');
    } catch (err) {
      setStatusMessage(null);
      setErrorMessage(err instanceof Error ? err.message : 'Webhook test failed.');
    }
  };

  const handleConfirmDeleteAll = async () => {
    setDeletingData(true);
    setErrorMessage(null);
    try {
      if (onDeleteAllCloudData) {
        await onDeleteAllCloudData();
      }
      onResetWorkspace();
      setConfirmDelete(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? 'Could not delete cloud data right now. Please try again.'
          : 'Could not delete cloud data right now.'
      );
    } finally {
      setDeletingData(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* User Profile, Appearance & Connected Email Accounts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <UserCircle2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white">
                Workspace Profile
              </h2>
              <p className="font-mono text-xs text-slate-500 dark:text-slate-400 truncate">
                {userEmail || 'Demo Mode · Local Workspace'}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-4">
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Interface Theme
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Switch between Dark Navy and crisp Light Mode
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131D3A] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A264A] transition-colors"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  Light Mode
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-indigo-600" />
                  Dark Mode
                </>
              )}
            </button>
          </div>
        </section>

        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white">
                Connected Email Accounts (Read-Only)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Connect via Gmail OAuth, Passwordless 6-digit Email OTP, or Read-Only IMAP.
              </p>
            </div>
            {connectedVia && (
              <button
                type="button"
                onClick={onDisconnectAccount}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/50 transition-colors"
              >
                <Unlink className="h-3.5 w-3.5" />
                Disconnect
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={onConnectGmail}
              className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
            >
              {connectedVia === 'gmail' ? 'Switch Gmail Account' : 'Connect Gmail (OAuth 2.0)'}
            </button>
            <button
              type="button"
              onClick={onOpenOtpConnect}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131D3A] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A264A] transition-colors"
            >
              <MailCheck className="h-3.5 w-3.5 text-indigo-500" />
              Passwordless Email OTP
            </button>
            <button
              type="button"
              onClick={onOpenImapConnect}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131D3A] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A264A] transition-colors"
            >
              <KeyRound className="h-3.5 w-3.5 text-slate-500" />
              Read-Only IMAP
            </button>
          </div>
        </section>
      </div>

      {/* Schedule, Delivery & Language Preferences */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-6"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="font-[var(--font-display)] text-base font-bold text-slate-900 dark:text-white">
              Digest Schedule, Delivery &amp; Language
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Changes take effect immediately on the next digest cycle.
            </p>
          </div>
          <button
            type="submit"
            className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap"
          >
            Save Configuration
          </button>
        </div>

        {errorMessage && (
          <div
            className="mb-4 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200"
            role="alert"
          >
            {errorMessage}
          </div>
        )}
        {statusMessage && (
          <div
            className="mb-4 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200"
            role="status"
          >
            {statusMessage}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <div>
            <label htmlFor="cfg-interval" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Sync Interval
            </label>
            <select
              id="cfg-interval"
              value={interval}
              onChange={(e) => setIntervalVal(e.target.value as DigestInterval)}
              className={`${inputClass} font-mono`}
            >
              <option value="6h">Every 6 hours</option>
              <option value="12h">Every 12 hours</option>
              <option value="24h">Every 24 hours</option>
            </select>
          </div>

          <div>
            <label htmlFor="cfg-timezone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Timezone
            </label>
            <select
              id="cfg-timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className={inputClass}
            >
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cfg-channel" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Notification Channel
            </label>
            <select
              id="cfg-channel"
              value={channel}
              onChange={(e) => setChannel(e.target.value as DeliveryChannel)}
              className={inputClass}
            >
              <option value="in-app">In-app dashboard</option>
              <option value="email">Email summary</option>
              <option value="slack">Slack / Teams webhook</option>
              <option value="push">Desktop push notifications</option>
            </select>
          </div>

          <div>
            <label htmlFor="cfg-start" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Daily Digest Start Time
            </label>
            <input
              id="cfg-start"
              type="time"
              value={timeStart}
              onChange={(e) => setTimeStart(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>

          <div>
            <label htmlFor="cfg-end" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Daily Digest End Time
            </label>
            <input
              id="cfg-end"
              type="time"
              value={timeEnd}
              onChange={(e) => setTimeEnd(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>

          <div>
            <label htmlFor="cfg-waiting" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Waiting on Others (days)
            </label>
            <input
              id="cfg-waiting"
              type="number"
              min={1}
              max={30}
              value={waitingDays}
              onChange={(e) => setWaitingDays(Number(e.target.value))}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <label className="flex items-center gap-2.5 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={replyDraftsEnabled}
              onChange={(e) => setReplyDraftsEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-indigo-600"
            />
            <span>Reply-draft suggestions (read-only)</span>
          </label>

          <label className="flex items-center gap-2.5 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={weeklyRollupEnabled}
              onChange={(e) => setWeeklyRollupEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-indigo-600"
            />
            <span>Weekly summary rollup</span>
          </label>

          <div className="flex items-center gap-2">
            <label htmlFor="cfg-lang" className="text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
              Digest language:
            </label>
            <select
              id="cfg-lang"
              value={outputLanguage}
              onChange={(e) => setOutputLanguage(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1124] px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100"
            >
              {['English', 'Spanish', 'German', 'French', 'Hindi', 'Japanese'].map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5 border-t border-slate-200 dark:border-slate-800 pt-5">
          <label htmlFor="cfg-webhook" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Slack / Microsoft Teams Incoming Webhook URL
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="cfg-webhook"
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://hooks.slack.com/services/..."
              className="min-w-0 flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1124] px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={handleTestHook}
              disabled={!webhookUrl.trim()}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A264A] disabled:opacity-50 whitespace-nowrap"
            >
              Test Webhook
            </button>
          </div>
        </div>
      </form>

      {/* VIP & Mute Rules Side-by-Side */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-6">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">VIP Senders &amp; Keywords</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Always elevated to Priority.</p>

          <form onSubmit={handleAddVip} className="mt-3 flex gap-2">
            <input
              type="text"
              aria-label="Add VIP sender or keyword"
              value={newVip}
              onChange={(e) => setNewVip(e.target.value)}
              placeholder="email@domain.com or keyword"
              className="min-w-0 flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1124] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 whitespace-nowrap"
            >
              Add VIP
            </button>
          </form>

          <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-800 text-xs">
            {config.vipSenders.map((sender) => (
              <li key={sender} className="flex items-center justify-between py-2">
                <span className="font-mono text-slate-800 dark:text-slate-200">{sender}</span>
                <button
                  type="button"
                  onClick={() =>
                    onSaveConfig({
                      ...config,
                      vipSenders: config.vipSenders.filter((s) => s !== sender),
                    })
                  }
                  aria-label={`Remove VIP sender ${sender}`}
                  className="text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
            {config.vipKeywords.map((kw) => (
              <li key={kw} className="flex items-center justify-between py-2">
                <span className="text-slate-800 dark:text-slate-200">
                  Keyword: <strong className="font-medium">{kw}</strong>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onSaveConfig({
                      ...config,
                      vipKeywords: config.vipKeywords.filter((k) => k !== kw),
                    })
                  }
                  aria-label={`Remove VIP keyword ${kw}`}
                  className="text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
            {config.vipSenders.length === 0 && config.vipKeywords.length === 0 && (
              <li className="py-2 text-slate-500 dark:text-slate-400">No VIP rules configured.</li>
            )}
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-6">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Muted Senders</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Always routed to Noise.</p>

          <form onSubmit={handleAddMute} className="mt-3 flex gap-2">
            <input
              type="text"
              aria-label="Add muted sender or domain"
              value={newMute}
              onChange={(e) => setNewMute(e.target.value)}
              placeholder="promo@sender.com or domain"
              className="min-w-0 flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1124] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="rounded-xl bg-slate-900 dark:bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-indigo-500 whitespace-nowrap"
            >
              Mute
            </button>
          </form>

          <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-800 text-xs">
            {config.mutedSenders.map((sender) => (
              <li key={sender} className="flex items-center justify-between py-2">
                <span className="font-mono text-slate-800 dark:text-slate-200">{sender}</span>
                <button
                  type="button"
                  onClick={() =>
                    onSaveConfig({
                      ...config,
                      mutedSenders: config.mutedSenders.filter((s) => s !== sender),
                    })
                  }
                  aria-label={`Unmute sender ${sender}`}
                  className="text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
            {config.mutedSenders.length === 0 && (
              <li className="py-2 text-slate-500 dark:text-slate-400">No muted senders configured.</li>
            )}
          </ul>
        </section>
      </div>

      {/* Learned Feedback Overrides */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-6">
        <div className="mb-3 flex items-baseline justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Learned Classification Feedback
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Overrides saved when you reclassify a message.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {overrides.length} rules
          </span>
        </div>

        {overrides.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">No learned overrides yet.</p>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
            {overrides.map((ovr) => (
              <li key={ovr.id} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <span className="font-mono text-slate-900 dark:text-slate-100">{ovr.pattern}</span>
                  <span className="mx-2 text-slate-400">→</span>
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                    {ovr.targetCategory}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveOverride(ovr.id)}
                  aria-label={`Delete learned rule for ${ovr.pattern}`}
                  className="text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Privacy Policy & Data Deletion Controls */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-6 space-y-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Privacy Policy &amp; Data Deletion Controls
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              SignalPost requests only read-only inbox access, redacts card/OTP patterns before AI summarization, never persists full raw email bodies, and isolates every user&apos;s cloud records behind strict per-user Firestore security rules. You can revoke inbox access or wipe all stored local and cloud data anytime.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 dark:border-slate-800 pt-4">
          <div>
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Delete All Stored Email Summaries, Deadlines &amp; Local State
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Permanently removes your digests, task states, chat history, and disconnects active sessions.
            </div>
          </div>

          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={deletingData}
                onClick={() => void handleConfirmDeleteAll()}
                className="rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60 whitespace-nowrap"
              >
                {deletingData ? 'Deleting…' : 'Confirm Delete All Data'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50/70 dark:bg-rose-950/30 px-3.5 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/50 whitespace-nowrap"
            >
              Delete All My Data
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
