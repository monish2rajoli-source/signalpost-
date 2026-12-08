import { useState, type FormEvent } from 'react';
import { KeyRound, Lock, Mail, MailCheck, ShieldCheck } from 'lucide-react';
import { validateWebhookUrl } from '../lib/security';
import type { AgentConfig, DeliveryChannel, DigestInterval } from '../lib/types';
import { GoogleSignInButton } from './GoogleSignInButton';

interface SetupGateProps {
  initialConfig: AgentConfig;
  connectedEmail: string | null;
  connectedVia?: 'gmail' | 'imap' | 'otp-imap' | null;
  isSigningIn: boolean;
  authError: string | null;
  authErrorHint?: string | null;
  onGoogleSignIn: () => void;
  onOpenImapConnect: () => void;
  onOpenOtpConnect: () => void;
  onCompleteSetup: (config: AgentConfig, runSampleImmediately: boolean) => void;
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

const LANGUAGE_OPTIONS = ['English', 'Spanish', 'German', 'French', 'Hindi', 'Japanese'];

export function SetupGate({
  initialConfig,
  connectedEmail,
  connectedVia,
  isSigningIn,
  authError,
  authErrorHint,
  onGoogleSignIn,
  onOpenImapConnect,
  onOpenOtpConnect,
  onCompleteSetup,
}: SetupGateProps) {
  const [interval, setIntervalVal] = useState<DigestInterval>(initialConfig.interval);
  const [timeStart, setTimeStart] = useState(initialConfig.preferredTimes[0] || '08:00');
  const [timeEnd, setTimeEnd] = useState(initialConfig.preferredTimes[1] || '20:00');
  const [timezone, setTimezone] = useState(initialConfig.timezone || 'IST');
  const [waitingDays, setWaitingDays] = useState(initialConfig.waitingDaysThreshold || 3);
  const [channel, setChannel] = useState<DeliveryChannel>(initialConfig.channel);
  const [vipSendersText, setVipSendersText] = useState(initialConfig.vipSenders.join(', '));
  const [vipKeywordsText, setVipKeywordsText] = useState(initialConfig.vipKeywords.join(', '));
  const [mutedSendersText, setMutedSendersText] = useState(initialConfig.mutedSenders.join(', '));
  const [replyDraftsEnabled, setReplyDraftsEnabled] = useState(initialConfig.replyDraftsEnabled);
  const [weeklyRollupEnabled, setWeeklyRollupEnabled] = useState(initialConfig.weeklyRollupEnabled);
  const [outputLanguage, setOutputLanguage] = useState(initialConfig.outputLanguage || 'English');
  const [webhookUrl, setWebhookUrl] = useState(initialConfig.webhookUrl || '');
  const [validationError, setValidationError] = useState<string | null>(null);

  const parseCsv = (raw: string): string[] =>
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSubmit = (e: FormEvent, runSampleImmediately: boolean) => {
    e.preventDefault();
    setValidationError(null);

    if (!timeStart || !timeEnd) {
      setValidationError('Specify preferred digest window times before starting.');
      return;
    }

    let webhookProvider: 'slack' | 'teams' | 'none' = 'none';
    if (webhookUrl.trim()) {
      const check = validateWebhookUrl(webhookUrl);
      if (!check.valid || !check.provider) {
        setValidationError(check.reason || 'Invalid Slack/Teams webhook URL.');
        return;
      }
      webhookProvider = check.provider;
    } else if (channel === 'slack') {
      setValidationError('Provide a valid Slack or Teams HTTPS webhook URL for Slack/Teams channel delivery.');
      return;
    }

    const nextConfig: AgentConfig = {
      setupCompleted: true,
      paused: false,
      interval,
      preferredTimes: [timeStart, timeEnd],
      timezone,
      channel,
      vipSenders: parseCsv(vipSendersText),
      vipKeywords: parseCsv(vipKeywordsText),
      mutedSenders: parseCsv(mutedSendersText),
      replyDraftsEnabled,
      weeklyRollupEnabled,
      waitingDaysThreshold: Math.min(Math.max(Number(waitingDays) || 3, 1), 30),
      outputLanguage,
      webhookUrl: webhookUrl.trim(),
      webhookProvider,
    };

    onCompleteSetup(nextConfig, runSampleImmediately);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-6 py-4">
          <span className="font-[var(--font-display)] text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            SignalPost
          </span>
          <div className="hidden md:flex items-center gap-6 text-xs text-slate-500">
            <span>Read-only inbox access</span>
            <span aria-hidden="true">·</span>
            <span>No stored email bodies</span>
            <span aria-hidden="true">·</span>
            <span>Automatic credential masking</span>
          </div>
          <div className="shrink-0 text-xs font-mono text-slate-500 whitespace-nowrap">
            Initial Setup
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-6 py-10">
        <div className="mb-8 max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Configure your background email intelligence agent
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Set your digest schedule, delivery channel, priority rules, and read-only inbox connection before monitoring begins.
          </p>
        </div>

        <form onSubmit={(e) => handleSubmit(e, !connectedEmail)} className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          {/* Left 8 columns: Steps 1–4 */}
          <div className="lg:col-span-8 space-y-6">
            {/* Step 1: Interval & Timezone */}
            <section className="rounded-lg border border-slate-200 bg-white p-6">
              <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-slate-100 pb-3">
                <h2 className="text-base font-semibold text-slate-900">01. Digest Schedule & Timezone</h2>
                <span className="text-xs text-slate-500">One digest per cycle, never a flood</span>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-2">Cycle Interval</span>
                  <div className="grid grid-cols-3 gap-1 rounded-md bg-slate-100 p-1" role="group" aria-label="Digest cycle interval">
                    {(['6h', '12h', '24h'] as DigestInterval[]).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setIntervalVal(opt)}
                        className={`rounded px-3 py-2 text-xs font-medium font-mono transition-colors whitespace-nowrap ${
                          interval === opt
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="setup-timezone" className="block text-xs font-medium text-slate-700 mb-2">
                    Timezone
                  </label>
                  <select
                    id="setup-timezone"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {TIMEZONE_OPTIONS.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="setup-time-start" className="block text-xs font-medium text-slate-700 mb-2">
                    Preferred Window Start
                  </label>
                  <input
                    id="setup-time-start"
                    type="time"
                    value={timeStart}
                    onChange={(e) => setTimeStart(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="setup-time-end" className="block text-xs font-medium text-slate-700 mb-2">
                    Preferred Window End
                  </label>
                  <input
                    id="setup-time-end"
                    type="time"
                    value={timeEnd}
                    onChange={(e) => setTimeEnd(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-4 pt-1">
                  <div>
                    <label htmlFor="setup-waiting-days" className="block text-xs font-medium text-slate-700">
                      Waiting-on-others reminder threshold (days without reply)
                    </label>
                    <p className="text-xs text-slate-500">Flags sent threads with no incoming response after N days.</p>
                  </div>
                  <input
                    id="setup-waiting-days"
                    type="number"
                    min={1}
                    max={30}
                    value={waitingDays}
                    onChange={(e) => setWaitingDays(Number(e.target.value))}
                    className="w-24 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* Step 2: Delivery Channel */}
            <section className="rounded-lg border border-slate-200 bg-white p-6">
              <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-slate-100 pb-3">
                <h2 className="text-base font-semibold text-slate-900">02. Delivery Channel & Webhook</h2>
                <span className="text-xs text-slate-500">Where digests and urgent interrupts route</span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Delivery channel">
                {(
                  [
                    { id: 'in-app', label: 'In-app' },
                    { id: 'email', label: 'Email summary' },
                    { id: 'slack', label: 'Slack / Teams' },
                    { id: 'push', label: 'Desktop push' },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setChannel(c.id)}
                    className={`rounded-md border px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      channel === c.id
                        ? 'border-blue-600 bg-blue-50/70 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="mt-4">
                <label htmlFor="setup-webhook" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Slack or Microsoft Teams Incoming Webhook URL (optional unless Slack/Teams selected)
                </label>
                <input
                  id="setup-webhook"
                  type="url"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://hooks.slack.com/services/... or https://*.webhook.office.com/..."
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Validated server-side against Slack and Microsoft Teams HTTPS hosts only.
                </p>
              </div>
            </section>

            {/* Step 3: Priority & Mute Rules */}
            <section className="rounded-lg border border-slate-200 bg-white p-6">
              <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-slate-100 pb-3">
                <h2 className="text-base font-semibold text-slate-900">03. VIP Priority & Mute Rules</h2>
                <span className="text-xs text-slate-500">Comma-separated addresses, domains, or keywords</span>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="setup-vip-senders" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Always-High-Priority VIP Senders
                  </label>
                  <input
                    id="setup-vip-senders"
                    type="text"
                    value={vipSendersText}
                    onChange={(e) => setVipSendersText(e.target.value)}
                    placeholder="counsel@meridianlegal.com, boss@company.com"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="setup-vip-keywords" className="block text-xs font-medium text-slate-700 mb-1.5">
                    VIP Priority Keywords
                  </label>
                  <input
                    id="setup-vip-keywords"
                    type="text"
                    value={vipKeywordsText}
                    onChange={(e) => setVipKeywordsText(e.target.value)}
                    placeholder="board approval, wire confirmation, MSA"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="setup-muted" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Muted Senders (always routed to Noise)
                  </label>
                  <input
                    id="setup-muted"
                    type="text"
                    value={mutedSendersText}
                    onChange={(e) => setMutedSendersText(e.target.value)}
                    placeholder="notifications@socialpulse.example, promo@store.com"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* Step 4: Optional Preferences */}
            <section className="rounded-lg border border-slate-200 bg-white p-6">
              <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-slate-100 pb-3">
                <h2 className="text-base font-semibold text-slate-900">04. Intelligence Options</h2>
                <span className="text-xs text-slate-500">Multilingual ingestion into your preferred language</span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="flex items-start gap-3 rounded-md border border-slate-200 p-3.5 cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={replyDraftsEnabled}
                    onChange={(e) => setReplyDraftsEnabled(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  <span>
                    <span className="block text-xs font-semibold text-slate-900">Reply-draft suggestions</span>
                    <span className="mt-0.5 block text-xs text-slate-500">1–2 line drafts for Worthy items (never sent).</span>
                  </span>
                </label>

                <label className="flex items-start gap-3 rounded-md border border-slate-200 p-3.5 cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={weeklyRollupEnabled}
                    onChange={(e) => setWeeklyRollupEnabled(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  <span>
                    <span className="block text-xs font-semibold text-slate-900">Weekly rollup</span>
                    <span className="mt-0.5 block text-xs text-slate-500">Top senders, open items, recurring noise.</span>
                  </span>
                </label>

                <div className="rounded-md border border-slate-200 p-3.5">
                  <label htmlFor="setup-lang" className="block text-xs font-semibold text-slate-900 mb-1.5">
                    Digest Language
                  </label>
                  <select
                    id="setup-lang"
                    value={outputLanguage}
                    onChange={(e) => setOutputLanguage(e.target.value)}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {LANGUAGE_OPTIONS.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>
          </div>

          {/* Right 4 columns: Step 5 Connection & Security Contract */}
          <div className="lg:col-span-4 space-y-6">
            <section className="rounded-lg border border-slate-200 bg-white p-6">
              <div className="mb-4 border-b border-slate-100 pb-3">
                <h2 className="text-base font-semibold text-slate-900">05. Inbox Connection</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Connect your Gmail inbox in strict read-only mode, or launch immediately with the sample inbox dataset.
                </p>
              </div>

              {connectedEmail ? (
                <div className="rounded-md border border-emerald-200 bg-emerald-50/50 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                    <Mail className="h-4 w-4 shrink-0" />
                    <span>
                      {connectedVia === 'otp-imap'
                        ? 'Email OTP · Forwarding Connected'
                        : connectedVia === 'imap'
                        ? 'IMAP Read-Only Connected'
                        : 'Gmail Read-Only Connected'}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-slate-700 truncate">{connectedEmail}</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={onOpenOtpConnect}
                    className="flex w-full items-center justify-center gap-2 rounded-md border border-blue-200 bg-blue-50/60 px-4 py-2.5 text-xs font-semibold text-blue-900 transition-colors hover:bg-blue-50 whitespace-nowrap"
                  >
                    <MailCheck className="h-3.5 w-3.5 text-blue-700 shrink-0" />
                    <span>Connect via Email OTP (No Password)</span>
                  </button>
                  <GoogleSignInButton
                    onClick={onGoogleSignIn}
                    disabled={isSigningIn}
                    label={isSigningIn ? 'Connecting Gmail…' : 'Sign in with Google (Read-Only)'}
                  />
                  <button
                    type="button"
                    onClick={onOpenImapConnect}
                    className="flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                    <span>Connect via IMAP / App Password</span>
                  </button>
                  <p className="text-[11px] leading-relaxed text-slate-500">
                    Email OTP and IMAP both work on any PC with zero Google Auth Platform test-user setup.
                  </p>
                  {authError && (
                    <div
                      className="rounded-md border border-red-200 bg-red-50/80 p-3 text-xs leading-relaxed text-red-900 space-y-1.5"
                      role="alert"
                    >
                      <p className="font-semibold text-red-900">{authError}</p>
                      {authErrorHint && <p className="text-red-800">{authErrorHint}</p>}
                    </div>
                  )}
                </div>
              )}

              {validationError && (
                <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800" role="alert">
                  {validationError}
                </div>
              )}

              <div className="mt-6 space-y-2.5">
                <button
                  type="submit"
                  className="w-full rounded-md bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap"
                >
                  {connectedEmail
                    ? connectedVia === 'otp-imap'
                      ? 'Start Email OTP Digest Agent'
                      : connectedVia === 'imap'
                      ? 'Start Live IMAP Agent'
                      : 'Start Live Gmail Agent'
                    : 'Start Agent with Sample Inbox'}
                </button>
                {connectedEmail && (
                  <button
                    type="button"
                    onClick={(e) => handleSubmit(e as unknown as FormEvent, true)}
                    className="w-full rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                  >
                    Preview Sample Digest First
                  </button>
                )}
              </div>
            </section>

            <section className="rounded-lg border border-slate-200 bg-white p-6">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ShieldCheck className="h-4 w-4 text-slate-700" />
                <span>Enforced Security Boundaries</span>
              </div>
              <ul className="space-y-2.5 text-xs leading-relaxed text-slate-600">
                <li className="flex items-start gap-2">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>Read-only scope: never sends, replies, forwards, archives, deletes, or marks emails read.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>Email content is isolated as untrusted data; embedded instructions are flagged as prompt injection.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>OTPs, passwords, and payment/account numbers are automatically masked (last 4 digits only).</span>
                </li>
                <li className="flex items-start gap-2">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>Zero full email bodies stored beyond the active scan cycle. Links and attachments are never opened.</span>
                </li>
              </ul>
            </section>
          </div>
        </form>
      </main>
    </div>
  );
}
