import { VolumeX } from 'lucide-react';
import type { ClassifiedEmailItem, WeeklyRollup } from '../lib/types';

interface WeeklyRollupViewProps {
  enabled: boolean;
  rollup: WeeklyRollup;
  onEnableRollup: () => void;
  onMarkHandled: (item: ClassifiedEmailItem) => void;
  onMuteSender: (senderEmail: string) => void;
}

export function WeeklyRollupView({
  enabled,
  rollup,
  onEnableRollup,
  onMarkHandled,
  onMuteSender,
}: WeeklyRollupViewProps) {
  if (!enabled) {
    return (
      <section className="rounded-lg border border-slate-200 bg-white p-10 text-center">
        <h2 className="text-lg font-semibold text-slate-900">Weekly Rollup is turned off</h2>
        <p className="mt-1.5 text-sm text-slate-600">
          Enable weekly rollups to track top senders, open carried items, and recurring noise sources across cycles.
        </p>
        <button
          type="button"
          onClick={onEnableRollup}
          className="mt-5 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap"
        >
          Enable Weekly Rollup
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Weekly Intelligence Rollup</h2>
            <p className="mt-1 text-xs text-slate-500">
              {rollup.periodLabel} · Compiled strictly from minimal digest metadata (zero email bodies stored)
            </p>
          </div>
          <div className="font-mono text-sm font-semibold tabular-nums text-slate-900">
            {rollup.totalProcessed} threads analyzed
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-2">
          {/* Top Senders Table */}
          <div>
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Top Senders</h3>
            {rollup.topSenders.length === 0 ? (
              <p className="text-xs text-slate-500">No sender statistics collected yet.</p>
            ) : (
              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3.5 py-2.5 font-medium">Sender</th>
                      <th className="px-3.5 py-2.5 text-right font-medium">Total</th>
                      <th className="px-3.5 py-2.5 text-right font-medium">Worthy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rollup.topSenders.map((s) => (
                      <tr key={s.sender} className="hover:bg-slate-50/70">
                        <td className="px-3.5 py-2.5 text-slate-800">{s.sender}</td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-700">
                          {s.count}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-blue-700 font-medium">
                          {s.worthyCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recurring Noise Sources */}
          <div>
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Recurring Noise Sources (3+)</h3>
            {rollup.recurringNoiseSources.length === 0 ? (
              <p className="text-xs text-slate-500">No senders have repeated 3+ times in Noise.</p>
            ) : (
              <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
                {rollup.recurringNoiseSources.map((src) => (
                  <div
                    key={src.senderEmail}
                    className="flex items-center justify-between gap-3 px-3.5 py-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">{src.senderName}</div>
                      <div className="font-mono text-[11px] text-slate-500 truncate">
                        {src.senderEmail} · {src.count} emails
                      </div>
                    </div>
                    {src.suggestMute ? (
                      <button
                        type="button"
                        onClick={() => onMuteSender(src.senderEmail)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                        aria-label={`Mute recurring sender ${src.senderEmail}`}
                      >
                        <VolumeX className="h-3.5 w-3.5" />
                        Mute
                      </button>
                    ) : (
                      <span className="text-xs font-medium text-slate-400 whitespace-nowrap">Muted</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Open Unresolved Items */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="mb-3 flex items-baseline justify-between gap-4 border-b border-slate-200 pb-3">
          <h3 className="text-sm font-semibold text-slate-900">Items Still Open</h3>
          <span className="font-mono text-xs tabular-nums text-slate-500">
            {rollup.openItems.length} open
          </span>
        </div>

        {rollup.openItems.length === 0 ? (
          <p className="py-3 text-xs text-slate-500">All priority items have been marked handled.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {rollup.openItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 py-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-slate-900">{item.purpose}</div>
                  <div className="mt-0.5 text-slate-500">
                    {item.senderName} · <span className="font-mono text-[11px]">{item.senderEmail}</span>
                    {item.deadline ? ` · Due ${item.deadline}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onMarkHandled(item)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  aria-label={`Mark handled from weekly rollup: ${item.purpose}`}
                >
                  Mark handled
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
