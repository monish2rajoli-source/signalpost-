import { useMemo, useState } from 'react';
import { Calendar, Check, Clock, Copy, Paperclip, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import type { RichEmailCategory, RichEmailItem } from '../lib/previewEmails';

interface InboxListViewProps {
  mode: 'all' | 'important';
  emails: RichEmailItem[];
  isDemoMode: boolean;
  isScanning: boolean;
  otpForwardingAddress?: string | null;
  onSyncNow: () => void;
  onConnectGmail?: () => void;
  onSelectEmail: (email: RichEmailItem) => void;
}

const ALL_CATEGORIES: Array<'All' | RichEmailCategory> = [
  'All',
  'Urgent',
  'Important',
  'Assignment',
  'Meeting',
  'Finance',
  'Updates',
  'Promotional',
  'Spam',
];

const IMPORTANT_CATEGORIES: Array<'All' | RichEmailCategory> = [
  'All',
  'Urgent',
  'Important',
  'Assignment',
  'Meeting',
  'Finance',
];

export function InboxListView({
  mode,
  emails,
  isDemoMode,
  isScanning,
  otpForwardingAddress,
  onSyncNow,
  onConnectGmail,
  onSelectEmail,
}: InboxListViewProps) {
  const [category, setCategory] = useState<'All' | RichEmailCategory>('All');
  const [search, setSearch] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);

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

  const baseEmails = useMemo(() => {
    if (mode === 'important') {
      return emails.filter(
        (e) =>
          e.priority === 'critical' ||
          e.priority === 'high' ||
          ['Urgent', 'Important', 'Assignment', 'Meeting', 'Finance'].includes(e.category)
      );
    }
    return emails;
  }, [emails, mode]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return baseEmails.filter((e) => {
      if (unreadOnly && !e.unread) return false;
      if (category !== 'All' && e.category !== category) return false;
      if (!q) return true;
      return `${e.senderName} ${e.senderEmail} ${e.subject} ${e.aiSummary} ${e.category}`
        .toLowerCase()
        .includes(q);
    });
  }, [baseEmails, category, search, unreadOnly]);

  const filterList = mode === 'important' ? IMPORTANT_CATEGORIES : ALL_CATEGORIES;

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-[var(--font-display)] text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              {mode === 'important' ? 'Important & Priority Emails' : 'Inbox'}
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {isDemoMode
                ? 'Demo Mode — These are sample emails. Click any message to view its AI summary & action items.'
                : 'Synced read-only messages enriched with AI summaries and deadline extraction.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onSyncNow}
            disabled={isScanning}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A264A] disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            {isScanning ? 'Syncing…' : 'Sync Now'}
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {filterList.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1124] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#152040]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={unreadOnly}
                onChange={(e) => setUnreadOnly(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-indigo-600"
              />
              Unread only
            </label>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                aria-label="Search inbox emails"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search sender or subject…"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1124] pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Email List */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Showing <strong className="font-mono tabular-nums text-slate-900 dark:text-white">{filtered.length}</strong> of{' '}
            <span className="font-mono tabular-nums">{baseEmails.length}</span> messages
          </span>
          <span>Click any row to inspect AI summary &amp; sanitized body</span>
        </div>

        {filtered.length === 0 ? (
          baseEmails.length === 0 && otpForwardingAddress ? (
            <div className="p-8 sm:p-10 max-w-xl mx-auto text-center space-y-4">
              <div className="space-y-1.5">
                <h2 className="font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white">
                  No forwarded emails received yet
                </h2>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Because Email OTP sign-in never requests your email password, forward any email (or enable Gmail auto-forwarding) to your personal SignalPost address below, then click <strong>Sync Now</strong>.
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1124] px-3 py-2 text-left">
                <code className="min-w-0 flex-1 truncate font-mono text-xs text-slate-900 dark:text-slate-100">
                  {otpForwardingAddress}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyForwarding()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100"
                >
                  {copiedAddr ? (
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
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onSyncNow}
                  disabled={isScanning}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                  {isScanning ? 'Scanning…' : 'Scan Forwarded Mail'}
                </button>
                {onConnectGmail && (
                  <button
                    type="button"
                    onClick={onConnectGmail}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A264A]"
                  >
                    Or Connect Gmail Directly
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="p-12 text-center text-xs text-slate-500 dark:text-slate-400">
              No emails match your current search and category filters.
            </div>
          )
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
            {filtered.map((email) => (
              <button
                key={email.id}
                type="button"
                onClick={() => onSelectEmail(email)}
                className="flex w-full items-start gap-3.5 px-5 py-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-[#131D3A]/70"
              >
                <div className="mt-1.5 w-2 shrink-0">
                  {email.unread && (
                    <span
                      className="block h-2 w-2 rounded-full bg-indigo-600 dark:bg-indigo-400"
                      title="Unread"
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                      <span
                        className={`${
                          email.unread
                            ? 'font-bold text-slate-900 dark:text-white'
                            : 'font-semibold text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {email.senderName}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {email.senderEmail}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span
                        className={`font-medium ${
                          email.category === 'Spam'
                            ? 'text-rose-600 dark:text-rose-400'
                            : email.category === 'Urgent'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-indigo-600 dark:text-indigo-400'
                        }`}
                      >
                        {email.category}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {email.timeLabel}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center gap-2">
                    {email.category === 'Spam' && (
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                    )}
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {email.subject}
                    </span>
                  </div>

                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-2">
                    {email.aiSummary}
                  </p>

                  {(email.deadline || email.meeting || email.attachments.length > 0) && (
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {email.deadline && (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                          <Clock className="h-3 w-3" />
                          Due: {email.deadline.dueLabel}
                        </span>
                      )}
                      {email.meeting && (
                        <span className="inline-flex items-center gap-1 text-violet-700 dark:text-violet-400">
                          <Calendar className="h-3 w-3" />
                          {email.meeting.when}
                        </span>
                      )}
                      {email.attachments.length > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Paperclip className="h-3 w-3" />
                          {email.attachments.length} attachment{email.attachments.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
