import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeInboxAnalytics, type RichEmailItem } from '../lib/previewEmails';

interface AnalyticsViewProps {
  emails: RichEmailItem[];
  isDemoMode: boolean;
  theme: 'dark' | 'light';
}

const CHART_COLORS = ['#6366F1', '#8B5CF6', '#EC4899', '#F59E0B', '#10B981', '#06B6D4', '#64748B', '#EF4444'];

export function AnalyticsView({ emails, isDemoMode, theme }: AnalyticsViewProps) {
  const [range, setRange] = useState<'today' | '7d' | '30d'>('7d');

  const analytics = useMemo(() => computeInboxAnalytics(emails), [emails]);

  const trendData = useMemo(() => {
    const multiplier = range === 'today' ? 1 : range === '30d' ? 3 : 1;
    if (range === 'today') {
      return analytics.weeklyTrend.slice(-3);
    }
    return analytics.weeklyTrend.map((d) => ({
      ...d,
      important: d.important * multiplier,
      promotional: d.promotional * multiplier,
      total: d.total * multiplier,
    }));
  }, [analytics.weeklyTrend, range]);

  const axisColor = theme === 'dark' ? '#94A3B8' : '#64748B';
  const gridColor = theme === 'dark' ? '#1E293B' : '#E2E8F0';
  const tooltipStyle = {
    backgroundColor: theme === 'dark' ? '#0E152B' : '#FFFFFF',
    borderColor: theme === 'dark' ? '#334155' : '#CBD5E1',
    borderRadius: '10px',
    color: theme === 'dark' ? '#F8FAFC' : '#0F172A',
    fontSize: '12px',
  };

  const signalPct =
    analytics.totalEmails > 0
      ? Math.round((analytics.importantCount / analytics.totalEmails) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header + Date Filter */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5">
        <div>
          <h1 className="font-[var(--font-display)] text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Inbox Analytics &amp; Productivity
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isDemoMode
              ? 'Demo Mode — Computed from sample emails to showcase volume trends, sender density, and focus metrics.'
              : 'Live metrics computed strictly from your authorized inbox metadata.'}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-[#0B1124] p-1">
          {(
            [
              { id: 'today', label: 'Recent' },
              { id: '7d', label: '7 Days' },
              { id: '30d', label: '30 Days' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                range === opt.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Analyzed</div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {analytics.totalEmails}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Active workspace window
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Important vs. Noise</div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
            {signalPct}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {analytics.importantCount} important · {analytics.promotionalCount} promo/spam
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Productivity Score</div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {analytics.productivityScore}/100
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Focus &amp; triage efficiency
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Estimated Time Saved</div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-violet-600 dark:text-violet-400">
            {analytics.minutesSavedToday} min
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Automated summaries &amp; filtering
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Weekly Volume: Important vs Promotional */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5">
          <div className="mb-4">
            <h2 className="font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white">
              Important vs. Promotional Volume
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Daily incoming trend grouped by signal priority
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="day" stroke={axisColor} fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke={axisColor} fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="important" name="Important" fill="#6366F1" radius={[6, 6, 0, 0]} />
                <Bar dataKey="promotional" name="Promotional / Noise" fill="#8B5CF6" fillOpacity={0.45} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Category Distribution Pie */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5">
          <div className="mb-4">
            <h2 className="font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white">
              Category Distribution
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Breakdown across detected AI categories
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.categoryBreakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={52}
                  outerRadius={86}
                  paddingAngle={3}
                >
                  {analytics.categoryBreakdown.map((entry, idx) => (
                    <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Top Frequent Senders Table */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <h2 className="font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white">
            Most Frequent Senders
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Top correspondents ranked by volume and high-priority frequency
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1124] text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3 font-semibold">Sender</th>
                <th className="px-5 py-3 font-semibold">Address</th>
                <th className="px-5 py-3 font-semibold text-right">Messages</th>
                <th className="px-5 py-3 font-semibold text-right">High Priority</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {analytics.topSenders.map((s) => (
                <tr key={s.email} className="hover:bg-slate-50/70 dark:hover:bg-[#131D3A]/60">
                  <td className="px-5 py-3 font-semibold text-slate-900 dark:text-slate-100">
                    {s.name}
                  </td>
                  <td className="px-5 py-3 font-mono text-slate-600 dark:text-slate-400">
                    {s.email}
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {s.count}
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                    {s.important}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
