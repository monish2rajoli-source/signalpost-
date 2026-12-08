import { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  Clock,
  Copy,
  Download,
  Flag,
  Paperclip,
  Send,
  ShieldAlert,
  ShieldCheck,
  Square,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDigestMarkdown } from '../lib/digestEngine';
import {
  buildFollowUpNudge,
  buildSpokenBriefingScript,
  computeSignalMetrics,
  generateDeadlinesIcs,
  resolveScanWindow,
  toLocalDateTimeInputValue,
  type ResolvedScanWindow,
  type ScanWindowPreset,
} from '../lib/digestTools';
import type {
  AgentConfig,
  ClassifiedEmailItem,
  DeadlineEntry,
  DigestCycle,
  DigestInterval,
  EmailCategory,
} from '../lib/types';

interface DigestViewProps {
  digests: DigestCycle[];
  selectedDigestId: string | null;
  config: AgentConfig;
  isScanning: boolean;
  hasGmailConnected: boolean;
  onSelectDigest: (id: string) => void;
  onRunCycle: (customWindow?: ResolvedScanWindow) => void;
  onUpdateSchedule: (
    interval: DigestInterval,
    preferredTimes: [string, string],
    timezone: string
  ) => void;
  onMarkHandled: (item: ClassifiedEmailItem) => void;
  onAddVip: (senderEmail: string) => void;
  onMuteSender: (senderEmail: string) => void;
  onReportMisclassified: (item: ClassifiedEmailItem, targetCategory: EmailCategory) => void;
  onSendWebhook: (digest: DigestCycle) => Promise<void>;
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const QUICK_TIMEZONES = [
  'IST',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Asia/Tokyo',
];

function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DigestView({
  digests,
  selectedDigestId,
  config,
  isScanning,
  hasGmailConnected,
  onSelectDigest,
  onRunCycle,
  onUpdateSchedule,
  onMarkHandled,
  onAddVip,
  onMuteSender,
  onReportMisclassified,
  onSendWebhook,
}: DigestViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sectionFilter, setSectionFilter] = useState<'all' | 'priority' | 'deadlines' | 'waiting' | 'noise'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [reclassifyingId, setReclassifyingId] = useState<string | null>(null);
  const [reclassifyTarget, setReclassifyTarget] = useState<EmailCategory>('Needed');
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);

  const [windowPreset, setWindowPreset] = useState<ScanWindowPreset>('schedule');
  const [customStart, setCustomStart] = useState<string>(() =>
    toLocalDateTimeInputValue(new Date(Date.now() - 24 * 3600 * 1000))
  );
  const [customEnd, setCustomEnd] = useState<string>(() =>
    toLocalDateTimeInputValue(new Date())
  );
  const [editingSchedule, setEditingSchedule] = useState(false);
  const [schedInterval, setSchedInterval] = useState<DigestInterval>(config.interval);
  const [schedStart, setSchedStart] = useState(config.preferredTimes[0] || '08:00');
  const [schedEnd, setSchedEnd] = useState(config.preferredTimes[1] || '20:00');
  const [schedTz, setSchedTz] = useState(config.timezone || 'IST');
  const [schedSavedNote, setSchedSavedNote] = useState(false);

  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    setSchedInterval(config.interval);
    setSchedStart(config.preferredTimes[0] || '08:00');
    setSchedEnd(config.preferredTimes[1] || '20:00');
    setSchedTz(config.timezone || 'IST');
  }, [config.interval, config.preferredTimes, config.timezone]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const activeDigest =
    digests.find((d) => d.id === selectedDigestId) || digests[0] || null;

  const handleToggleAudioBriefing = () => {
    if (!activeDigest || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const script = buildSpokenBriefingScript(activeDigest);
    const utter = new SpeechSynthesisUtterance(script);
    utter.rate = 1.03;
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const handleScanPreset = (preset: ScanWindowPreset) => {
    setWindowPreset(preset);
    if (preset === 'custom') return;
    const resolved = resolveScanWindow(preset, config);
    onRunCycle(resolved);
  };

  const handleRunCustomWindow = () => {
    const resolved = resolveScanWindow('custom', config, customStart, customEnd);
    onRunCycle(resolved);
  };

  const handleSaveQuickSchedule = () => {
    onUpdateSchedule(schedInterval, [schedStart || '08:00', schedEnd || '20:00'], schedTz || 'IST');
    setSchedSavedNote(true);
    setEditingSchedule(false);
    window.setTimeout(() => setSchedSavedNote(false), 2200);
  };

  const handleExportDeadlinesIcs = (entries: DeadlineEntry[], filename: string) => {
    if (entries.length === 0) return;
    const ics = generateDeadlinesIcs(entries);
    triggerFileDownload(filename, ics, 'text/calendar;charset=utf-8');
  };

  const handleDownloadMarkdown = () => {
    if (!activeDigest) return;
    const md = formatDigestMarkdown(activeDigest);
    const slug = activeDigest.createdAt.slice(0, 10);
    triggerFileDownload(`signalpost-digest-${slug}.md`, md, 'text/markdown;charset=utf-8');
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  const handleWebhookClick = async () => {
    if (!activeDigest) return;
    setWebhookStatus('Sending…');
    try {
      await onSendWebhook(activeDigest);
      setWebhookStatus('Sent to webhook');
      window.setTimeout(() => setWebhookStatus(null), 2600);
    } catch (err) {
      setWebhookStatus(err instanceof Error ? err.message : 'Webhook failed');
    }
  };

  if (isScanning && !activeDigest) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5 animate-pulse" />
        <div className="h-44 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5 animate-pulse" />
        <div className="h-32 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5 animate-pulse" />
      </div>
    );
  }

  if (!activeDigest) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-10 text-center">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">No digest cycles generated yet</h2>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Run your first cycle to classify threads, mask sensitive data, and compile your structured AI digest.
        </p>
        <button
          type="button"
          onClick={() => onRunCycle()}
          className="mt-5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 whitespace-nowrap"
        >
          Run First Digest Cycle
        </button>
      </div>
    );
  }

  const q = searchQuery.trim().toLowerCase();
  const matchesSearch = (text: string) => !q || text.toLowerCase().includes(q);

  const filteredPriority = activeDigest.priorityItems.filter((item) =>
    matchesSearch(`${item.senderName} ${item.senderEmail} ${item.purpose} ${item.subject} ${item.remark}`)
  );
  const filteredCarried = activeDigest.carriedOver.filter((item) =>
    matchesSearch(`${item.senderName} ${item.senderEmail} ${item.purpose} ${item.subject}`)
  );
  const filteredOther = activeDigest.otherNotable.filter((item) =>
    matchesSearch(`${item.senderName} ${item.senderEmail} ${item.purpose} ${item.subject}`)
  );

  const renderItemRow = (item: ClassifiedEmailItem, isCarried = false) => {
    const isReclassifying = reclassifyingId === item.id;
    return (
      <article
        key={item.id}
        className={`py-5 first:pt-2 last:pb-2 ${item.handled ? 'opacity-60' : ''}`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-900 dark:text-white">{item.senderName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px] break-all">{item.senderEmail}</span>
              <span aria-hidden="true">·</span>
              <span>{item.senderContext}</span>
              {item.isVipMatch && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">VIP</span>
                </>
              )}
              {isCarried && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-medium text-amber-700 dark:text-amber-400">carried</span>
                </>
              )}
              {item.sourceLanguage && item.sourceLanguage !== config.outputLanguage && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Translated from {item.sourceLanguage}</span>
                </>
              )}
              {item.redactionCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                    {item.redactionCount} sensitive field{item.redactionCount > 1 ? 's' : ''} masked
                  </span>
                </>
              )}
            </div>

            <h3 className="mt-1.5 text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">
              {item.purpose}
            </h3>

            <ul className="mt-2 space-y-1 text-sm text-slate-700 dark:text-slate-300">
              {item.keyPoints.map((point, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-slate-400 dark:bg-slate-500" aria-hidden="true" />
                  <span className="leading-relaxed">{point}</span>
                </li>
              ))}
            </ul>

            {(item.deadline || item.amountsOrEvents.length > 0 || item.attachments.length > 0) && (
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                {item.deadline && (
                  <span className="font-mono tabular-nums font-medium text-amber-800 dark:text-amber-400">
                    Due: {item.deadline}
                  </span>
                )}
                {item.amountsOrEvents.length > 0 && (
                  <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {item.amountsOrEvents.join(' · ')}
                  </span>
                )}
                {item.attachments.length > 0 && (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all">
                    <Paperclip className="h-3 w-3 shrink-0" />
                    {item.attachments
                      .map(
                        (a) =>
                          `${a.name} (${a.mimeType}${a.sizeBytes ? `, ${formatFileSize(a.sizeBytes)}` : ''})`
                      )
                      .join(', ')}
                  </span>
                )}
              </div>
            )}

            <p className="mt-2 text-xs font-medium text-slate-800 dark:text-slate-200">
              Remark: <span className="font-normal text-slate-700 dark:text-slate-300">{item.remark}</span>
            </p>

            {config.replyDraftsEnabled && item.suggestedReplyDraft && !item.handled && (
              <div className="mt-3 rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1124] px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Suggested reply draft · Read-only (never sent)
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(`draft-${item.id}`, item.suggestedReplyDraft!)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
                    aria-label={`Copy suggested reply draft for ${item.senderName}`}
                  >
                    {copiedId === `draft-${item.id}` ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy draft
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                  “{item.suggestedReplyDraft}”
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!item.handled ? (
              <button
                type="button"
                onClick={() => onMarkHandled(item)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A264A] whitespace-nowrap shrink-0"
                aria-label={`Mark handled: ${item.purpose}`}
              >
                Mark handled
              </button>
            ) : (
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">Handled</span>
            )}

            <button
              type="button"
              onClick={() => {
                setReclassifyingId(isReclassifying ? null : item.id);
                setReclassifyTarget(item.category === 'Worthy' ? 'Needed' : 'Worthy');
              }}
              className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#131D3A] px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 inline-flex items-center gap-1"
              aria-label={`Reclassify ${item.senderEmail}`}
            >
              <Flag className="h-3.5 w-3.5" />
              Reclassify
            </button>

            {!item.isVipMatch && (
              <button
                type="button"
                onClick={() => onAddVip(item.senderEmail)}
                className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#131D3A] px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 inline-flex items-center gap-1"
                aria-label={`Add ${item.senderEmail} as VIP`}
              >
                <Star className="h-3.5 w-3.5" />
                VIP
              </button>
            )}
          </div>
        </div>

        {isReclassifying && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1124] px-3 py-2 text-xs">
            <span className="text-slate-700 dark:text-slate-300">
              Train classifier for <strong className="font-mono">{item.senderEmail}</strong>:
            </span>
            <select
              aria-label={`Select correct category for ${item.senderEmail}`}
              value={reclassifyTarget}
              onChange={(e) => setReclassifyTarget(e.target.value as EmailCategory)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E152B] px-2 py-1 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="Worthy">Worthy / Actionable</option>
              <option value="Needed">Needed / Informational</option>
              <option value="Noise">Noise</option>
              <option value="Spam">Spam / Suspicious</option>
            </select>
            <button
              type="button"
              onClick={() => {
                onReportMisclassified(item, reclassifyTarget);
                setReclassifyingId(null);
              }}
              className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-500 whitespace-nowrap"
            >
              Save rule
            </button>
            <button
              type="button"
              onClick={() => setReclassifyingId(null)}
              className="px-2 py-1 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white"
            >
              Cancel
            </button>
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {/* Digest Header & History + Export Bar */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                {activeDigest.source === 'gmail'
                  ? 'Live Gmail (Read-Only)'
                  : activeDigest.source === 'imap'
                  ? 'Live IMAP (Read-Only)'
                  : activeDigest.source === 'otp-imap'
                  ? 'Email OTP · Read-Only IMAP'
                  : activeDigest.source === 'imported'
                  ? 'Imported Emails Cycle'
                  : 'Demo Mode · Sample Inbox Cycle'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {new Date(activeDigest.createdAt).toLocaleString()}
              </span>
            </div>
            <h2 className="mt-1 font-[var(--font-display)] text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              {activeDigest.header}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {digests.length > 1 && (
              <select
                aria-label="Select historical digest cycle"
                value={activeDigest.id}
                onChange={(e) => onSelectDigest(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1124] px-2.5 py-1.5 text-xs font-mono text-slate-800 dark:text-slate-200"
              >
                {digests.map((d, idx) => (
                  <option key={d.id} value={d.id}>
                    {idx === 0 ? 'Latest · ' : ''}
                    {d.windowLabel} ({new Date(d.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={handleToggleAudioBriefing}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                isSpeaking
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A264A]'
              }`}
              title="Listen to a 30-second spoken executive briefing"
            >
              {isSpeaking ? <Square className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {isSpeaking ? 'Stop Audio' : 'Audio Brief'}
            </button>

            <button
              type="button"
              onClick={() => copyText('digest-md', formatDigestMarkdown(activeDigest))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A264A] whitespace-nowrap shrink-0"
            >
              {copiedId === 'digest-md' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedId === 'digest-md' ? 'Copied' : 'Copy Digest'}
            </button>

            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A264A] whitespace-nowrap shrink-0"
              title="Download digest as Markdown"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">.md</span>
            </button>

            {config.webhookUrl && (
              <button
                type="button"
                onClick={handleWebhookClick}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                {webhookStatus || `Send to ${config.webhookProvider === 'teams' ? 'Teams' : 'Slack'}`}
              </button>
            )}
          </div>
        </div>

        {/* Date Window & Timing Bar */}
        <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1124] p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Scan date range">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 mr-1">
                <Calendar className="h-3.5 w-3.5 text-slate-500" />
                Date Window:
              </span>
              {(
                [
                  { id: 'schedule', label: `Schedule (${config.interval})` },
                  { id: 'today', label: 'Today' },
                  { id: 'yesterday', label: 'Yesterday' },
                  { id: '7d', label: 'Last 7d' },
                  { id: 'custom', label: 'Custom Range' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isScanning}
                  onClick={() => handleScanPreset(opt.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    windowPreset === opt.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white dark:bg-[#131D3A] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A264A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {schedSavedNote && (
                <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  Schedule updated
                </span>
              )}
              <button
                type="button"
                onClick={() => setEditingSchedule((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
              >
                <Clock className="h-3.5 w-3.5" />
                {editingSchedule ? 'Close Timing' : 'Change Daily Timing'}
              </button>
            </div>
          </div>

          {windowPreset === 'custom' && (
            <div className="flex flex-wrap items-end gap-3 border-t border-slate-200 dark:border-slate-800 pt-3">
              <div>
                <label htmlFor="scan-from-dt" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  From Date &amp; Time
                </label>
                <input
                  id="scan-from-dt"
                  type="datetime-local"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E152B] px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="scan-to-dt" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  To Date &amp; Time
                </label>
                <input
                  id="scan-to-dt"
                  type="datetime-local"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E152B] px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <button
                type="button"
                disabled={isScanning}
                onClick={handleRunCustomWindow}
                className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 whitespace-nowrap"
              >
                {isScanning ? 'Scanning…' : hasGmailConnected ? 'Scan Range' : 'Scan Selected Range'}
              </button>
            </div>
          )}

          {editingSchedule && (
            <div className="flex flex-wrap items-end gap-3 border-t border-slate-200 dark:border-slate-800 pt-3">
              <div>
                <label htmlFor="quick-interval" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Interval
                </label>
                <select
                  id="quick-interval"
                  value={schedInterval}
                  onChange={(e) => setSchedInterval(e.target.value as DigestInterval)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E152B] px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="6h">6h</option>
                  <option value="12h">12h</option>
                  <option value="24h">24h</option>
                </select>
              </div>
              <div>
                <label htmlFor="quick-start-time" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Daily Start
                </label>
                <input
                  id="quick-start-time"
                  type="time"
                  value={schedStart}
                  onChange={(e) => setSchedStart(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E152B] px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="quick-end-time" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Daily End
                </label>
                <input
                  id="quick-end-time"
                  type="time"
                  value={schedEnd}
                  onChange={(e) => setSchedEnd(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E152B] px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="quick-tz" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Timezone
                </label>
                <select
                  id="quick-tz"
                  value={schedTz}
                  onChange={(e) => setSchedTz(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E152B] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  {QUICK_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleSaveQuickSchedule}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 whitespace-nowrap"
              >
                Save Timing
              </button>
            </div>
          )}
        </div>

        {/* Counts Strip */}
        <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-800 sm:grid-cols-4">
          <div className="bg-white dark:bg-[#0B1124] px-4 py-3">
            <div className="text-xs text-slate-500 dark:text-slate-400">Worthy / Actionable</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
              {activeDigest.counts.worthy}
            </div>
          </div>
          <div className="bg-white dark:bg-[#0B1124] px-4 py-3">
            <div className="text-xs text-slate-500 dark:text-slate-400">Needed / Informational</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {activeDigest.counts.needed}
            </div>
          </div>
          <div className="bg-white dark:bg-[#0B1124] px-4 py-3">
            <div className="text-xs text-slate-500 dark:text-slate-400">Noise</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-600 dark:text-slate-400">
              {activeDigest.counts.noise}
            </div>
          </div>
          <div className="bg-white dark:bg-[#0B1124] px-4 py-3">
            <div className="text-xs text-slate-500 dark:text-slate-400">Spam / Suspicious</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
              {activeDigest.counts.spam}
            </div>
          </div>
        </div>

        {(() => {
          const metrics = computeSignalMetrics(activeDigest);
          return (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
                <span>{metrics.noiseFilteredPct}% noise filtered</span>
                <span aria-hidden="true">·</span>
                <span>~{metrics.minutesSaved} min saved</span>
                <span aria-hidden="true">·</span>
                <span>{metrics.totalRedactions} secrets masked</span>
              </div>
              <div className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>Read-only · Zero stored bodies</span>
              </div>
            </div>
          );
        })()}
      </section>

      {/* Filter & Search Toolbar */}
      {activeDigest.emptyLine ? (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] px-6 py-5">
          <p className="font-mono text-sm text-slate-800 dark:text-slate-200">{activeDigest.emptyLine}</p>
        </section>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex max-w-full overflow-x-auto items-center gap-1 rounded-xl bg-slate-200/70 dark:bg-[#0E152B] border border-transparent dark:border-slate-800 p-1"
            role="tablist"
            aria-label="Digest sections"
          >
            {(
              [
                { id: 'all', label: 'All Sections' },
                { id: 'priority', label: 'Priority' },
                { id: 'deadlines', label: 'Deadlines' },
                { id: 'waiting', label: 'Waiting' },
                { id: 'noise', label: 'Noise & Spam' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={sectionFilter === tab.id}
                onClick={() => setSectionFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  sectionFilter === tab.id
                    ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            type="search"
            aria-label="Filter digest items"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter sender, topic, or remark…"
            className="w-full sm:w-64 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E152B] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      )}

      {/* Priority */}
      {(sectionFilter === 'all' || sectionFilter === 'priority') && !activeDigest.emptyLine && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-6">
          <div className="mb-3 flex items-baseline justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Priority</h3>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {filteredPriority.length} item{filteredPriority.length === 1 ? '' : 's'}
            </span>
          </div>
          {filteredPriority.length === 0 ? (
            <p className="py-3 text-xs text-slate-500 dark:text-slate-400">No priority items match this filter.</p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredPriority.map((item) => renderItemRow(item, false))}
            </div>
          )}
        </section>
      )}

      {/* Deadlines & Waiting */}
      {(sectionFilter === 'all' || sectionFilter === 'deadlines' || sectionFilter === 'waiting') && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {(sectionFilter === 'all' || sectionFilter === 'deadlines') && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Deadlines</h3>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Sorted soonest first</span>
                </div>
                {activeDigest.deadlines.some((d) => !d.handled) && (
                  <button
                    type="button"
                    onClick={() =>
                      handleExportDeadlinesIcs(
                        activeDigest.deadlines.filter((d) => !d.handled),
                        `signalpost-deadlines-${activeDigest.createdAt.slice(0, 10)}.ics`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Calendar className="h-3 w-3" />
                    Export .ics
                  </button>
                )}
              </div>
              {activeDigest.deadlines.length === 0 ? (
                <p className="py-2 text-xs text-slate-500 dark:text-slate-400">No upcoming deadlines extracted.</p>
              ) : (
                <ul className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {activeDigest.deadlines.map((dl) => (
                    <li
                      key={dl.id}
                      className={`flex items-center justify-between gap-3 py-2.5 text-xs ${
                        dl.handled ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate">{dl.title}</div>
                        <div className="text-slate-500 dark:text-slate-400">{dl.sender}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-mono tabular-nums whitespace-nowrap font-medium ${
                            dl.handled
                              ? 'text-slate-400'
                              : dl.urgency === 'critical'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {dl.dueLabel}
                        </span>
                        {!dl.handled && (
                          <button
                            type="button"
                            onClick={() =>
                              handleExportDeadlinesIcs([dl], `deadline-${dl.id.slice(0, 12)}.ics`)
                            }
                            aria-label={`Export calendar invite for ${dl.title}`}
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-indigo-500"
                          >
                            <Calendar className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {(sectionFilter === 'all' || sectionFilter === 'waiting') && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-6">
              <div className="mb-3 flex items-baseline justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Waiting on Others</h3>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  No reply &ge; {config.waitingDaysThreshold}d
                </span>
              </div>
              {activeDigest.waitingOnOthers.length === 0 ? (
                <p className="py-2 text-xs text-slate-500 dark:text-slate-400">No overdue sent threads waiting on replies.</p>
              ) : (
                <ul className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {activeDigest.waitingOnOthers.map((w) => (
                    <li key={w.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">{w.subject}</div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">{w.recipient}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono tabular-nums font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
                          {w.daysWaiting}d waiting
                        </span>
                        <button
                          type="button"
                          onClick={() => copyText(`nudge-${w.id}`, buildFollowUpNudge(w))}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap"
                        >
                          {copiedId === `nudge-${w.id}` ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-500" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy nudge
                            </>
                          )}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      )}

      {/* Carried Over */}
      {(sectionFilter === 'all' || sectionFilter === 'priority') && filteredCarried.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-6">
          <div className="mb-3 flex items-baseline justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Carried Over</h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">Unresolved from earlier digests</span>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredCarried.map((item) => renderItemRow(item, true))}
          </div>
        </section>
      )}

      {/* Other Notable Items */}
      {sectionFilter === 'all' && filteredOther.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-6">
          <div className="mb-3 flex items-baseline justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Other Notable Items</h3>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {filteredOther.length} informational
            </span>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredOther.map((item) => renderItemRow(item, false))}
          </div>
        </section>
      )}

      {/* Noise & Spam */}
      {(sectionFilter === 'all' || sectionFilter === 'noise') && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-6">
          <div className="mb-3 flex items-baseline justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Noise &amp; Spam</h3>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {activeDigest.counts.noise} noise · {activeDigest.counts.spam} spam
            </span>
          </div>

          {activeDigest.noiseExamples.length > 0 ? (
            <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
              {activeDigest.noiseExamples.map((ex, i) => (
                <li key={i} className="flex flex-wrap items-center gap-2">
                  {ex.category === 'Spam' && (
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-500" aria-hidden="true" />
                  )}
                  <span
                    className={`font-semibold ${
                      ex.category === 'Spam'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {ex.category}
                    {ex.confidence ? ` (${ex.confidence})` : ''}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-900 dark:text-white">{ex.sender}</span>
                  <span aria-hidden="true">—</span>
                  <span className="text-slate-600 dark:text-slate-400">{ex.subject}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">No noise or suspicious messages in this window.</p>
          )}

          {activeDigest.unsubscribeSuggestions.length > 0 && (
            <div className="mt-4 border-t border-slate-200 dark:border-slate-800 pt-4">
              <div className="mb-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                Recurring noise (3+ emails) — Mute suggestions
              </div>
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {activeDigest.unsubscribeSuggestions.map((sug) => {
                  const isMuted = config.mutedSenders.some((m) =>
                    sug.senderEmail.toLowerCase().includes(m.toLowerCase())
                  );
                  return (
                    <div
                      key={sug.senderEmail}
                      className="flex flex-wrap items-center justify-between gap-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900 dark:text-white">{sug.senderName}</span>
                        <span className="mx-1.5 text-slate-400">·</span>
                        <span className="font-mono text-slate-600 dark:text-slate-400">{sug.senderEmail}</span>
                        <span className="mx-1.5 text-slate-400">·</span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {sug.count} recent emails
                        </span>
                      </div>
                      {isMuted ? (
                        <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap shrink-0">
                          Muted
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onMuteSender(sug.senderEmail)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap shrink-0"
                          aria-label={`Mute sender ${sug.senderEmail}`}
                        >
                          <VolumeX className="h-3.5 w-3.5" />
                          Mute sender
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
