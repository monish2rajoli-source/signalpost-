import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Copy,
  Mail,
  MessageSquareText,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { computeInboxAnalytics, type RichEmailItem } from '../lib/previewEmails';

interface OverviewViewProps {
  emails: RichEmailItem[];
  isDemoMode: boolean;
  connectedLabel: string;
  otpForwardingAddress?: string | null;
  isScanning?: boolean;
  completedDeadlineIds: Set<string>;
  onSelectEmail: (email: RichEmailItem) => void;
  onNavigateTab: (
    tab:
      | 'overview'
      | 'digest'
      | 'inbox'
      | 'important'
      | 'deadlines'
      | 'ask'
      | 'analytics'
      | 'settings'
  ) => void;
  onConnectGmail: () => void;
  onOpenOtpConnect: () => void;
  onSyncNow?: () => void;
}

export function OverviewView({
  emails,
  isDemoMode,
  connectedLabel,
  otpForwardingAddress,
  isScanning,
  completedDeadlineIds,
  onSelectEmail,
  onNavigateTab,
  onConnectGmail,
  onOpenOtpConnect,
  onSyncNow,
}: OverviewViewProps) {
  const [copiedAddr, setCopiedAddr] = useState(false);
  const stats = useMemo(() => computeInboxAnalytics(emails), [emails]);

  const handleCopyForwarding = async () => {
    if (!otpForwardingAddress) return;
    try {
      await navigator.clipboard.writeText(otpForwardingAddress);
      setCopiedAddr(true);
      window.setTimeout(() => setCopiedAddr(false), 1800);
    } catch {
      setCopiedAddr(false);
    }
  };

  const urgentAndImportant = useMemo(
    () =>
      emails
        .filter((e) => e.priority === 'critical' || e.priority === 'high')
        .slice(0, 5),
    [emails]
  );

  const upcomingDeadlines = useMemo(
    () =>
      emails
        .filter((e) => Boolean(e.deadline))
        .slice(0, 5),
    [emails]
  );

  const activeDeadlinesCount = useMemo(
    () =>
      emails.filter((e) => e.deadline && !completedDeadlineIds.has(e.deadline.id)).length,
    [emails, completedDeadlineIds]
  );

  const kpis = [
    {
      label: 'Emails Today',
      value: stats.totalEmails,
      sub: `${stats.unreadCount} unread`,
      icon: Mail,
      accent: 'text-slate-900 dark:text-white',
      iconBg: 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300',
    },
    {
      label: 'Important',
      value: stats.importantCount,
      sub: 'High signal',
      icon: Sparkles,
      accent: 'text-indigo-600 dark:text-indigo-400',
      iconBg: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400',
    },
    {
      label: 'Urgent',
      value: stats.urgentCount,
      sub: 'Needs action soon',
      icon: AlertTriangle,
      accent: 'text-rose-600 dark:text-rose-400',
      iconBg: 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400',
    },
    {
      label: 'Deadlines',
      value: activeDeadlinesCount,
      sub: 'Active tasks',
      icon: Clock,
      accent: 'text-amber-600 dark:text-amber-400',
      iconBg: 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400',
    },
    {
      label: 'Meetings',
      value: stats.meetingCount,
      sub: 'Detected events',
      icon: Calendar,
      accent: 'text-violet-600 dark:text-violet-400',
      iconBg: 'bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400',
    },
    {
      label: 'Productivity',
      value: `${stats.productivityScore}`,
      sub: `~${stats.minutesSavedToday}m saved`,
      icon: TrendingUp,
      accent: 'text-emerald-600 dark:text-emerald-400',
      iconBg: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Demo Mode / Connection Banner */}
      {isDemoMode ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-300/60 dark:border-violet-500/30 bg-violet-50/70 dark:bg-violet-950/30 px-5 py-3.5">
          <div className="text-xs text-violet-950 dark:text-violet-200">
            <span className="font-semibold">Demo Mode — These are sample emails.</span>{' '}
            <span className="text-violet-700 dark:text-violet-300">
              Connect Read-Only Gmail or verify with Passwordless Email OTP whenever you want to scan your real inbox.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenOtpConnect}
              className="rounded-lg border border-violet-300 dark:border-violet-500/40 bg-white dark:bg-[#0E152B] px-3 py-1.5 text-xs font-semibold text-violet-800 dark:text-violet-200 hover:bg-violet-50 dark:hover:bg-violet-950/50 transition-colors"
            >
              Verify via Email OTP
            </button>
            <button
              type="button"
              onClick={onConnectGmail}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
            >
              Connect Gmail (Read-Only)
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/60 dark:bg-emerald-950/20 px-5 py-3 text-xs text-emerald-900 dark:text-emerald-200">
            <span>
              Live read-only inbox connected: <strong className="font-mono">{connectedLabel}</strong>
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('digest')}
              className="font-semibold text-emerald-700 dark:text-emerald-300 hover:underline"
            >
              View Latest Digest →
            </button>
          </div>

          {otpForwardingAddress && emails.length === 0 && (
            <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-950/25 p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 max-w-2xl">
                  <div className="text-xs font-semibold text-indigo-950 dark:text-indigo-200">
                    Waiting for forwarded emails to your personal SignalPost address
                  </div>
                  <p className="text-xs text-indigo-900/80 dark:text-indigo-200/80 leading-relaxed">
                    Email OTP never asks for your mailbox password, so Gmail only delivers messages you forward (or auto-forward) to your unique address below. Want automatic full-inbox sync without forwarding? Use <strong>Connect Gmail (Read-Only)</strong>.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onSyncNow && (
                    <button
                      type="button"
                      disabled={isScanning}
                      onClick={onSyncNow}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 dark:border-indigo-500/40 bg-white dark:bg-[#0E152B] px-3 py-1.5 text-xs font-semibold text-indigo-800 dark:text-indigo-200 hover:bg-indigo-50 disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                      {isScanning ? 'Scanning…' : 'Scan Forwarded Mail'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onConnectGmail}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    Connect Gmail (Read-Only)
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-white dark:bg-[#0B1124] px-3 py-2">
                <code className="min-w-0 flex-1 truncate font-mono text-xs text-slate-900 dark:text-slate-100">
                  {otpForwardingAddress}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyForwarding()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131D3A] px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100"
                >
                  {copiedAddr ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Address
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 6 Dashboard KPI Widgets */}
      <section aria-label="Inbox KPI Summary" className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-6">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </span>
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${kpi.iconBg}`}>
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
              <div className={`mt-2.5 font-mono text-2xl font-bold tabular-nums ${kpi.accent}`}>
                {kpi.value}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {kpi.sub}
              </div>
            </div>
          );
        })}
      </section>

      {/* AI Daily Executive Brief */}
      <section className="rounded-2xl border border-indigo-200/80 dark:border-indigo-500/25 bg-gradient-to-br from-white via-indigo-50/40 to-violet-50/50 dark:from-[#0E152B] dark:via-[#111936] dark:to-[#17163B] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI Daily Brief</span>
            </div>
            <h2 className="mt-1.5 font-[var(--font-display)] text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              {stats.urgentCount} urgent items and {activeDeadlinesCount} active deadlines need attention
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              SignalPost analyzed {stats.totalEmails} messages, filtered {stats.promotionalCount} promotional &amp; suspicious emails, and surfaced {stats.meetingCount} scheduled events. Sensitive card numbers and verification codes are masked automatically.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('ask')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              Ask Your Inbox
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('digest')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E152B] px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#152040] transition-colors"
            >
              Full Daily Digest
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Two-Column Action Feed */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Priority Emails */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
            <h3 className="font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white">
              High-Priority Messages
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('important')}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              View all →
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
            {urgentAndImportant.map((email) => (
              <button
                key={email.id}
                type="button"
                onClick={() => onSelectEmail(email)}
                className="block w-full px-5 py-3.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-[#131D3A]/70"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {email.senderName}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-medium text-indigo-600 dark:text-indigo-400 shrink-0">
                      {email.category}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    {email.timeLabel}
                  </span>
                </div>
                <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {email.subject}
                </div>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                  {email.aiSummary}
                </p>
              </button>
            ))}
          </div>
        </section>

        {/* Upcoming Deadlines */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
            <h3 className="font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white">
              Upcoming Deadlines &amp; Events
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('deadlines')}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Open Center →
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
            {upcomingDeadlines.map((email) => {
              const dl = email.deadline!;
              const done = completedDeadlineIds.has(dl.id);
              return (
                <button
                  key={dl.id}
                  type="button"
                  onClick={() => onSelectEmail(email)}
                  className="flex w-full items-start justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-[#131D3A]/70"
                >
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-semibold leading-snug ${
                        done
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {dl.title}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {email.senderName} · {dl.kind}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
                    {dl.dueLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
