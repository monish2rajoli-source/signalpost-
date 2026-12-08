import { useState, type FormEvent } from 'react';
import { CornerDownLeft } from 'lucide-react';
import type { ChatCommandMessage } from '../lib/types';

interface CommandConsoleProps {
  messages: ChatCommandMessage[];
  paused: boolean;
  isBusy: boolean;
  compact?: boolean;
  onSendCommand: (text: string) => Promise<void>;
}

const QUICK_COMMANDS = [
  'show last digest',
  'weekly summary',
  'change interval 6h',
];

export function CommandConsole({
  messages,
  paused,
  isBusy,
  compact = false,
  onSendCommand,
}: CommandConsoleProps) {
  const [input, setInput] = useState('');

  const submit = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isBusy) return;
    setInput('');
    await onSendCommand(trimmed);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit(input);
  };

  return (
    <section
      aria-label="Agent Command Console"
      className={`flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] ${
        compact ? 'h-[calc(100vh-116px)] sticky top-[84px]' : 'min-h-[560px]'
      }`}
    >
      <div className="border-b border-slate-200 dark:border-slate-800 px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Agent Commands</h2>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {paused ? 'Paused' : 'Active'}
          </span>
        </div>
        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
          Control schedule, VIP/mute rules, mark handled, or report misclassifications.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200/80 dark:border-slate-800/80 px-4 py-2.5">
        <button
          type="button"
          onClick={() => void submit(paused ? 'resume' : 'pause')}
          disabled={isBusy}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#131D3A] px-2 py-1 text-[11px] font-mono text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A264A] whitespace-nowrap"
        >
          {paused ? 'resume' : 'pause'}
        </button>
        {QUICK_COMMANDS.map((cmd) => (
          <button
            key={cmd}
            type="button"
            onClick={() => void submit(cmd)}
            disabled={isBusy}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#131D3A] px-2 py-1 text-[11px] font-mono text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A264A] whitespace-nowrap"
          >
            {cmd}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`text-xs ${
              msg.role === 'user'
                ? 'ml-6 rounded-xl bg-indigo-600 px-3 py-2 text-white'
                : 'mr-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1124] px-3 py-2 text-slate-800 dark:text-slate-200'
            }`}
          >
            {msg.actionSummary && (
              <div className="mb-1 font-mono text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                {msg.actionSummary}
              </div>
            )}
            <div className="whitespace-pre-wrap font-sans text-xs leading-relaxed">
              {msg.text}
            </div>
          </div>
        ))}
        {isBusy && (
          <div className="mr-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1124] px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
            Processing command…
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="border-t border-slate-200 dark:border-slate-800 p-3">
        <label htmlFor={compact ? 'dock-cmd-input' : 'full-cmd-input'} className="sr-only">
          Enter agent command
        </label>
        <div className="flex items-center gap-2">
          <input
            id={compact ? 'dock-cmd-input' : 'full-cmd-input'}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="e.g. add vip cfo@acme.io, mark handled 1"
            className="min-w-0 flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1124] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={isBusy || !input.trim()}
            aria-label="Send agent command"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            <CornerDownLeft className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>
    </section>
  );
}
