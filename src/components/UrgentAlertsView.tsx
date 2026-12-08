import { AlertTriangle, Check } from 'lucide-react';
import type { UrgentAlert, UrgentReason } from '../lib/types';

interface UrgentAlertsViewProps {
  alerts: UrgentAlert[];
  onAcknowledge: (id: string) => void;
  onAcknowledgeAll: () => void;
}

const REASON_LABELS: Record<UrgentReason, string> = {
  security_alert: 'Security Alert',
  payment_failure: 'Payment Failure',
  legal_deadline: 'Imminent Legal / Official Deadline',
  vip_urgent: 'Urgent VIP Message',
};

export function UrgentAlertsView({
  alerts,
  onAcknowledge,
  onAcknowledgeAll,
}: UrgentAlertsViewProps) {
  const unacknowledgedCount = alerts.filter((a) => !a.acknowledged).length;

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-slate-200 pb-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-slate-900">Urgent Interrupts</h2>
            <p className="mt-1 text-xs text-slate-600">
              Outside-schedule interrupts fire once per event strictly for security alerts, payment failures, legal/official deadlines within hours, or urgent VIP messages.
            </p>
          </div>
          {unacknowledgedCount > 0 && (
            <button
              type="button"
              onClick={onAcknowledgeAll}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Acknowledge all ({unacknowledgedCount})
            </button>
          )}
        </div>

        {alerts.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            No urgent interrupts recorded. Non-urgent items wait for your scheduled digest.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {alerts.map((alert) => (
              <article
                key={alert.id}
                className={`py-4 flex flex-wrap items-start justify-between gap-4 ${
                  alert.acknowledged ? 'opacity-60' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <AlertTriangle
                      className={`h-3.5 w-3.5 shrink-0 ${
                        alert.acknowledged ? 'text-slate-400' : 'text-red-700'
                      }`}
                      aria-hidden="true"
                    />
                    <span
                      className={`font-semibold ${
                        alert.acknowledged ? 'text-slate-500' : 'text-red-700'
                      }`}
                    >
                      {REASON_LABELS[alert.reason]}
                    </span>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className="font-mono text-[11px] text-slate-600">{alert.sender}</span>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className="font-mono text-[11px] tabular-nums text-slate-500">
                      {new Date(alert.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900">{alert.title}</h3>
                  <p className="mt-1 text-xs text-slate-700">{alert.summary}</p>
                  <p className="mt-1 text-xs font-medium text-slate-800">Action: {alert.remark}</p>
                </div>

                <div className="shrink-0">
                  {alert.acknowledged ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                      <Check className="h-3.5 w-3.5" />
                      Acknowledged
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAcknowledge(alert.id)}
                      className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                      aria-label={`Acknowledge alert: ${alert.title}`}
                    >
                      Acknowledge
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
