import { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  ChevronDown,
  Inbox,
  KeyRound,
  Lock,
  MailCheck,
  MessageSquareText,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface LandingPageProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onGetStarted: () => void;
  onOpenPreview: () => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
}

const FAQS = [
  {
    q: 'Does SignalPost ever modify, delete, or send emails from my account?',
    a: 'Never. SignalPost requests strict read-only Gmail access (gmail.readonly) or opens IMAP folders with EXAMINE read-only mode. Suggested replies are copy-only and never auto-sent.',
  },
  {
    q: 'Can I explore the full AI platform without connecting my personal Gmail?',
    a: 'Yes. Click "Preview AI Digest" to launch Interactive Demo Mode with 16 realistic fictional emails, AI summaries, deadline extraction, Ask Your Inbox chat, and productivity analytics.',
  },
  {
    q: 'How does Passwordless Email OTP authentication work?',
    a: 'Enter your email address, receive a time-limited 6-digit code hashed with scrypt on the backend (5-minute expiry, rate-limited, single-use), and sign in without sharing your email password.',
  },
  {
    q: 'How does SignalPost handle sensitive data like bank cards or OTP codes?',
    a: 'Before emails are summarized or displayed, SignalPost automatically masks credit card numbers, account digits, and verification codes, and strips clickable tracking/phishing URLs.',
  },
  {
    q: 'Can I export detected deadlines to Google Calendar or Apple Calendar?',
    a: 'Yes. Every assignment, payment due date, and meeting extracted from your inbox can be exported as a standard .ics calendar file in one click.',
  },
  {
    q: 'Is my email data mixed with other users?',
    a: 'No. Every Ask Your Inbox query and cloud Firestore document is strictly scoped to the authenticated user ID, and you can delete all stored cloud and local data anytime from Settings.',
  },
];

const MOCKUP_TABS = [
  {
    id: 'digest',
    label: 'Daily Digest',
    kicker: 'Today · 16 messages scanned · 72% noise filtered',
    items: [
      {
        sender: 'Dr. Arvind Kulkarni',
        tag: 'Assignment',
        title: 'CS-402 Lab 4 Raft Consensus due tonight at 11:59 PM',
        meta: 'Due Today, 11:59 PM · 12 partition tests + PDF',
        accent: 'text-rose-400',
      },
      {
        sender: 'CloudInfra Billing',
        tag: 'Urgent',
        title: 'Auto-payment of $1,420.00 declined on card •••• 4242',
        meta: '6-hour grace window · 3 sensitive fields masked',
        accent: 'text-amber-400',
      },
      {
        sender: 'Rohan Verma · Recruiting',
        tag: 'Meeting',
        title: 'Backend Systems Architecture Interview — Tomorrow 3:00 PM',
        meta: '60-min panel · Confirmation reply drafted',
        accent: 'text-indigo-400',
      },
    ],
  },
  {
    id: 'ask',
    label: 'Ask Your Inbox',
    kicker: 'Grounded strictly in your authorized messages',
    items: [
      {
        sender: 'You asked',
        tag: 'Query',
        title: '“What deadlines and bank alerts arrived today?”',
        meta: 'Answered in 0.8s with 3 verified source citations',
        accent: 'text-violet-400',
      },
      {
        sender: 'SignalPost AI',
        tag: 'Answer',
        title: 'CS-402 Lab 4 is due tonight at 11:59 PM; Apex Bank card •••• 3914 ($684.50) is due Dec 15; CloudInfra charge ($1,420) needs update within 6h.',
        meta: 'Sources: Dr. Arvind Kulkarni · Apex Bank · CloudInfra Billing',
        accent: 'text-emerald-400',
      },
    ],
  },
  {
    id: 'deadlines',
    label: 'Deadlines',
    kicker: '7 extracted tasks · Zero hallucinated dates',
    items: [
      {
        sender: 'Payment · Critical',
        tag: '6h left',
        title: 'Resolve failed $1,420.00 CloudInfra production charge',
        meta: 'Linked to Invoice_DEC2026_1420.pdf',
        accent: 'text-rose-400',
      },
      {
        sender: 'Assignment · Critical',
        tag: 'Today 11:59 PM',
        title: 'Submit CS-402 Lab 4 Raft Consensus & Benchmark PDF',
        meta: 'Linked to Dr. Arvind Kulkarni',
        accent: 'text-amber-400',
      },
      {
        sender: 'Meeting · High',
        tag: 'Tomorrow 3:00 PM',
        title: 'Backend Systems Architecture Interview Panel',
        meta: 'Exportable to .ics calendar',
        accent: 'text-indigo-400',
      },
    ],
  },
] as const;

export function LandingPage({
  theme,
  onToggleTheme,
  onGetStarted,
  onOpenPreview,
  onOpenPrivacy,
  onOpenTerms,
}: LandingPageProps) {
  const [mockupTab, setMockupTab] = useState<'digest' | 'ask' | 'deadlines'>('digest');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const activeMockup = MOCKUP_TABS.find((t) => t.id === mockupTab) || MOCKUP_TABS[0];

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#070B18] text-slate-900 dark:text-slate-100 selection:bg-indigo-500/30">
      {/* 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#070B18]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          {/* Left: Brand Wordmark */}
          <a
            href="#top"
            className="flex items-center gap-2.5 font-[var(--font-display)] text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            <img
              src="/signalpost-logo.jpg"
              alt="SignalPost app logo"
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-lg object-cover shadow-sm shadow-indigo-500/30"
            />
            <span>SignalPost</span>
          </a>

          {/* Center: 5 Single-Line Navigation Links */}
          <nav
            aria-label="Primary landing navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <a href="#features" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap">
              How It Works
            </a>
            <button
              type="button"
              onClick={onOpenPreview}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
            >
              Interactive Preview
            </button>
            <a href="#open-source" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap">
              Open Source
            </a>
            <a href="#faq" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap">
              FAQ
            </a>
          </nav>

          {/* Right: Theme Icon + Install App + Single Primary CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onGetStarted}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap shadow-sm shadow-indigo-600/25"
            >
              Launch Workspace
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="relative overflow-hidden pt-16 pb-20 sm:pt-24 sm:pb-28">
        {/* Subtle Ambient Dark-Navy & Purple Radial Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-[420px] max-w-4xl rounded-full bg-gradient-to-tr from-indigo-600/18 via-violet-600/16 to-sky-500/10 blur-3xl"
        />

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600 dark:text-indigo-400">
              AI-Powered Read-Only Email Intelligence
            </p>
            <h1 className="mt-4 font-[var(--font-display)] text-4xl sm:text-6xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08]">
              Your Inbox. Simplified by AI.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base sm:text-lg leading-relaxed text-slate-600 dark:text-slate-300">
              SignalPost turns inbox overload into structured daily AI digests, surfaces urgent deadlines and meetings automatically, and lets you ask questions directly against your authorized emails — with strict read-only privacy.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={onGetStarted}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 hover:from-indigo-500 hover:to-violet-500 transition-all"
              >
                Launch Workspace
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onOpenPreview}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E152B] px-6 py-3 text-sm font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#152040] transition-colors"
              >
                <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                Preview AI Digest
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Strict Read-Only Access
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MailCheck className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                Passwordless Email OTP & Gmail OAuth
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                Instant Interactive Demo Mode
              </span>
            </div>
          </div>

          {/* Interactive Dashboard Preview Mockup */}
          <div className="mx-auto mt-14 max-w-5xl rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#0D1429]/95 shadow-2xl shadow-indigo-950/15 dark:shadow-black/50 backdrop-blur-md overflow-hidden">
            {/* Mockup Top Chrome */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5 bg-slate-50/80 dark:bg-[#0A1022]">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                <span className="ml-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                  signalpost.app / workspace
                </span>
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-[#131D3A] p-1">
                {MOCKUP_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMockupTab(tab.id)}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      mockupTab === tab.id
                        ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mockup Interior */}
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left KPI Column */}
              <div className="border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 p-5 lg:col-span-4 space-y-4 bg-slate-50/40 dark:bg-[#0B1124]">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Today&apos;s Snapshot
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A34] p-3.5">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Important</div>
                    <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                      9
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A34] p-3.5">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Deadlines</div>
                    <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                      7
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A34] p-3.5">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Meetings</div>
                    <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-violet-600 dark:text-violet-400">
                      3
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A34] p-3.5">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Focus Score</div>
                    <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      88
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-500/20 bg-indigo-50/60 dark:bg-indigo-950/25 p-3.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                    Privacy shield:
                  </span>{' '}
                  5 card &amp; OTP digits masked automatically; 1 phishing attempt quarantined.
                </div>
              </div>

              {/* Right Interactive Preview Feed */}
              <div className="p-5 sm:p-6 lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-slate-200 dark:border-slate-800">
                  <div className="font-[var(--font-display)] text-sm font-bold text-slate-900 dark:text-white">
                    {activeMockup.label}
                  </div>
                  <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {activeMockup.kicker}
                  </div>
                </div>

                <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800/80">
                  {activeMockup.items.map((item, idx) => (
                    <div key={idx} className="py-3.5 first:pt-2 last:pb-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.sender}
                        </span>
                        <span className={`font-mono font-semibold ${item.accent}`}>
                          {item.tag}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-200 leading-snug">
                        {item.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {item.meta}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-5 flex justify-end">
                  <button
                    type="button"
                    onClick={onOpenPreview}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-500"
                  >
                    Try the full 16-email Interactive Preview
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Bento Grid */}
      <section id="features" className="border-t border-slate-200/80 dark:border-slate-800/80 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600 dark:text-indigo-400">
              Capabilities
            </p>
            <h2 className="mt-2 font-[var(--font-display)] text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Built to surface signal and eliminate inbox fatigue
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Every module is engineered around read-only privacy, deterministic deduplication, and structured AI outputs.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Sparkles,
                title: 'Structured Daily AI Digests',
                desc: 'Group threads into Priority, Deadlines, Waiting on Others, Other Notable, and filtered Noise/Spam — with optional 30-second spoken audio briefings.',
              },
              {
                icon: MessageSquareText,
                title: 'Ask Your Inbox AI Chat',
                desc: 'Ask natural questions like "What did my professor send?" or "Any bank alerts today?" and receive answers grounded exclusively in your emails with clickable citations.',
              },
              {
                icon: CalendarClock,
                title: 'Deadline & Meeting Center',
                desc: 'Automatically detect assignment cutoffs, credit card due dates, and interview invites — complete with check-off tracking, reminders, and .ics calendar export.',
              },
              {
                icon: MailCheck,
                title: 'Passwordless OTP + OAuth + IMAP',
                desc: 'Connect using Read-Only Gmail OAuth, Read-Only IMAP (EXAMINE), or Passwordless 6-digit Email OTP verification with zero email passwords requested.',
              },
              {
                icon: ShieldCheck,
                title: 'Secret Masking & Phishing Defense',
                desc: 'Card numbers, account digits, and OTP codes are redacted automatically while external links are neutralized and prompt-injection payloads are flagged.',
              },
              {
                icon: BarChart3,
                title: 'Interactive Inbox Analytics',
                desc: 'Visualize daily volume, Important vs. Promotional trends, category breakdowns, frequent senders, and your daily focus score.',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-6 transition-colors hover:border-indigo-300 dark:hover:border-indigo-500/40"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-[var(--font-display)] text-base font-bold text-slate-900 dark:text-white">
                    {feat.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {feat.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-100/50 dark:bg-[#0A1022] py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600 dark:text-indigo-400">
              How It Works
            </p>
            <h2 className="mt-2 font-[var(--font-display)] text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              From raw inbox to actionable clarity in three steps
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              {
                step: '01',
                title: 'Connect Read-Only or Launch Demo Mode',
                desc: 'Explore immediately with 16 realistic sample emails, or connect your inbox using Gmail OAuth (gmail.readonly), Passwordless Email OTP, or Read-Only IMAP.',
              },
              {
                step: '02',
                title: 'Sanitize, Classify & Extract Structure',
                desc: 'The server-side AI pipeline redacts sensitive fields, neutralizes untrusted links, detects deadlines and meetings, and separates urgent messages from promotions.',
              },
              {
                step: '03',
                title: 'Review Digests, Track Deadlines & Chat',
                desc: 'Skim your Daily Digest, check off upcoming deadlines, inspect analytics trends, or ask follow-up questions in Ask Your Inbox with verified source links.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-6"
              >
                <div className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  STEP {item.step}
                </div>
                <h3 className="mt-3 font-[var(--font-display)] text-lg font-bold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Privacy & Security Section */}
      <section className="border-t border-slate-200/80 dark:border-slate-800/80 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-center">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-600 dark:text-emerald-400">
                Privacy &amp; Security Architecture
              </p>
              <h2 className="mt-2 font-[var(--font-display)] text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Engineered with zero-trust inbox boundaries
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Built from day one so credentials stay off the client, raw email bodies are never stored permanently, and every user can revoke access or wipe data with a single click.
              </p>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[
                {
                  icon: ShieldCheck,
                  title: 'Minimal Read-Only Scopes',
                  desc: 'Only gmail.readonly or IMAP EXAMINE — cannot delete, archive, or transmit mail.',
                },
                {
                  icon: KeyRound,
                  title: 'Hashed 5-Minute OTP Auth',
                  desc: 'OTPs are hashed with scrypt, rate-limited, single-use, and expire after 5 minutes.',
                },
                {
                  icon: Lock,
                  title: 'Per-User Tenant Isolation',
                  desc: 'Cloud Firestore rules enforce strict owner-only reads and writes with verified auth.',
                },
                {
                  icon: Inbox,
                  title: 'Instant Data Revocation',
                  desc: 'Disconnect Gmail, clear session tokens, and delete stored cloud & local records anytime.',
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-5"
                  >
                    <Icon className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                      {card.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {card.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Open Source & Open Model Section */}
      <section id="open-source" className="border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-100/50 dark:bg-[#0A1022] py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600 dark:text-indigo-400">
              Open Source &amp; Open Model
            </p>
            <h2 className="mt-2 font-[var(--font-display)] text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Free forever. Transparent, self-hostable, and model-agnostic.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              SignalPost is built as an open-source project with zero paywalls, zero subscription tiers, and a modular AI provider layer so you can swap in open-weight or cloud models seamlessly.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              {
                title: '100% Open Source Codebase',
                desc: 'Inspect every read-only Gmail, IMAP, and OTP authentication boundary directly. Fork, customize, and self-host on your own machine or cloud.',
              },
              {
                title: 'Open & Pluggable AI Layer',
                desc: 'Clean backend provider abstraction lets you run Gemini or connect open-weight models (Llama, Mistral, Qwen, Ollama) without rewriting the app.',
              },
              {
                title: 'All Features Unlocked',
                desc: 'Daily AI digests, Ask Your Inbox chat, Deadline & Reminder Center, Recharts Analytics, audio briefings, and .ics exports are open to everyone.',
              },
            ].map((card) => (
              <div
                key={card.title}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-6"
              >
                <h3 className="font-[var(--font-display)] text-base font-bold text-slate-900 dark:text-white">
                  {card.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {card.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="border-t border-slate-200/80 dark:border-slate-800/80 py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600 dark:text-indigo-400">
              FAQ
            </p>
            <h2 className="mt-2 font-[var(--font-display)] text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Common questions
            </h2>
          </div>

          <div className="mt-10 divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B]">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={faq.q} className="px-6 py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-4 text-left text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                        isOpen ? 'rotate-180 text-indigo-500' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {faq.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#050814] py-12">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:px-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 font-[var(--font-display)] text-base font-bold text-slate-900 dark:text-white">
              <img
                src="/signalpost-logo.jpg"
                alt="SignalPost logo"
                referrerPolicy="no-referrer"
                className="h-6 w-6 rounded-md object-cover"
              />
              <span>SignalPost</span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Your Inbox, Simplified by AI · Read-Only Privacy Architecture
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600 dark:text-slate-400">
            <button type="button" onClick={onOpenPreview} className="hover:text-slate-900 dark:hover:text-white">
              Interactive Preview
            </button>
            <button type="button" onClick={onGetStarted} className="hover:text-slate-900 dark:hover:text-white">
              Launch Dashboard
            </button>
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                onOpenPrivacy();
              }}
              className="hover:text-slate-900 dark:hover:text-white"
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                onOpenTerms();
              }}
              className="hover:text-slate-900 dark:hover:text-white"
            >
              Terms of Service
            </a>
            <a
              href="/signalpost-logo.jpg"
              download="signalpost-logo.jpg"
              className="hover:text-slate-900 dark:hover:text-white"
            >
              Download Logo
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
