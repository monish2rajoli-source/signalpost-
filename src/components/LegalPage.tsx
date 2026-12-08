import { ArrowLeft, Download, Moon, ShieldCheck, Sun } from 'lucide-react';

interface LegalPageProps {
  kind: 'privacy' | 'terms';
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onNavigateHome: () => void;
  onSwitchKind: (kind: 'privacy' | 'terms') => void;
}

export function LegalPage({
  kind,
  theme,
  onToggleTheme,
  onNavigateHome,
  onSwitchKind,
}: LegalPageProps) {
  const isPrivacy = kind === 'privacy';

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#070B18] text-slate-900 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#070B18]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#152040]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to SignalPost
            </button>
            <div className="flex items-center gap-2 font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white">
              <img
                src="/signalpost-logo.jpg"
                alt="SignalPost logo"
                referrerPolicy="no-referrer"
                className="h-6 w-6 rounded-md object-cover"
              />
              <span>SignalPost</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSwitchKind(isPrivacy ? 'terms' : 'privacy')}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            >
              {isPrivacy ? 'Terms of Service' : 'Privacy Policy'}
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 sm:px-6 py-12 space-y-8">
        <div className="space-y-3 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
            <ShieldCheck className="h-4 w-4" />
            <span>Open-Source Legal &amp; Compliance</span>
          </div>
          <h1 className="font-[var(--font-display)] text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {isPrivacy ? 'SignalPost Privacy Policy' : 'SignalPost Terms of Service'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Effective Date: December 2026 · Contact: monish2.rajoli@gmail.com
          </p>
        </div>

        {isPrivacy ? (
          <div className="space-y-6 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <section className="space-y-2">
              <h2 className="font-[var(--font-display)] text-lg font-bold text-slate-900 dark:text-white">
                1. What Data SignalPost Accesses
              </h2>
              <p>
                SignalPost is a read-only AI email assistant. Depending on the connection method you choose:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Google OAuth (Read-Only Gmail):</strong> Requests strictly the minimum{' '}
                  <code className="font-mono text-xs">https://www.googleapis.com/auth/gmail.readonly</code>{' '}
                  scope to read recent and unread messages and generate daily digests, deadline reminders, and inbox Q&amp;A. SignalPost cannot send, modify, archive, or delete emails.
                </li>
                <li>
                  <strong>Passwordless Email OTP:</strong> Stores only a scrypt-hashed, single-use 6-digit verification code in server memory for up to 5 minutes and reads forwarded emails strictly isolated to your unique forwarding tag in read-only IMAP mode.
                </li>
                <li>
                  <strong>Read-Only IMAP:</strong> Credentials remain strictly in memory during your active session and open mailboxes using read-only <code className="font-mono text-xs">EXAMINE</code> mode.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-[var(--font-display)] text-lg font-bold text-slate-900 dark:text-white">
                2. Google API Services User Data Policy (Limited Use)
              </h2>
              <p>
                SignalPost&apos;s use and transfer to any other app of information received from Google APIs adheres to the{' '}
                <strong>Google API Services User Data Policy</strong>, including the{' '}
                <strong>Limited Use</strong> requirements. Gmail message content is processed ephemerally solely to generate user-facing summaries, deadlines, and Ask Your Inbox answers for the authenticated owner. We never sell user data, never use Gmail data for advertising, and never train generalized AI/ML models on your emails.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-[var(--font-display)] text-lg font-bold text-slate-900 dark:text-white">
                3. Privacy Protection &amp; Ephemeral Storage
              </h2>
              <p>
                Before summarization or display, SignalPost automatically masks credit card numbers, bank account numbers, and verification codes (OTPs), and neutralizes clickable links. Raw email bodies are never permanently stored in our database. Only structured digest metadata, user preferences, and user-approved deadlines are stored under your isolated user ID in Firebase Firestore.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-[var(--font-display)] text-lg font-bold text-slate-900 dark:text-white">
                4. Revoking Access &amp; Deleting Your Data
              </h2>
              <p>
                You can disconnect Gmail, clear session tokens, and permanently delete all stored local and cloud Firestore records at any time from <strong>Settings → Privacy &amp; Data Controls</strong>, or revoke Google OAuth access directly at{' '}
                <a
                  href="https://myaccount.google.com/permissions"
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-indigo-600 dark:text-indigo-400 underline underline-offset-2"
                >
                  myaccount.google.com/permissions
                </a>
                .
              </p>
            </section>
          </div>
        ) : (
          <div className="space-y-6 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <section className="space-y-2">
              <h2 className="font-[var(--font-display)] text-lg font-bold text-slate-900 dark:text-white">
                1. Open-Source Software License &amp; Purpose
              </h2>
              <p>
                SignalPost is provided as a free, open-source AI email assistant designed to help users summarize inboxes, detect deadlines, and inspect messages using strict read-only access. There are no paid subscriptions or hidden charges.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-[var(--font-display)] text-lg font-bold text-slate-900 dark:text-white">
                2. Read-Only Guarantee &amp; User Control
              </h2>
              <p>
                SignalPost never sends emails, deletes messages, or modifies your mailbox state. Any suggested reply drafts or calendar exports (<code className="font-mono text-xs">.ics</code>) are user-initiated and copy-only. You remain solely responsible for verifying extracted deadlines, financial amounts, and urgent notices against the original emails.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-[var(--font-display)] text-lg font-bold text-slate-900 dark:text-white">
                3. Acceptable Use &amp; Disclaimer
              </h2>
              <p>
                You may only connect email accounts that you own or are explicitly authorized to access. SignalPost is provided &ldquo;as is&rdquo; without warranty of any kind, and AI-generated summaries may occasionally miss nuance or context from complex email threads.
              </p>
            </section>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-4 text-xs text-slate-600 dark:text-slate-400">
          <span>Need the square SignalPost icon for Google Cloud OAuth Branding?</span>
          <a
            href="/signalpost-logo.jpg"
            download="signalpost-logo.jpg"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131D3A] px-3 py-1.5 font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5" />
            Download App Logo
          </a>
        </div>
      </main>
    </div>
  );
}
