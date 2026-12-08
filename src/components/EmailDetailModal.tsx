import { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Paperclip,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { RichEmailItem } from '../lib/previewEmails';

interface EmailDetailModalProps {
  email: RichEmailItem | null;
  onClose: () => void;
  onCopyReply?: (text: string) => void;
}

export function EmailDetailModal({ email, onClose, onCopyReply }: EmailDetailModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!email) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [email, onClose]);

  if (!email) return null;

  const handleCopy = async () => {
    if (!email.suggestedReply) return;
    try {
      await navigator.clipboard.writeText(email.suggestedReply);
      setCopied(true);
      onCopyReply?.(email.suggestedReply);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const priorityColor =
    email.priority === 'critical'
      ? 'text-rose-600 dark:text-rose-400'
      : email.priority === 'high'
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-slate-500 dark:text-slate-400';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="email-modal-subject"
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {email.senderName}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px] break-all">{email.senderEmail}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{email.timeLabel}</span>
            </div>
            <h2
              id="email-modal-subject"
              className="mt-1.5 font-[var(--font-display)] text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-snug"
            >
              {email.subject}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span>{email.senderRole}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-indigo-600 dark:text-indigo-400">
                {email.category}
              </span>
              <span aria-hidden="true">·</span>
              <span className={`font-mono uppercase text-[11px] font-semibold ${priorityColor}`}>
                {email.priority}
              </span>
              {email.isDemo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-violet-600 dark:text-violet-400 font-medium">
                    Demo Sample
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close email details"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* AI Summary Box */}
          <section className="rounded-xl border border-indigo-200/80 dark:border-indigo-500/25 bg-indigo-50/70 dark:bg-indigo-950/30 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>AI Email Intelligence</span>
              </div>
              {email.category === 'Spam' ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Suspicious / Links Stripped
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {email.redactionCount > 0
                    ? `${email.redactionCount} sensitive field${email.redactionCount > 1 ? 's' : ''} masked`
                    : 'Read-only · Safe view'}
                </span>
              )}
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
              {email.aiSummary}
            </p>

            {email.actionItems.length > 0 && (
              <div className="mt-3.5 border-t border-indigo-200/70 dark:border-indigo-500/20 pt-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Detected Action Items
                </div>
                <ul className="mt-1.5 space-y-1.5">
                  {email.actionItems.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Extracted Deadline & Meeting Strip */}
          {(email.deadline || email.meeting) && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {email.deadline && (
                <div className="rounded-xl border border-amber-200/80 dark:border-amber-500/25 bg-amber-50/60 dark:bg-amber-950/20 px-4 py-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Extracted Deadline</span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {email.deadline.title}
                  </div>
                  <div className="mt-0.5 font-mono text-xs tabular-nums text-amber-700 dark:text-amber-300">
                    Due: {email.deadline.dueLabel}
                  </div>
                </div>
              )}

              {email.meeting && (
                <div className="rounded-xl border border-violet-200/80 dark:border-violet-500/25 bg-violet-50/60 dark:bg-violet-950/20 px-4 py-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-violet-700 dark:text-violet-400">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Detected Event</span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {email.meeting.title}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    {email.meeting.when} · {email.meeting.location}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Sanitized Message Content */}
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Sanitized Message Body
            </h3>
            <div className="mt-2 whitespace-pre-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#070B18] p-4 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
              {email.body}
            </div>
          </section>

          {/* Attachments */}
          {email.attachments.length > 0 && (
            <section>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Attachments (Metadata Only)
              </h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {email.attachments.map((att, idx) => (
                  <div
                    key={idx}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131C36] px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300"
                  >
                    <Paperclip className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span className="font-mono">{att.name}</span>
                    <span className="text-slate-400 tabular-nums">{att.sizeLabel}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Read-Only Suggested Reply */}
          {email.suggestedReply && (
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#131C36]/60 p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Suggested Reply Draft · Read-Only (Never Auto-Sent)
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E152B] px-2.5 py-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy Draft'}
                </button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                “{email.suggestedReply}”
              </p>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-4 border-t border-slate-200 dark:border-slate-800 px-6 py-3.5 bg-slate-50/60 dark:bg-[#0B1124]">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            SignalPost operates strictly read-only — external links are neutralized and mail is never modified.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-indigo-500 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
