import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Laptop,
  Pause,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Terminal,
} from 'lucide-react';
import type { RichEmailItem } from '../lib/previewEmails';
import { PWAInstallButton } from './PWAInstallButton';

interface BotActivityEntry {
  id: string;
  at: string;
  channel: 'telegram' | 'scheduler' | 'console';
  command: string;
  summary: string;
}

interface BotStatusResponse {
  telegramConfigured: boolean;
  telegramConnected: boolean;
  botUsername: string | null;
  botName: string | null;
  chatIdConfigured: boolean;
  chatIdHint: string;
  linkedEmail: string | null;
  linkedMode: 'gmail' | 'imap' | 'otp' | null;
  mailboxConfigured: boolean;
  mailboxHint: string;
  aiConfigured: boolean;
  pollingActive: boolean;
  schedulerActive: boolean;
  paused: boolean;
  intervalMinutes: number;
  lastScanAt: string | null;
  lastPushAt: string | null;
  lastError: string | null;
  recentActivity: BotActivityEntry[];
}

interface BotChatMessage {
  id: string;
  role: 'user' | 'bot';
  text: string;
  intent?: string;
  provider?: string;
  sourceEmailIds?: string[];
  timeLabel: string;
}

interface AiBotViewProps {
  emails: RichEmailItem[];
  isDemoMode: boolean;
  connectedLabel: string;
  statusRefreshKey?: number;
  onSelectEmail: (email: RichEmailItem) => void;
  onNotify: (title: string, description: string, variant?: 'success' | 'info' | 'warning') => void;
}

const QUICK_COMMANDS: Array<{ cmd: string; label: string }> = [
  { cmd: '/digest', label: '/digest' },
  { cmd: '/urgent', label: '/urgent' },
  { cmd: '/deadlines', label: '/deadlines' },
  { cmd: '/unread', label: '/unread' },
  { cmd: '/status', label: '/status' },
  { cmd: '/help', label: '/help' },
];

const ENV_SNIPPET = `TELEGRAM_BOT_TOKEN=<botfather_token>
TELEGRAM_CHAT_ID=<your_chat_id>
BOT_INTERVAL_MINUTES=360`;

function formatTime(iso?: string | null): string {
  if (!iso) return 'Not yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not yet';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function AiBotView({
  emails,
  isDemoMode,
  connectedLabel,
  statusRefreshKey,
  onSelectEmail,
  onNotify,
}: AiBotViewProps) {
  const [status, setStatus] = useState<BotStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [pushingTelegram, setPushingTelegram] = useState(false);
  const [togglingPause, setTogglingPause] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'env' | 'cmd' | null>(null);
  const [mobilePane, setMobilePane] = useState<'chat' | 'devices'>('chat');

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<BotChatMessage[]>(() => [
    {
      id: 'welcome-bot',
      role: 'bot',
      intent: 'start',
      text: [
        'SignalPost AI Bot is online.',
        '',
        'Try a slash command below (/digest, /urgent, /deadlines, /unread) or ask a natural question about your inbox. Once you add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in your server secrets, this exact same AI bot runs 24/7 inside Telegram without keeping a browser open.',
      ].join('\n'),
      timeLabel: formatTime(new Date().toISOString()),
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  const emailById = useMemo(() => {
    const map = new Map<string, RichEmailItem>();
    for (const e of emails) {
      map.set(e.id, e);
    }
    return map;
  }, [emails]);

  const fetchStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const resp = await fetch('/api/bot/status');
      if (resp.ok) {
        const data = (await resp.json()) as BotStatusResponse;
        setStatus(data);
      }
    } catch {
      // Keep previous status silently
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus, statusRefreshKey]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  const handleSendCommand = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || sending) return;

      const userMsg: BotChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: trimmed,
        timeLabel: formatTime(new Date().toISOString()),
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setSending(true);

      try {
        const compactEmails = emails.slice(0, 25).map((e) => ({
          id: e.id,
          senderName: e.senderName,
          senderEmail: e.senderEmail,
          subject: e.subject,
          receivedAt: e.receivedAt,
          timeLabel: e.timeLabel,
          unread: e.unread,
          category: e.category,
          priority: e.priority,
          snippet: e.snippet,
          aiSummary: e.aiSummary,
          deadlineLabel: e.deadline?.dueLabel,
        }));

        const resp = await fetch('/api/bot/simulate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: trimmed, emails: compactEmails }),
        });

        const data = (await resp.json()) as {
          reply?: string;
          intent?: string;
          sourceEmailIds?: string[];
          provider?: string;
          message?: string;
        };

        if (!resp.ok) {
          throw new Error(data.message || 'Bot request failed.');
        }

        const botMsg: BotChatMessage = {
          id: `b-${Date.now()}`,
          role: 'bot',
          text: data.reply || 'Command executed.',
          intent: data.intent,
          provider: data.provider,
          sourceEmailIds: Array.isArray(data.sourceEmailIds) ? data.sourceEmailIds : [],
          timeLabel: formatTime(new Date().toISOString()),
        };
        setMessages((prev) => [...prev, botMsg]);
        void fetchStatus();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to reach AI Bot.';
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'bot',
            text: `Error: ${msg}`,
            timeLabel: formatTime(new Date().toISOString()),
          },
        ]);
      } finally {
        setSending(false);
      }
    },
    [emails, fetchStatus, sending]
  );

  const handlePushTelegram = async () => {
    setPushingTelegram(true);
    try {
      const resp = await fetch('/api/bot/trigger-telegram', { method: 'POST' });
      const data = (await resp.json()) as { ok?: boolean; message?: string };
      if (!resp.ok || !data.ok) {
        onNotify(
          'Telegram setup needed',
          data.message || 'Add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID to push live digests.',
          'info'
        );
      } else {
        onNotify('Digest sent to Telegram', data.message || 'Delivered to your authorized chat.', 'success');
      }
      void fetchStatus();
    } catch {
      onNotify('Push failed', 'Could not contact the Telegram bot endpoint.', 'warning');
    } finally {
      setPushingTelegram(false);
    }
  };

  const handleTogglePause = async () => {
    setTogglingPause(true);
    try {
      const resp = await fetch('/api/bot/toggle-pause', { method: 'POST' });
      if (resp.ok) {
        const updated = (await resp.json()) as BotStatusResponse;
        setStatus(updated);
        onNotify(
          updated.paused ? 'Autonomous schedule paused' : 'Autonomous schedule active',
          updated.paused
            ? 'Automatic digest pushes are paused. Manual commands still work.'
            : `Bot will automatically scan and push digests every ${updated.intervalMinutes} minutes.`,
          'info'
        );
      }
    } finally {
      setTogglingPause(false);
    }
  };

  const handleCopy = async (key: 'env' | 'cmd', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      onNotify('Copy failed', 'Select and copy the snippet manually.', 'info');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-[var(--font-display)] text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Autonomous AI Bot
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Run SignalPost as a real 2-way Telegram AI bot and standalone background daemon — zero browser required.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleTogglePause()}
            disabled={togglingPause}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E152B] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#152040] disabled:opacity-60 whitespace-nowrap"
          >
            {status?.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {status?.paused ? 'Resume Schedule' : 'Pause Schedule'}
          </button>

          <button
            type="button"
            onClick={() => void handlePushTelegram()}
            disabled={pushingTelegram}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5" />
            {pushingTelegram ? 'Sending…' : 'Push Digest to Telegram'}
          </button>
        </div>
      </div>

      {/* Mobile Pane Switcher (< xl) */}
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0B1124] p-1 xl:hidden">
        <button
          type="button"
          onClick={() => setMobilePane('chat')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
            mobilePane === 'chat'
              ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Bot className="h-3.5 w-3.5" />
          <span>Bot Chat</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('devices')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
            mobilePane === 'devices'
              ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Smartphone className="h-3.5 w-3.5" />
          <span>Laptop &amp; Mobile Setup</span>
        </button>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_390px] items-start">
        {/* Left: Interactive AI Bot Console */}
        <section
          aria-label="Interactive AI Bot Messenger"
          className={`${
            mobilePane === 'chat' ? 'flex' : 'hidden xl:flex'
          } flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1124] overflow-hidden`}
        >
          {/* Bot Console Header */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5 bg-slate-50/70 dark:bg-[#0E162E]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
                <Bot className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {status?.botUsername ? `@${status.botUsername}` : 'SignalPost AI Bot'}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Context: {isDemoMode ? 'Demo Inbox (16 emails)' : `${connectedLabel} (${emails.length} emails)`}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void fetchStatus()}
              disabled={loadingStatus}
              aria-label="Refresh bot runtime status"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-4 w-4 ${loadingStatus ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Quick Slash Command Bar */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 bg-white dark:bg-[#0A1022]">
            {QUICK_COMMANDS.map((item) => (
              <button
                key={item.cmd}
                type="button"
                disabled={sending}
                onClick={() => void handleSendCommand(item.cmd)}
                className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#121B36] px-2.5 py-1 font-mono text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors disabled:opacity-50"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              disabled={sending}
              onClick={() => void handleSendCommand('What deadlines or bills need my attention?')}
              className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#121B36] px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors disabled:opacity-50"
            >
              Ask: Deadlines?
            </button>
          </div>

          {/* Messages Viewport */}
          <div
            ref={scrollRef}
            className="h-[460px] overflow-y-auto px-5 py-4 space-y-4 bg-slate-50/40 dark:bg-[#080D1C]"
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const citedEmails = (msg.sourceEmailIds || [])
                .map((id) => emailById.get(id))
                .filter((e): e is RichEmailItem => Boolean(e));

              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      isUser
                        ? 'bg-indigo-600 text-white rounded-br-sm'
                        : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A33] text-slate-800 dark:text-slate-100 rounded-bl-sm'
                    }`}
                  >
                    <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed break-words">
                      {msg.text}
                    </pre>

                    {citedEmails.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-700/70 space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Referenced Emails
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {citedEmails.map((em) => (
                            <button
                              key={em.id}
                              type="button"
                              onClick={() => onSelectEmail(em)}
                              className="rounded-lg border border-indigo-200 dark:border-indigo-500/40 bg-indigo-50/70 dark:bg-indigo-950/50 px-2.5 py-1 text-left text-xs font-medium text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors max-w-[260px] truncate"
                            >
                              {em.senderName}: {em.subject}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div
                      className={`mt-1.5 text-[10px] ${
                        isUser ? 'text-indigo-200 text-right' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {msg.timeLabel}
                    </div>
                  </div>
                </div>
              );
            })}

            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A33] px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                  SignalPost Bot is analyzing your inbox…
                </div>
              </div>
            )}
          </div>

          {/* Command Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendCommand(input);
            }}
            className="flex items-center gap-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1124] p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Send /digest, /urgent, /deadlines, or ask a question…"
              aria-label="Send a bot command or question"
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0E162E] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </form>
        </section>

        {/* Right Column: Live Telegram Bot Runtime & Cross-Platform App Setup */}
        <aside className={`${mobilePane === 'devices' ? 'block' : 'hidden xl:block'} space-y-4`}>
          {/* Install on Laptop & Mobile Card */}
          <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-[#0E1630] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Laptop className="h-4 w-4 text-indigo-500" />
                <Smartphone className="h-4 w-4 text-indigo-500" />
                <span>Laptop &amp; Mobile App</span>
              </div>
              <PWAInstallButton compact />
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Install directly onto Windows, macOS, Android, or iPhone as a standalone app, chat via Telegram on phone &amp; desktop, or package native <span className="font-mono">.exe</span> / <span className="font-mono">.apk</span> builds using the included Electron &amp; Capacitor configs.
            </p>
          </div>

          {/* Runtime Summary */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1124] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                24/7 Telegram &amp; Daemon Status
              </h2>
              <span
                className={`text-xs font-semibold ${
                  status?.telegramConnected
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {status?.telegramConnected ? 'Live on Telegram' : 'Ready for Token'}
              </span>
            </div>

            <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500 dark:text-slate-400">Telegram Handle</dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {status?.botUsername ? `@${status.botUsername}` : 'Not linked yet'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500 dark:text-slate-400">Owner Chat Lock</dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {status?.chatIdConfigured ? status.chatIdHint : 'Not set'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2">
                <dt className="text-slate-500 dark:text-slate-400 shrink-0">Linked Email</dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate text-right">
                  {status?.linkedEmail
                    ? `${status.linkedEmail} (${status.linkedMode === 'gmail' ? 'Gmail' : status.linkedMode === 'imap' ? 'IMAP' : 'OTP'})`
                    : 'Sign in to link'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500 dark:text-slate-400">Auto-Digest Schedule</dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100">
                  {status?.paused
                    ? 'Paused'
                    : `Every ${status?.intervalMinutes ?? 360} min`}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500 dark:text-slate-400">Last Telegram Push</dt>
                <dd className="text-slate-700 dark:text-slate-300">
                  {formatTime(status?.lastPushAt)}
                </dd>
              </div>
            </dl>

            {status?.lastError && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">
                {status.lastError}
              </div>
            )}
          </div>

          {/* 3-Step Telegram Activation */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1124] p-5 space-y-3.5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Activate Your Live Telegram Bot (2 Min)
            </h2>

            <ol className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-decimal list-inside">
              <li>
                Open Telegram, message <span className="font-mono font-semibold text-slate-900 dark:text-white">@BotFather</span>, send <span className="font-mono text-indigo-600 dark:text-indigo-400">/newbot</span>, and copy the Bot Token.
              </li>
              <li>
                Add <span className="font-mono font-semibold text-slate-900 dark:text-white">TELEGRAM_BOT_TOKEN</span> in your server secrets (or <span className="font-mono">.env</span>).
              </li>
              <li>
                Message <span className="font-mono text-indigo-600 dark:text-indigo-400">/start</span> to your new bot in Telegram — it replies with your numeric Chat ID. Save it as <span className="font-mono font-semibold text-slate-900 dark:text-white">TELEGRAM_CHAT_ID</span> to unlock live email commands.
              </li>
            </ol>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-3">
              <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-800">
                <span className="font-mono text-[11px] text-slate-400">.env / Secrets</span>
                <button
                  type="button"
                  onClick={() => void handleCopy('env', ENV_SNIPPET)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-300 hover:text-white"
                >
                  {copiedKey === 'env' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedKey === 'env' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="font-mono text-[11px] leading-relaxed text-indigo-200 overflow-x-auto">
                {ENV_SNIPPET}
              </pre>
            </div>
          </div>

          {/* Standalone Headless Runner Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1124] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Terminal className="h-4 w-4 text-indigo-500" />
              <span>Run Headless (Zero Web App)</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Run the standalone bot daemon on any laptop, VPS, or Raspberry Pi without starting the web interface:
            </p>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 px-3 py-2.5">
              <code className="font-mono text-xs text-emerald-300">npm run bot</code>
              <button
                type="button"
                onClick={() => void handleCopy('cmd', 'npm run bot')}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-300 hover:text-white"
              >
                {copiedKey === 'cmd' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedKey === 'cmd' ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="flex items-start gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500 mt-0.5" />
              <span>
                Locked exclusively to your numeric Telegram Chat ID, uses strict Read-Only IMAP, and masks OTPs, cards, and active links before sending.
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
