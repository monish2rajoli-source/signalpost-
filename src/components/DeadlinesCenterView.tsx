import { useMemo, useState } from 'react';
import { Bell, Calendar, CheckSquare, ExternalLink, Square } from 'lucide-react';
import { generateDeadlinesIcs } from '../lib/digestTools';
import type { RichEmailItem } from '../lib/previewEmails';

interface DeadlinesCenterViewProps {
  emails: RichEmailItem[];
  completedIds: Set<string>;
  reminderOverrides: Record<string, number>;
  onToggleComplete: (email: RichEmailItem) => void;
  onChangeReminder: (deadlineId: string, minutes: number) => void;
  onSelectEmail: (email: RichEmailItem) => void;
}

type DeadlineFilter = 'all' | 'assignment' | 'payment' | 'meeting' | 'completed';

function downloadIcs(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DeadlinesCenterView({
  emails,
  completedIds,
  reminderOverrides,
  onToggleComplete,
  onChangeReminder,
  onSelectEmail,
}: DeadlinesCenterViewProps) {
  const [filter, setFilter] = useState<DeadlineFilter>('all');

  const itemsWithDeadlines = useMemo(() => {
    return emails
      .filter((e) => Boolean(e.deadline))
      .sort((a, b) =>
        (a.deadline?.dueIso || '').localeCompare(b.deadline?.dueIso || '')
      );
  }, [emails]);

  const filtered = useMemo(() => {
    return itemsWithDeadlines.filter((e) => {
      const dl = e.deadline!;
      const isDone = completedIds.has(dl.id);
      if (filter === 'completed') return isDone;
      if (filter === 'all') return true;
      return dl.kind === filter;
    });
  }, [itemsWithDeadlines, completedIds, filter]);

  const calendarGroups = useMemo(() => {
    const groups = new Map<string, RichEmailItem[]>();
    for (const email of filtered) {
      const label = email.deadline?.dueLabel || 'Upcoming';
      const bucket = label.toLowerCase().includes('today') || label.toLowerCase().includes('hour')
        ? 'Today'
        : label.toLowerCase().includes('tomorrow')
        ? 'Tomorrow'
        : 'Upcoming This Week';
      const list = groups.get(bucket) || [];
      list.push(email);
      groups.set(bucket, list);
    }
    return Array.from(groups.entries());
  }, [filtered]);

  const handleExportAll = () => {
    const active = itemsWithDeadlines
      .filter((e) => e.deadline && !completedIds.has(e.deadline.id))
      .map((e) => ({
        id: e.deadline!.id,
        itemId: e.id,
        title: e.deadline!.title,
        sender: e.senderName,
        dueLabel: e.deadline!.dueLabel,
        dueIso: e.deadline!.dueIso,
        urgency: e.priority,
        handled: false,
      }));
    if (active.length === 0) return;
    downloadIcs('signalpost-deadlines.ics', generateDeadlinesIcs(active));
  };

  const completedCount = itemsWithDeadlines.filter(
    (e) => e.deadline && completedIds.has(e.deadline.id)
  ).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-[var(--font-display)] text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Deadline &amp; Reminder Center
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Assignments, payment due dates, and meetings extracted directly from your emails. Every item links back to its source message.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportAll}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap"
            >
              <Calendar className="h-3.5 w-3.5" />
              Export Calendar (.ics)
            </button>
          </div>
        </div>

        {/* Summary & Filter Tabs */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Deadline category filters">
            {(
              [
                { id: 'all', label: `All (${itemsWithDeadlines.length})` },
                { id: 'assignment', label: 'Assignments' },
                { id: 'payment', label: 'Payments' },
                { id: 'meeting', label: 'Meetings' },
                { id: 'completed', label: `Completed (${completedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1124] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#152040]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {itemsWithDeadlines.length - completedCount} remaining · {completedCount} completed
          </span>
        </div>
      </section>

      {/* Calendar-Grouped Schedule Sections */}
      {calendarGroups.length === 0 ? (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-10 text-center text-xs text-slate-500 dark:text-slate-400">
          No deadlines match this filter.
        </section>
      ) : (
        calendarGroups.map(([bucketLabel, groupEmails]) => (
          <section
            key={bucketLabel}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1124] px-5 py-3">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h2 className="font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white">
                  {bucketLabel}
                </h2>
              </div>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {groupEmails.length} item{groupEmails.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {groupEmails.map((email) => {
                const dl = email.deadline!;
                const done = completedIds.has(dl.id);
                const reminderVal = reminderOverrides[dl.id] ?? dl.reminderMinutes;
                const priorityText =
                  email.priority === 'critical'
                    ? 'text-rose-600 dark:text-rose-400'
                    : email.priority === 'high'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-500 dark:text-slate-400';

                return (
                  <div
                    key={dl.id}
                    className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${
                      done ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onToggleComplete(email)}
                        aria-label={done ? `Mark ${dl.title} incomplete` : `Mark ${dl.title} complete`}
                        className="mt-0.5 text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 shrink-0"
                      >
                        {done ? (
                          <CheckSquare className="h-5 w-5" />
                        ) : (
                          <Square className="h-5 w-5 text-slate-400 dark:text-slate-500" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-sm font-semibold leading-snug ${
                            done
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {dl.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <span>{email.senderName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{dl.kind}</span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-mono text-[11px] font-semibold uppercase ${priorityText}`}>
                            {email.priority}
                          </span>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => onSelectEmail(email)}
                            className="inline-flex items-center gap-1 font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            Source Email
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pl-8 sm:pl-0 shrink-0">
                      <span className="font-mono text-xs font-semibold tabular-nums text-amber-700 dark:text-amber-400 whitespace-nowrap">
                        {dl.dueLabel}
                      </span>

                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <Bell className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <select
                          aria-label={`Reminder lead time for ${dl.title}`}
                          value={reminderVal}
                          onChange={(e) => onChangeReminder(dl.id, Number(e.target.value))}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1124] px-2 py-1 font-mono text-[11px] text-slate-800 dark:text-slate-200"
                        >
                          <option value={30}>30m before</option>
                          <option value={60}>1h before</option>
                          <option value={120}>2h before</option>
                          <option value={1440}>1d before</option>
                        </select>
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
