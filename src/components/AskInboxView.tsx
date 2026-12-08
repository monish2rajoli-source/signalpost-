import { useRef, useState, type FormEvent } from 'react';
import { ExternalLink, MessageSquareText, Send, ShieldCheck, Sparkles } from 'lucide-react';
import { askYourInbox } from '../lib/api';
import {
  answerInboxQuestionLocally,
  type InboxChatTurn,
  type RichEmailItem,
} from '../lib/previewEmails';

interface AskInboxViewProps {
  emails: RichEmailItem[];
  isDemoMode: boolean;
  messages: InboxChatTurn[];
  onAppendTurns: (turns: InboxChatTurn[]) => void;
  onSelectEmail: (email: RichEmailItem) => void;
}

const SUGGESTED_QUESTIONS = [
  "Summarize today's emails.",
  'What did my professor send me?',
  'Which emails require action?',
  'What deadlines are coming up?',
  'Did I receive any bank notifications today?',
  'Find emails about my assignments.',
];

export function AskInboxView({
  emails,
  isDemoMode,
  messages,
  onAppendTurns,
  onSelectEmail,
}: AskInboxViewProps) {
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const emailById = new Map(emails.map((e) => [e.id, e]));

  const sendQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || isTyping) return;

    const userTurn: InboxChatTurn = {
      id: `ask-u-${Date.now()}`,
      role: 'user',
      text: question,
      sourceEmailIds: [],
      timestamp: new Date().toISOString(),
    };
    onAppendTurns([userTurn]);
    setInput('');
    setIsTyping(true);

    window.setTimeout(() => {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 50);

    try {
      const payloadEmails = emails.slice(0, 35).map((e) => ({
        id: e.id,
        senderName: e.senderName,
        senderEmail: e.senderEmail,
        subject: e.subject,
        dateLabel: e.timeLabel,
        category: e.category,
        priority: e.priority,
        aiSummary: e.aiSummary,
        bodyExcerpt: e.body.slice(0, 600),
        deadlineLabel: e.deadline?.dueLabel,
      }));

      const history = messages.slice(-6).map((m) => ({
        role: m.role,
        text: m.text,
      }));

      const result = await askYourInbox(question, payloadEmails, history);
      const validSources = result.sourceEmailIds.filter((id) => emailById.has(id));

      const assistantTurn: InboxChatTurn = {
        id: `ask-a-${Date.now() + 1}`,
        role: 'assistant',
        text: result.answer,
        sourceEmailIds: validSources,
        timestamp: new Date().toISOString(),
        provider: result.provider,
      };
      onAppendTurns([assistantTurn]);
    } catch {
      // Deterministic grounded fallback (especially when API key isn't set or offline)
      const local = answerInboxQuestionLocally(question, emails);
      const fallbackTurn: InboxChatTurn = {
        id: `ask-a-${Date.now() + 1}`,
        role: 'assistant',
        text: local.answer,
        sourceEmailIds: local.sourceEmailIds,
        timestamp: new Date().toISOString(),
        provider: 'local-grounded',
      };
      onAppendTurns([fallbackTurn]);
    } finally {
      setIsTyping(false);
      window.setTimeout(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <MessageSquareText className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <h1 className="font-[var(--font-display)] text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Ask Your Inbox
              </h1>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Ask natural questions across your authorized emails. Every answer cites clickable source messages and never mixes data across users.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <ShieldCheck className="h-4 w-4" />
            <span>
              {isDemoMode
                ? `Demo Mode · ${emails.length} sample emails`
                : `Isolated Scope · ${emails.length} authorized emails`}
            </span>
          </div>
        </div>

        {/* Suggested Questions */}
        <div className="mt-4 flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={isTyping}
              onClick={() => void sendQuestion(q)}
              className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#131D3A] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-400 dark:hover:border-indigo-500/60 hover:text-indigo-700 dark:hover:text-indigo-300 disabled:opacity-60 transition-colors"
            >
              {q}
            </button>
          ))}
        </div>
      </section>

      {/* Conversation Thread */}
      <section className="flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] overflow-hidden min-h-[420px]">
        <div className="flex-1 space-y-4 overflow-y-auto p-5 max-h-[540px]">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                <Sparkles className="h-5 w-5" />
              </div>
              <h2 className="mt-3 font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white">
                Ready to search and synthesize your inbox
              </h2>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Click any suggested prompt above or type your own question below. Cited emails will appear as clickable reference cards.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const sources = msg.sourceEmailIds
                .map((id) => emailById.get(id))
                .filter((e): e is RichEmailItem => Boolean(e));

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-2xl rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-indigo-600 text-white'
                        : 'border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1124] text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {msg.text}
                  </div>

                  {/* Clickable Source Email Cards */}
                  {msg.role === 'assistant' && sources.length > 0 && (
                    <div className="mt-2.5 w-full max-w-2xl space-y-1.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Cited Source Emails ({sources.length})
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {sources.map((src) => (
                          <button
                            key={src.id}
                            type="button"
                            onClick={() => onSelectEmail(src)}
                            className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A34] px-3.5 py-2.5 text-left hover:border-indigo-400 dark:hover:border-indigo-500/60 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {src.senderName}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400 line-clamp-1">
                                {src.subject}
                              </div>
                              <div className="mt-1 font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
                                {src.category} · {src.timeLabel}
                              </div>
                            </div>
                            <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {isTyping && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-bounce" />
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:150ms]" />
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:300ms]" />
              </span>
              <span>Analyzing your authorized emails…</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0A1022] p-3.5"
        >
          <input
            type="text"
            aria-label="Ask a question about your inbox"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask anything about your emails (e.g., “What deadlines are due this week?”)…"
            className="min-w-0 flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E152B] px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || isTyping}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5" />
            Ask
          </button>
        </form>
      </section>
    </div>
  );
}
