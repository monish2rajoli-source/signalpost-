import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Clock,
  Inbox,
  Moon,
  Search,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  buildDemoInboxEmails,
  computeInboxAnalytics,
  type RichEmailCategory,
  type RichEmailItem,
} from '../lib/previewEmails';
import { EmailDetailModal } from './EmailDetailModal';

interface InteractivePreviewPageProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onBackToLanding: () => void;
  onEnterDashboard: () => void;
}

const CATEGORIES: Array<'All' | RichEmailCategory> = [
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

export function InteractivePreviewPage({
  theme,
  onToggleTheme,
  onBackToLanding,
  onEnterDashboard,
}: InteractivePreviewPageProps) {
  const sampleEmails = useMemo(() => buildDemoInboxEmails(new Date()), []);
  const analytics = useMemo(() => computeInboxAnalytics(sampleEmails), [sampleEmails]);

  const [selectedCategory, setSelectedCategory] = useState<'All' | RichEmailCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeEmail, setActiveEmail] = useState<RichEmailItem | null>(null);

  const filteredEmails = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sampleEmails.filter((email) => {
      if (selectedCategory !== 'All' && email.category !== selectedCategory) return false;
      if (!q) return true;
      return `${email.senderName} ${email.senderEmail} ${email.subject} ${email.aiSummary} ${email.category}`
        .toLowerCase()
        .includes(q);
    });
  }, [sampleEmails, selectedCategory, searchQuery]);

  const deadlines = useMemo(
    () => sampleEmails.filter((e) => Boolean(e.deadline)),
    [sampleEmails]
  );
  const meetings = useMemo(
    () => sampleEmails.filter((e) => Boolean(e.meeting)),
    [sampleEmails]
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#070B18] text-slate-900 dark:text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#070B18]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToLanding}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#152040] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Home
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <img
                src="/signalpost-logo.jpg"
                alt="SignalPost logo"
                referrerPolicy="no-referrer"
                className="h-6 w-6 rounded-md object-cover shrink-0"
              />
              <span className="font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white whitespace-nowrap">
                SignalPost
              </span>
              <span className="text-slate-400">/</span>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                Interactive AI Digest Preview
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onEnterDashboard}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap"
            >
              Open Full Dashboard
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
        {/* Clear Demo Mode Label */}
        <div
          role="note"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-300/70 dark:border-violet-500/30 bg-violet-50/80 dark:bg-violet-950/30 px-4 py-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-violet-900 dark:text-violet-200">
            <Sparkles className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" />
            <span>Demo Mode — These are sample emails.</span>
            <span className="hidden sm:inline font-normal text-violet-700 dark:text-violet-300">
              No Gmail login required. Click any email card to inspect its AI summary, action items, and deadline.
            </span>
          </div>
          <button
            type="button"
            onClick={onEnterDashboard}
            className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline whitespace-nowrap"
          >
            Try Ask Your Inbox &amp; Analytics →
          </button>
        </div>

        {/* AI Daily Digest Summary & KPI Strip */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                AI-Generated Daily Digest Preview
              </div>
              <h1 className="mt-1.5 font-[var(--font-display)] text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                3 critical actions today, 7 deadlines detected, and 4 promotional/phishing emails filtered
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Prioritize <strong>CS-402 Lab 4 Raft submission</strong> (due tonight 11:59 PM), update the declined <strong>$1,420 CloudInfra card</strong> within 6 hours, and approve the <strong>Apex Robotics MSA redline</strong> by 6:00 PM. Tomorrow at 3:00 PM you have your Backend Systems Architecture interview.
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/70 dark:bg-emerald-950/25 px-4 py-3 text-right shrink-0">
              <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                Daily Productivity Score
              </div>
              <div className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                {analytics.productivityScore}/100
              </div>
              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                ~{analytics.minutesSavedToday} min saved
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { label: 'Sample Emails', value: analytics.totalEmails, tone: 'text-slate-900 dark:text-white' },
              { label: 'Urgent', value: analytics.urgentCount, tone: 'text-rose-600 dark:text-rose-400' },
              { label: 'Important', value: analytics.importantCount, tone: 'text-indigo-600 dark:text-indigo-400' },
              { label: 'Deadlines', value: analytics.deadlineCount, tone: 'text-amber-600 dark:text-amber-400' },
              { label: 'Promotional / Spam', value: analytics.promotionalCount, tone: 'text-slate-500 dark:text-slate-400' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0B1124] px-4 py-3"
              >
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{kpi.label}</div>
                <div className={`mt-1 font-mono text-xl font-bold tabular-nums ${kpi.tone}`}>
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Search & Interactive Category Filters */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter sample emails by category">
            {CATEGORIES.map((cat) => {
              const count =
                cat === 'All'
                  ? sampleEmails.length
                  : sampleEmails.filter((e) => e.category === cat).length;
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#152040]'
                  }`}
                >
                  {cat}{' '}
                  <span className={`font-mono tabular-nums ${active ? 'text-indigo-100' : 'text-slate-400'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search sample emails"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sender, subject, or summary…"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E152B] pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Main 2-Column Interactive Preview Workspace */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left: Clickable Sample Inbox */}
          <section className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
              <h2 className="font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white">
                Sample Inbox
              </h2>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                Showing {filteredEmails.length} of {sampleEmails.length}
              </span>
            </div>

            {filteredEmails.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                No sample emails match your current filter.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {filteredEmails.map((email) => (
                  <button
                    key={email.id}
                    type="button"
                    onClick={() => setActiveEmail(email)}
                    className="block w-full px-5 py-4 text-left transition-colors hover:bg-slate-50/90 dark:hover:bg-[#131D3A]/70"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {email.senderName}
                        </span>
                        <span className="text-slate-400" aria-hidden="true">·</span>
                        <span className="font-medium text-indigo-600 dark:text-indigo-400">
                          {email.category}
                        </span>
                        {email.priority === 'critical' && (
                          <>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="font-mono text-[11px] font-semibold uppercase text-rose-600 dark:text-rose-400">
                              Critical
                            </span>
                          </>
                        )}
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        {email.timeLabel}
                      </span>
                    </div>

                    <div className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {email.subject}
                    </div>

                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-2">
                      {email.aiSummary}
                    </p>

                    {(email.deadline || email.meeting) && (
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono">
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
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Right: Deadlines, Meetings & Sample Productivity Breakdown */}
          <aside className="lg:col-span-4 space-y-5">
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white">
                  Detected Deadlines
                </h3>
                <span className="font-mono text-xs tabular-nums text-amber-600 dark:text-amber-400">
                  {deadlines.length}
                </span>
              </div>
              <ul className="mt-3 divide-y divide-slate-200/80 dark:divide-slate-800/70">
                {deadlines.map((email) => (
                  <li key={email.id} className="py-2.5 first:pt-1 last:pb-0">
                    <button
                      type="button"
                      onClick={() => setActiveEmail(email)}
                      className="block w-full text-left group"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {email.deadline?.title}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-500 dark:text-slate-400 truncate">
                          {email.senderName}
                        </span>
                        <span className="font-mono font-medium tabular-nums text-amber-700 dark:text-amber-400 shrink-0">
                          {email.deadline?.dueLabel}
                        </span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white">
                  Detected Meetings
                </h3>
                <span className="font-mono text-xs tabular-nums text-violet-600 dark:text-violet-400">
                  {meetings.length}
                </span>
              </div>
              <ul className="mt-3 space-y-3">
                {meetings.map((email) => (
                  <li key={email.id}>
                    <button
                      type="button"
                      onClick={() => setActiveEmail(email)}
                      className="block w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1124] p-3 text-left hover:border-indigo-400/60 transition-colors"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {email.meeting?.title}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-indigo-600 dark:text-indigo-400">
                        {email.meeting?.when}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {email.meeting?.location}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5">
              <h3 className="font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white">
                Category Distribution
              </h3>
              <div className="mt-3 space-y-2.5">
                {analytics.categoryBreakdown.map((cat) => {
                  const pct = Math.round((cat.value / Math.max(1, analytics.totalEmails)) * 100);
                  return (
                    <div key={cat.name}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-700 dark:text-slate-300">{cat.name}</span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {cat.value} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </aside>
        </div>
      </main>

      <EmailDetailModal email={activeEmail} onClose={() => setActiveEmail(null)} />
    </div>
  );
}
