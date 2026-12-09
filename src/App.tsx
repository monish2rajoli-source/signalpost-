import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BarChart3,
  Bot,
  CalendarClock,
  ExternalLink,
  Home,
  Inbox,
  KeyRound,
  LayoutDashboard,
  Mail,
  MailCheck,
  Menu,
  MessageSquareText,
  Moon,
  RefreshCw,
  Settings,
  Sparkles,
  Star,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import {
  analyzeThreadsWithGemini,
  dispatchWebhookDigest,
  fetchGmailThreads,
  interpretNaturalCommand,
  type GmailFetchError,
} from './lib/api';
import {
  clearAccessToken,
  formatFirebaseAuthError,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './lib/auth';
import { registerAndroidBackHandler, syncAndroidStatusBar } from './lib/androidBridge';
import { executeUserCommand } from './lib/commands';
import {
  buildSampleClassifiedItems,
  buildSampleEphemeralThreads,
} from './lib/demoData';
import {
  compileDigestCycle,
  formatDigestMarkdown,
} from './lib/digestEngine';
import type { ResolvedScanWindow } from './lib/digestTools';
import {
  appendChatTurnToCloud,
  deleteAllUserCloudData,
  ensureUserProfile,
  saveDeadlineTaskToCloud,
  saveDigestSummaryToCloud,
  updateUserPreferencesInCloud,
} from './lib/firestoreStore';
import {
  clearImapSession,
  fetchImapThreads,
  getImapSession,
  setImapSession,
  type ImapCredentials,
} from './lib/imapClient';
import {
  clearOtpSession,
  fetchCollectorThreads,
  getOtpSession,
  setOtpSession,
  type OtpCollectorSession,
} from './lib/otpClient';
import {
  buildDemoInboxEmails,
  type InboxChatTurn,
  type RichEmailCategory,
  type RichEmailItem,
} from './lib/previewEmails';
import { loadMinimalState, resetMinimalState, saveMinimalState } from './lib/storage';
import type {
  AgentConfig,
  ClassifiedEmailItem,
  DigestCycle,
  DigestInterval,
  EmailCategory,
  EphemeralEmailThread,
  MinimalAgentState,
} from './lib/types';
import { AiBotView } from './components/AiBotView';
import { AnalyticsView } from './components/AnalyticsView';
import { AskInboxView } from './components/AskInboxView';
import { CommandConsole } from './components/CommandConsole';
import { DeadlinesCenterView } from './components/DeadlinesCenterView';
import { DigestView } from './components/DigestView';
import { EmailDetailModal } from './components/EmailDetailModal';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { ImapConnectModal } from './components/ImapConnectModal';
import { ImportEmailsModal } from './components/ImportEmailsModal';
import { InboxListView } from './components/InboxListView';
import { InteractivePreviewPage } from './components/InteractivePreviewPage';
import { LandingPage } from './components/LandingPage';
import { LegalPage } from './components/LegalPage';
import { OtpConnectModal } from './components/OtpConnectModal';
import { OverviewView } from './components/OverviewView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { RulesSettingsView } from './components/RulesSettingsView';
import { ToastContainer, type ToastMessage } from './components/ToastContainer';

type AppRoute = 'landing' | 'preview' | 'dashboard' | 'privacy' | 'terms';
type DashboardTab =
  | 'overview'
  | 'bot'
  | 'digest'
  | 'inbox'
  | 'important'
  | 'deadlines'
  | 'ask'
  | 'analytics'
  | 'settings';

const THEME_KEY = 'signalpost_theme_v1';

function mapClassifiedToRichEmails(digest: DigestCycle): RichEmailItem[] {
  const hasFullList = Array.isArray(digest.allItems) && digest.allItems.length > 0;
  const rawCombined: ClassifiedEmailItem[] = hasFullList
    ? [...digest.allItems!, ...digest.carriedOver]
    : [...digest.priorityItems, ...digest.carriedOver, ...digest.otherNotable];

  // Deduplicate by threadId keeping the newest occurrence first
  const seenThreads = new Set<string>();
  const combined: ClassifiedEmailItem[] = [];
  for (const item of rawCombined) {
    if (!seenThreads.has(item.threadId)) {
      seenThreads.add(item.threadId);
      combined.push(item);
    }
  }

  const mapped: RichEmailItem[] = combined.map((item) => {
    const lower = `${item.subject} ${item.purpose} ${item.senderContext}`.toLowerCase();
    let category: RichEmailCategory = 'Important';
    if (item.category === 'Spam') category = 'Spam';
    else if (item.category === 'Noise') category = 'Promotional';
    else if (item.urgency === 'critical') category = 'Urgent';
    else if (/lab|assignment|homework|professor|course|capstone/i.test(lower)) category = 'Assignment';
    else if (/interview|meeting|calendar|invite|sync|call/i.test(lower)) category = 'Meeting';
    else if (/invoice|payment|bank|card|bill|receipt|statement/i.test(lower)) category = 'Finance';
    else if (item.category === 'Needed') category = 'Updates';

    const dt = new Date(item.receivedAt || digest.createdAt);
    const timeLabel = Number.isNaN(dt.getTime())
      ? 'Recent'
      : dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    return {
      id: item.id,
      threadId: item.threadId,
      senderName: item.senderName,
      senderEmail: item.senderEmail,
      senderRole: item.senderContext || 'Correspondent',
      subject: item.subject || item.purpose,
      receivedAt: item.receivedAt || digest.createdAt,
      dateKey: (item.receivedAt || digest.createdAt).slice(0, 10),
      timeLabel,
      unread: typeof item.isUnread === 'boolean' ? item.isUnread : !item.handled,
      category,
      priority: item.urgency,
      snippet: item.keyPoints[0] || item.purpose,
      body: [
        `Subject: ${item.subject}`,
        '',
        ...item.keyPoints.map((kp) => `• ${kp}`),
        '',
        `SignalPost Remark: ${item.remark}`,
      ].join('\n'),
      aiSummary: `${item.purpose} ${item.remark}`.trim(),
      actionItems: item.keyPoints,
      deadline: item.deadline
        ? {
            id: `dl-${item.id}`,
            title: item.purpose,
            dueLabel: item.deadline,
            dueIso: item.deadlineIso || digest.createdAt,
            kind:
              category === 'Assignment'
                ? 'assignment'
                : category === 'Finance'
                ? 'payment'
                : category === 'Meeting'
                ? 'meeting'
                : 'action',
            completed: Boolean(item.handled),
            reminderMinutes: 60,
          }
        : undefined,
      suggestedReply: item.suggestedReplyDraft,
      attachments: item.attachments.map((a) => ({
        name: a.name,
        sizeLabel: a.sizeBytes ? `${Math.max(1, Math.round(a.sizeBytes / 1024))} KB` : a.mimeType,
      })),
      redactionCount: item.redactionCount,
      isDemo: digest.source === 'sample',
    };
  });

  // Only synthesize fallback noiseExamples rows when legacy digest lacks full allItems
  if (!hasFullList) {
    digest.noiseExamples.forEach((ex, idx) => {
      mapped.push({
        id: `noise-${digest.id}-${idx}`,
        threadId: `thr-noise-${idx}`,
        senderName: ex.sender,
        senderEmail: ex.sender.toLowerCase().replace(/\s+/g, '.') + '@external.mail',
        senderRole: ex.category === 'Spam' ? 'Flagged External Sender' : 'Newsletter / Marketing',
        subject: ex.subject,
        receivedAt: digest.createdAt,
        dateKey: digest.createdAt.slice(0, 10),
        timeLabel: 'Filtered',
        unread: false,
        category: ex.category === 'Spam' ? 'Spam' : 'Promotional',
        priority: 'low',
        snippet: ex.subject,
        body: `Filtered as ${ex.category}${ex.confidence ? ` (${ex.confidence} confidence)` : ''}.\n\nSubject: ${ex.subject}`,
        aiSummary: `Automatically categorized as ${ex.category} so your priority inbox stays focused.`,
        actionItems: [],
        attachments: [],
        redactionCount: 0,
        isDemo: digest.source === 'sample',
      });
    });
  }

  return mapped;
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = window.localStorage.getItem(THEME_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });

  const [route, setRoute] = useState<AppRoute>(() => {
    if (typeof window === 'undefined') return 'dashboard';
    const pathname = window.location.pathname.toLowerCase();
    if (pathname === '/privacy' || pathname === '/privacy-policy') return 'privacy';
    if (pathname === '/terms' || pathname === '/terms-of-service') return 'terms';
    if (pathname === '/about' || pathname === '/home') return 'landing';
    const params = new URLSearchParams(window.location.search);
    if (params.get('preview') === '1') return 'preview';
    return 'dashboard';
  });

  const navigateRoute = useCallback((next: AppRoute) => {
    setRoute(next);
    if (typeof window !== 'undefined') {
      const nextPath =
        next === 'privacy'
          ? '/privacy'
          : next === 'terms'
          ? '/terms'
          : next === 'landing'
          ? '/about'
          : '/';
      if (window.location.pathname !== nextPath) {
        window.history.pushState({}, '', nextPath);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const pathname = window.location.pathname.toLowerCase();
      if (pathname === '/privacy' || pathname === '/privacy-policy') {
        setRoute('privacy');
      } else if (pathname === '/terms' || pathname === '/terms-of-service') {
        setRoute('terms');
      } else if (pathname === '/about' || pathname === '/home') {
        setRoute('landing');
      } else {
        setRoute('dashboard');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const [state, setState] = useState<MinimalAgentState>(() => {
    const loaded = loadMinimalState();
    if (loaded.digests.length === 0) {
      const now = new Date();
      const readyState: MinimalAgentState = {
        ...loaded,
        config: { ...loaded.config, setupCompleted: true },
      };
      const compiled = compileDigestCycle({
        classifiedItems: buildSampleClassifiedItems(now),
        rawThreads: buildSampleEphemeralThreads(now),
        previousState: readyState,
        source: 'sample',
        now,
      });
      return {
        ...readyState,
        digests: [compiled.digest],
        openItems: compiled.nextOpenItems,
        urgentAlerts: compiled.newUrgentAlerts,
        seenAlertFingerprints: compiled.nextSeenAlertFingerprints,
        seenThreadFingerprints: compiled.nextSeenThreadFingerprints,
        senderStats: compiled.nextSenderStats,
        lastCycleAt: now.toISOString(),
      };
    }
    return {
      ...loaded,
      config: { ...loaded.config, setupCompleted: true },
    };
  });

  const [activeTab, setActiveTab] = useState<DashboardTab>(() => {
    if (typeof window === 'undefined') return 'bot';
    const tab = new URLSearchParams(window.location.search).get('tab');
    const valid: DashboardTab[] = [
      'bot',
      'overview',
      'digest',
      'inbox',
      'important',
      'deadlines',
      'ask',
      'analytics',
      'settings',
    ];
    return valid.includes(tab as DashboardTab) ? (tab as DashboardTab) : 'bot';
  });
  const [selectedDigestId, setSelectedDigestId] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [hasToken, setHasToken] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authBanner, setAuthBanner] = useState<string | null>(null);
  const [authBannerHint, setAuthBannerHint] = useState<string | null>(null);
  const [authBannerAction, setAuthBannerAction] = useState<{ url: string; label: string } | null>(
    null
  );

  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [commandBusy, setCommandBusy] = useState(false);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [imapModalOpen, setImapModalOpen] = useState(false);
  const [imapEmail, setImapEmail] = useState<string | null>(null);
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpSession, setOtpSessionState] = useState<OtpCollectorSession | null>(null);

  const [activeEmailModal, setActiveEmailModal] = useState<RichEmailItem | null>(null);
  const [completedDeadlineIds, setCompletedDeadlineIds] = useState<Set<string>>(() => new Set());
  const [reminderOverrides, setReminderOverrides] = useState<Record<string, number>>({});
  const [askChatTurns, setAskChatTurns] = useState<InboxChatTurn[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [botStatusVersion, setBotStatusVersion] = useState(0);

  const stateRef = useRef(state);
  stateRef.current = state;

  // Apply Tailwind v4 dark/light theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage quota issues
    }
    void syncAndroidStatusBar(theme);
  }, [theme]);

  // Native Android hardware Back button handling
  useEffect(() => {
    return registerAndroidBackHandler(() => {
      if (activeEmailModal) {
        setActiveEmailModal(null);
        return true;
      }
      if (otpModalOpen) {
        setOtpModalOpen(false);
        return true;
      }
      if (imapModalOpen) {
        setImapModalOpen(false);
        return true;
      }
      if (importModalOpen) {
        setImportModalOpen(false);
        return true;
      }
      if (mobileNavOpen) {
        setMobileNavOpen(false);
        return true;
      }
      if (route !== 'dashboard') {
        navigateRoute('dashboard');
        return true;
      }
      if (activeTab !== 'bot') {
        setActiveTab('bot');
        return true;
      }
      return false;
    });
  }, [
    activeEmailModal,
    activeTab,
    imapModalOpen,
    importModalOpen,
    mobileNavOpen,
    navigateRoute,
    otpModalOpen,
    route,
  ]);

  const pushToast = useCallback(
    (title: string, description?: string, tone: ToastMessage['tone'] = 'info') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      if (user?.uid && user.emailVerified) {
        void updateUserPreferencesInCloud(user.uid, { theme: next }).catch(() => {});
      }
      return next;
    });
  }, [user]);

  // Persist minimal state locally
  useEffect(() => {
    saveMinimalState(state);
  }, [state]);

  // Firebase Auth listener + ensure verified user profile in Firestore
  useEffect(() => {
    const unsub = initAuth(
      (authedUser) => {
        setUser(authedUser);
        setHasToken(Boolean(getAccessToken()));
        setAuthBanner(null);
        setAuthBannerHint(null);
        if (authedUser.uid && authedUser.email && authedUser.emailVerified) {
          void ensureUserProfile(
            authedUser.uid,
            authedUser.email,
            authedUser.displayName
          ).catch(() => {});
        }
      },
      (maybeUser) => {
        setUser(maybeUser);
        setHasToken(false);
      }
    );
    return () => unsub();
  }, []);

  const demoEmails = useMemo(() => buildDemoInboxEmails(new Date()), []);

  const latestDigest = state.digests[0] || null;
  const isLiveConnected = hasToken || Boolean(imapEmail) || Boolean(otpSession);
  const isDemoMode = !isLiveConnected && (!latestDigest || latestDigest.source === 'sample');

  const workspaceEmails: RichEmailItem[] = useMemo(() => {
    if (!isDemoMode) {
      const liveDigest = state.digests.find(
        (d) =>
          d.source !== 'sample' &&
          ((d.allItems && d.allItems.length > 0) ||
            d.priorityItems.length > 0 ||
            d.otherNotable.length > 0 ||
            d.noiseExamples.length > 0)
      );
      if (liveDigest) {
        return mapClassifiedToRichEmails(liveDigest);
      }
      // When a live mailbox is connected, never silently fall back to fake demo emails
      if (isLiveConnected) {
        return [];
      }
    }
    return demoEmails;
  }, [isDemoMode, isLiveConnected, state.digests, demoEmails]);

  const activeDeadlinesRemaining = useMemo(
    () =>
      workspaceEmails.filter(
        (e) => e.deadline && !completedDeadlineIds.has(e.deadline.id)
      ).length,
    [workspaceEmails, completedDeadlineIds]
  );

  const runDigestCycle = useCallback(
    async (
      mode: 'auto' | 'sample' = 'auto',
      overrideConfig?: AgentConfig,
      customWindow?: ResolvedScanWindow,
      forceRefresh: boolean = true
    ) => {
      setIsScanning(true);
      setScanError(null);
      const currentState = overrideConfig
        ? { ...stateRef.current, config: overrideConfig }
        : stateRef.current;
      const token = mode === 'auto' ? getAccessToken() : null;
      const imapCreds = mode === 'auto' && !token ? getImapSession() : null;
      const activeOtp = mode === 'auto' && !token && !imapCreds ? getOtpSession() : null;

      try {
        const now = new Date();
        if (token || imapCreds || activeOtp) {
          const intervalHours =
            currentState.config.interval === '6h'
              ? 6
              : currentState.config.interval === '24h'
              ? 24
              : 12;

          const rangeWindow = customWindow
            ? {
                afterEpochSec: customWindow.afterEpochSec,
                beforeEpochSec: customWindow.beforeEpochSec,
              }
            : undefined;
          const gmailDateWindow = rangeWindow
            ? {
                ...rangeWindow,
                includeUnreadInbox: !rangeWindow.beforeEpochSec,
              }
            : { includeUnreadInbox: true };

          const rawThreads = token
            ? await fetchGmailThreads(
                token,
                intervalHours,
                currentState.config.waitingDaysThreshold,
                gmailDateWindow
              )
            : imapCreds
            ? await fetchImapThreads(
                imapCreds,
                intervalHours,
                currentState.config.waitingDaysThreshold,
                rangeWindow
              )
            : await fetchCollectorThreads(
                activeOtp!,
                intervalHours,
                currentState.config.waitingDaysThreshold,
                rangeWindow
              );

          const classifiedItems =
            rawThreads.length > 0
              ? await analyzeThreadsWithGemini(
                  rawThreads,
                  currentState.config,
                  currentState.overrides
                )
              : [];

          const compiled = compileDigestCycle({
            classifiedItems,
            rawThreads,
            previousState: currentState,
            source: token ? 'gmail' : imapCreds ? 'imap' : 'otp-imap',
            windowLabel: customWindow?.windowLabel || `Unread & Recent (${currentState.config.interval})`,
            allowReplayForCustomWindow: Boolean(forceRefresh || customWindow?.isCustomRange),
            now,
          });

          setState((prev) => ({
            ...prev,
            config: currentState.config,
            digests: [compiled.digest, ...prev.digests].slice(0, 25),
            openItems: compiled.nextOpenItems,
            urgentAlerts: [...compiled.newUrgentAlerts, ...prev.urgentAlerts].slice(0, 50),
            seenAlertFingerprints: compiled.nextSeenAlertFingerprints,
            seenThreadFingerprints: compiled.nextSeenThreadFingerprints,
            senderStats: compiled.nextSenderStats,
            lastCycleAt: now.toISOString(),
            authErrorNotified: false,
          }));
          setSelectedDigestId(compiled.digest.id);

          if (user?.uid && user.emailVerified) {
            void saveDigestSummaryToCloud(user.uid, {
              id: compiled.digest.id,
              dateKey: compiled.digest.createdAt.slice(0, 10),
              windowLabel: compiled.digest.windowLabel,
              header: compiled.digest.header,
              source: compiled.digest.source,
              summaryText: `${compiled.digest.counts.worthy} actionable, ${compiled.digest.counts.needed} informational, ${compiled.digest.counts.noise} noise filtered.`,
              worthyCount: compiled.digest.counts.worthy,
              neededCount: compiled.digest.counts.needed,
              noiseCount: compiled.digest.counts.noise,
              spamCount: compiled.digest.counts.spam,
            }).catch(() => {});
          }

          const incomingCount = rawThreads.filter((t) => !t.isSentByUser).length;
          const unreadCount = rawThreads.filter((t) => !t.isSentByUser && t.isUnread).length;
          if (incomingCount > 0) {
            pushToast(
              'Inbox synced',
              `${incomingCount} email${incomingCount === 1 ? '' : 's'} synced (${unreadCount} unread) into your latest digest.`,
              'success'
            );
          } else if (!token && !imapCreds && activeOtp && !activeOtp.isCollectorOwner) {
            pushToast(
              'No forwarded emails found yet',
              `Forward mail to ${activeOtp.forwardingAddress} or use Connect Gmail for direct inbox sync.`,
              'info'
            );
          } else {
            pushToast(
              'Inbox synced',
              'No unread or recent emails found in this date window.',
              'success'
            );
          }
        } else if (mode === 'auto' && user?.email) {
          // User is signed in from a previous page load, but the in-memory read-only Gmail token cleared on refresh
          setAuthBanner(`Gmail read-only session needs reconnection for ${user.email}.`);
          setAuthBannerHint(
            'For security, Gmail access tokens stay only in memory and clear on page reload. Click Reconnect Gmail to sync your live unread emails.'
          );
          pushToast(
            'Reconnect Gmail to sync',
            'Your in-memory Gmail read-only token cleared on refresh. Click Reconnect Gmail.',
            'info'
          );
        } else {
          const rawThreads = buildSampleEphemeralThreads(now);
          const classifiedItems = buildSampleClassifiedItems(now);
          const compiled = compileDigestCycle({
            classifiedItems,
            rawThreads,
            previousState: currentState,
            source: 'sample',
            windowLabel: customWindow?.windowLabel,
            allowReplayForCustomWindow: Boolean(forceRefresh || customWindow?.isCustomRange),
            now,
          });

          setState((prev) => ({
            ...prev,
            config: currentState.config,
            digests: [compiled.digest, ...prev.digests].slice(0, 25),
            openItems: compiled.nextOpenItems,
            urgentAlerts: [...compiled.newUrgentAlerts, ...prev.urgentAlerts].slice(0, 50),
            seenAlertFingerprints: compiled.nextSeenAlertFingerprints,
            seenThreadFingerprints: compiled.nextSeenThreadFingerprints,
            senderStats: compiled.nextSenderStats,
            lastCycleAt: now.toISOString(),
          }));
          setSelectedDigestId(compiled.digest.id);
          pushToast(
            'Demo digest refreshed',
            'Compiled from sample emails — connect Gmail or Email OTP for live inbox syncing.',
            'info'
          );
        }
      } catch (err) {
        const gmailErr = err as GmailFetchError;
        if (gmailErr.code === 'AUTH_REVOKED' || gmailErr.code === 'GMAIL_SCOPE_MISSING') {
          if (!getAccessToken() && getOtpSession()) {
            clearOtpSession();
            setOtpSessionState(null);
            setAuthBanner('Email OTP session expired. Verify your email again to continue scanning.');
            setAuthBannerHint('Click Email OTP to verify a fresh 6-digit code.');
          } else {
            clearAccessToken();
            setHasToken(false);
            setAuthBanner(
              gmailErr.code === 'GMAIL_SCOPE_MISSING'
                ? 'Gmail read-only permission was not granted during Google sign-in.'
                : 'Gmail access expired or was revoked. Reconnect Gmail when ready.'
            );
            setAuthBannerHint(
              'Click Reconnect Gmail and make sure the "View your email messages and settings" read-only checkbox is checked.'
            );
          }
        } else {
          setScanError(err instanceof Error ? err.message : 'Digest cycle failed.');
        }
      } finally {
        setIsScanning(false);
      }
    },
    [pushToast, user]
  );

  const handleGoogleSignIn = async (forceConsent: boolean = false) => {
    setIsSigningIn(true);
    setAuthBanner(null);
    setAuthBannerHint(null);
    setAuthBannerAction(null);
    try {
      const result = await googleSignIn(forceConsent);
      clearImapSession();
      clearOtpSession();
      setImapEmail(null);
      setOtpSessionState(null);
      setUser(result.user);
      setHasToken(true);
      setState((prev) => ({ ...prev, authErrorNotified: false }));
      pushToast('Gmail connected (Read-Only)', result.user.email || 'Authenticated via Google OAuth', 'success');
      await runDigestCycle('auto', undefined, undefined, true);
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setAuthBanner(formatted.message);
      setAuthBannerHint(formatted.actionHint || null);
      setAuthBannerAction(
        formatted.actionUrl && formatted.actionUrlLabel
          ? { url: formatted.actionUrl, label: formatted.actionUrlLabel }
          : null
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleImapConnected = async (creds: ImapCredentials) => {
    clearAccessToken();
    clearOtpSession();
    setHasToken(false);
    setOtpSessionState(null);
    setImapSession(creds);
    setImapEmail(creds.email);
    setAuthBanner(null);
    setAuthBannerHint(null);
    setAuthBannerAction(null);
    pushToast('Read-Only IMAP connected', creds.email, 'success');
    await runDigestCycle('auto', undefined, undefined, true);
  };

  const handleOtpConnected = (session: OtpCollectorSession) => {
    clearAccessToken();
    clearImapSession();
    setHasToken(false);
    setImapEmail(null);
    setOtpSession(session);
    setOtpSessionState(session);
    setAuthBanner(null);
    setAuthBannerHint(null);
    setAuthBannerAction(null);
    pushToast(
      'Email verified via OTP',
      session.isCollectorOwner
        ? `${session.email} — syncing inbox now…`
        : `${session.email} — checking forwarded mail…`,
      'success'
    );
    void runDigestCycle('auto', undefined, undefined, true);
  };

  // Automatically link the signed-in SignalPost email to the Telegram Bot
  useEffect(() => {
    let cancelled = false;
    const syncAccountToBot = async () => {
      try {
        if (hasToken) {
          const token = getAccessToken();
          if (token) {
            await fetch('/api/bot/link-account', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ mode: 'gmail', accessToken: token }),
            });
            if (!cancelled) setBotStatusVersion((v) => v + 1);
            return;
          }
        }
        if (imapEmail) {
          const creds = getImapSession();
          if (creds) {
            await fetch('/api/bot/link-account', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                mode: 'imap',
                email: creds.email,
                appPassword: creds.appPassword,
                imapHost: creds.host,
              }),
            });
            if (!cancelled) setBotStatusVersion((v) => v + 1);
            return;
          }
        }
        if (otpSession?.sessionToken) {
          await fetch('/api/bot/link-account', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'otp',
              sessionToken: otpSession.sessionToken,
            }),
          });
          if (!cancelled) setBotStatusVersion((v) => v + 1);
        }
      } catch {
        // Non-blocking bot link sync
      }
    };
    void syncAccountToBot();
    return () => {
      cancelled = true;
    };
  }, [hasToken, imapEmail, otpSession, user?.email]);

  const handleDisconnect = async () => {
    await logout();
    clearImapSession();
    clearOtpSession();
    setImapEmail(null);
    setOtpSessionState(null);
    setUser(null);
    setHasToken(false);
    await fetch('/api/bot/unlink-account', { method: 'POST' }).catch(() => {});
    setBotStatusVersion((v) => v + 1);
    pushToast('Account disconnected', 'Unlinked from Telegram Bot and switched to Demo Mode.', 'info');
  };

  const handleDigestImportedThreads = async (rawThreads: EphemeralEmailThread[]) => {
    setIsScanning(true);
    setScanError(null);
    const currentState = stateRef.current;
    try {
      const now = new Date();
      const classifiedItems =
        rawThreads.length > 0
          ? await analyzeThreadsWithGemini(
              rawThreads,
              currentState.config,
              currentState.overrides
            )
          : [];

      const compiled = compileDigestCycle({
        classifiedItems,
        rawThreads,
        previousState: currentState,
        source: 'imported',
        now,
      });

      setState((prev) => ({
        ...prev,
        digests: [compiled.digest, ...prev.digests].slice(0, 25),
        openItems: compiled.nextOpenItems,
        urgentAlerts: [...compiled.newUrgentAlerts, ...prev.urgentAlerts].slice(0, 50),
        seenAlertFingerprints: compiled.nextSeenAlertFingerprints,
        seenThreadFingerprints: compiled.nextSeenThreadFingerprints,
        senderStats: compiled.nextSenderStats,
        lastCycleAt: now.toISOString(),
      }));
      setSelectedDigestId(compiled.digest.id);
      setActiveTab('digest');
      pushToast('Imported emails analyzed', `${rawThreads.length} thread(s) processed.`, 'success');
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Failed to digest imported emails.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleToggleDeadline = (email: RichEmailItem) => {
    if (!email.deadline) return;
    const dl = email.deadline;
    const nextDone = !completedDeadlineIds.has(dl.id);
    setCompletedDeadlineIds((prev) => {
      const next = new Set(prev);
      if (nextDone) next.add(dl.id);
      else next.delete(dl.id);
      return next;
    });
    pushToast(
      nextDone ? 'Deadline marked complete' : 'Deadline reopened',
      dl.title,
      nextDone ? 'success' : 'info'
    );

    if (user?.uid && user.emailVerified) {
      void saveDeadlineTaskToCloud(user.uid, {
        id: dl.id,
        title: dl.title,
        sender: email.senderName,
        sourceEmailId: email.id,
        sourceSubject: email.subject,
        category: dl.kind,
        priority: email.priority,
        dueLabel: dl.dueLabel,
        dueIso: dl.dueIso,
        completed: nextDone,
        reminderMinutes: reminderOverrides[dl.id] ?? dl.reminderMinutes,
      }).catch(() => {});
    }
  };

  const handleAppendAskTurns = (turns: InboxChatTurn[]) => {
    setAskChatTurns((prev) => [...prev, ...turns].slice(-50));
    if (user?.uid && user.emailVerified) {
      for (const turn of turns) {
        void appendChatTurnToCloud(user.uid, {
          id: turn.id,
          role: turn.role,
          text: turn.text,
          sourceEmailIds: turn.sourceEmailIds,
        }).catch(() => {});
      }
    }
  };

  const handleCommand = async (rawText: string) => {
    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user' as const,
      text: rawText,
      timestamp: new Date().toISOString(),
    };

    const localResult = executeUserCommand(rawText, stateRef.current);
    if (localResult.handledLocally) {
      setState({
        ...localResult.nextState,
        chatHistory: [
          ...localResult.nextState.chatHistory,
          userMsg,
          {
            id: `a-${Date.now() + 1}`,
            role: 'agent' as const,
            text: localResult.replyText,
            actionSummary: localResult.actionSummary,
            timestamp: new Date().toISOString(),
          },
        ].slice(-60),
      });
      return;
    }

    setState((prev) => ({
      ...prev,
      chatHistory: [...prev.chatHistory, userMsg].slice(-60),
    }));

    setCommandBusy(true);
    try {
      const s = stateRef.current;
      const contextSummary = `Paused=${s.config.paused}, Interval=${s.config.interval}, Channel=${s.config.channel}`;
      const aiResp = await interpretNaturalCommand(rawText, contextSummary);
      if (aiResp.canonicalCommand) {
        const mapped = executeUserCommand(aiResp.canonicalCommand, stateRef.current);
        setState({
          ...mapped.nextState,
          chatHistory: [
            ...mapped.nextState.chatHistory,
            {
              id: `a-${Date.now() + 1}`,
              role: 'agent' as const,
              text: mapped.replyText || aiResp.reply,
              actionSummary: mapped.actionSummary,
              timestamp: new Date().toISOString(),
            },
          ].slice(-60),
        });
      } else {
        setState((prev) => ({
          ...prev,
          chatHistory: [
            ...prev.chatHistory,
            {
              id: `a-${Date.now() + 1}`,
              role: 'agent' as const,
              text: aiResp.reply,
              timestamp: new Date().toISOString(),
            },
          ].slice(-60),
        }));
      }
    } catch (err) {
      setState((prev) => ({
        ...prev,
        chatHistory: [
          ...prev.chatHistory,
          {
            id: `a-${Date.now() + 1}`,
            role: 'agent' as const,
            text: err instanceof Error ? err.message : 'Could not interpret command.',
            timestamp: new Date().toISOString(),
          },
        ].slice(-60),
      }));
    } finally {
      setCommandBusy(false);
    }
  };

  // Public Landing Page
  if (route === 'landing') {
    return (
      <>
        <LandingPage
          theme={theme}
          onToggleTheme={toggleTheme}
          onGetStarted={() => {
            setRoute('dashboard');
            setActiveTab('overview');
          }}
          onOpenPreview={() => navigateRoute('preview')}
          onOpenPrivacy={() => navigateRoute('privacy')}
          onOpenTerms={() => navigateRoute('terms')}
        />
        <OfflineIndicator />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  if (route === 'privacy' || route === 'terms') {
    return (
      <>
        <LegalPage
          kind={route}
          theme={theme}
          onToggleTheme={toggleTheme}
          onNavigateHome={() => navigateRoute('landing')}
          onSwitchKind={(nextKind) => navigateRoute(nextKind)}
        />
        <OfflineIndicator />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  // Standalone Interactive Preview Page (Zero Login Required)
  if (route === 'preview') {
    return (
      <>
        <InteractivePreviewPage
          theme={theme}
          onToggleTheme={toggleTheme}
          onBackToLanding={() => navigateRoute('landing')}
          onEnterDashboard={() => {
            navigateRoute('dashboard');
            setActiveTab('overview');
          }}
        />
        <OfflineIndicator />
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  // Authenticated / Demo Dashboard Workspace
  const navItems: Array<{
    id: DashboardTab;
    label: string;
    icon: typeof LayoutDashboard;
    counter?: number;
  }> = [
    { id: 'bot', label: 'AI Bot', icon: Bot },
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'digest', label: 'Daily Digest', icon: Sparkles },
    { id: 'inbox', label: 'Inbox', icon: Mail, counter: workspaceEmails.filter((e) => e.unread).length },
    { id: 'important', label: 'Important Emails', icon: Star },
    { id: 'deadlines', label: 'Deadlines', icon: CalendarClock, counter: activeDeadlinesRemaining },
    { id: 'ask', label: 'Ask Your Inbox', icon: MessageSquareText },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const activeNavLabel =
    navItems.find((n) => n.id === activeTab)?.label || 'Overview';

  const connectedEmailLabel = hasToken
    ? user?.email || 'Gmail Connected'
    : imapEmail
    ? imapEmail
    : otpSession
    ? otpSession.email
    : 'Demo Mode';

  const connectedVia: 'gmail' | 'imap' | 'otp-imap' | null = hasToken
    ? 'gmail'
    : imapEmail
    ? 'imap'
    : otpSession
    ? 'otp-imap'
    : null;

  const renderSidebarInner = (closeDrawer?: () => void) => (
    <>
      <div className="flex h-15 shrink-0 items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5">
        <button
          type="button"
          onClick={() => {
            setRoute('landing');
            closeDrawer?.();
          }}
          className="flex items-center gap-2.5 font-[var(--font-display)] text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap"
        >
          <img
            src="/signalpost-logo.jpg"
            alt="SignalPost app logo"
            referrerPolicy="no-referrer"
            className="h-7 w-7 rounded-lg object-cover"
          />
          <span>SignalPost</span>
        </button>
        {closeDrawer && (
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto space-y-1 p-3" aria-label="Dashboard Navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                closeDrawer?.();
              }}
              aria-current={active ? 'page' : undefined}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-indigo-50 dark:bg-indigo-600/20 text-indigo-700 dark:text-indigo-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#131D3A] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </span>
              {typeof item.counter === 'number' && item.counter > 0 && (
                <span className="font-mono text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                  {item.counter}
                </span>
              )}
            </button>
          );
        })}

        <div className="my-2 border-t border-slate-200 dark:border-slate-800/80 pt-2 space-y-1">
          <button
            type="button"
            onClick={() => {
              navigateRoute('landing');
              closeDrawer?.();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#131D3A]"
          >
            <Home className="h-4 w-4 shrink-0" />
            <span>About SignalPost</span>
          </button>
          <div className="flex items-center gap-3 px-3 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                navigateRoute('privacy');
                closeDrawer?.();
              }}
              className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
            >
              Privacy
            </a>
            <span aria-hidden="true">·</span>
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                navigateRoute('terms');
                closeDrawer?.();
              }}
              className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
            >
              Terms
            </a>
          </div>
        </div>
      </nav>

      {/* Bottom Connection Panel */}
      <div className="border-t border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
        {connectedVia ? (
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              {connectedVia === 'gmail'
                ? 'Gmail Connected (Read-Only)'
                : connectedVia === 'imap'
                ? 'IMAP Connected (Read-Only)'
                : 'Email OTP Verified'}
            </div>
            <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate">
              {connectedEmailLabel}
            </div>
            <button
              type="button"
              onClick={() => void handleDisconnect()}
              className="text-xs font-medium text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 underline underline-offset-2"
            >
              Disconnect
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-[11px] font-medium text-violet-700 dark:text-violet-300">
              Demo Mode Active
            </div>
            <button
              type="button"
              onClick={() => setOtpModalOpen(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-500/40 bg-indigo-50/70 dark:bg-indigo-950/40 px-3 py-2 text-xs font-semibold text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-950/60 transition-colors whitespace-nowrap"
            >
              <MailCheck className="h-3.5 w-3.5 shrink-0" />
              <span>Email OTP Sign-In</span>
            </button>
            <GoogleSignInButton
              onClick={() => void handleGoogleSignIn()}
              disabled={isSigningIn}
              label={isSigningIn ? 'Connecting…' : 'Sign in with Google'}
            />
            <button
              type="button"
              onClick={() => setImapModalOpen(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131D3A] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A264A] whitespace-nowrap"
            >
              <KeyRound className="h-3.5 w-3.5 shrink-0" />
              <span>Read-Only IMAP</span>
            </button>
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] dark:bg-[#070B18] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Primary Sidebar Navigation"
        className="hidden lg:flex lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0A1022]"
      >
        {renderSidebarInner()}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 flex w-68 flex-col bg-white dark:bg-[#0A1022] border-r border-slate-200 dark:border-slate-800">
            {renderSidebarInner(() => setMobileNavOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-15 items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#070B18]/90 backdrop-blur-md px-3 sm:px-6">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-[var(--font-display)] font-bold text-slate-900 dark:text-white whitespace-nowrap">
                SignalPost
              </span>
              <span className="hidden sm:inline text-slate-400" aria-hidden="true">/</span>
              <span className="hidden sm:inline text-slate-600 dark:text-slate-400 truncate">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E152B] p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <PWAInstallButton compact />

            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              disabled={isScanning}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E152B] px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#152040] disabled:opacity-60 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import .eml</span>
            </button>

            <button
              type="button"
              onClick={() => void runDigestCycle('auto', undefined, undefined, true)}
              disabled={isScanning}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`} />
              <span className="sm:hidden">{isScanning ? 'Sync…' : 'Sync'}</span>
              <span className="hidden sm:inline">
                {isScanning ? 'Syncing…' : isLiveConnected ? 'Sync Inbox' : 'Refresh Digest'}
              </span>
            </button>
          </div>
        </header>

        {/* Auth / Scan Error Alerts */}
        {(authBanner || scanError) && (
          <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 pt-4 space-y-2">
            {authBanner && (
              <div
                role="alert"
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-900 dark:text-rose-200"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="font-semibold">{authBanner}</div>
                  {authBannerHint && <div className="opacity-90 leading-relaxed">{authBannerHint}</div>}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {authBannerAction && (
                    <a
                      href={authBannerAction.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap"
                    >
                      {authBannerAction.label}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setImapModalOpen(true)}
                    className="rounded-lg border border-rose-300 dark:border-rose-500/40 bg-white dark:bg-[#0E152B] px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 whitespace-nowrap"
                  >
                    Use Read-Only IMAP
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleGoogleSignIn(true)}
                    className="rounded-lg border border-rose-300 dark:border-rose-500/40 bg-white dark:bg-[#0E152B] px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 whitespace-nowrap"
                  >
                    Reconnect Gmail
                  </button>
                  <button
                    type="button"
                    aria-label="Dismiss auth notice"
                    onClick={() => {
                      setAuthBanner(null);
                      setAuthBannerHint(null);
                      setAuthBannerAction(null);
                    }}
                    className="rounded-lg p-1 text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
            {scanError && (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200"
              >
                <span>{scanError}</span>
                <button
                  type="button"
                  onClick={() => setScanError(null)}
                  className="font-semibold hover:underline"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>
        )}

        {/* Main Workspace Viewport */}
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pt-4 pb-24 sm:px-6 sm:py-6 lg:pb-6">
          {activeTab === 'overview' && (
            <OverviewView
              emails={workspaceEmails}
              isDemoMode={isDemoMode}
              connectedLabel={connectedEmailLabel}
              otpForwardingAddress={
                otpSession && !otpSession.isCollectorOwner ? otpSession.forwardingAddress : null
              }
              isScanning={isScanning}
              completedDeadlineIds={completedDeadlineIds}
              onSelectEmail={setActiveEmailModal}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onConnectGmail={() => void handleGoogleSignIn()}
              onOpenOtpConnect={() => setOtpModalOpen(true)}
              onSyncNow={() => void runDigestCycle('auto', undefined, undefined, true)}
            />
          )}

          {activeTab === 'bot' && (
            <AiBotView
              emails={workspaceEmails}
              isDemoMode={isDemoMode}
              connectedLabel={connectedEmailLabel}
              statusRefreshKey={botStatusVersion}
              onSelectEmail={setActiveEmailModal}
              onNotify={(title, description, variant) =>
                pushToast(title, description, variant || 'info')
              }
            />
          )}

          {activeTab === 'digest' && (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px] items-start">
              <div className="min-w-0">
                <DigestView
                  digests={state.digests}
                  selectedDigestId={selectedDigestId}
                  config={state.config}
                  isScanning={isScanning}
                  hasGmailConnected={isLiveConnected}
                  onSelectDigest={setSelectedDigestId}
                  onRunCycle={(customWindow) =>
                    void runDigestCycle('auto', undefined, customWindow)
                  }
                  onUpdateSchedule={(
                    interval: DigestInterval,
                    preferredTimes: [string, string],
                    timezone: string
                  ) => {
                    setState((prev) => ({
                      ...prev,
                      config: { ...prev.config, interval, preferredTimes, timezone },
                    }));
                    pushToast('Schedule updated', `${interval} · ${timezone}`, 'success');
                  }}
                  onMarkHandled={(item) => {
                    const res = executeUserCommand(`mark handled ${item.id}`, stateRef.current);
                    setState(res.nextState);
                    pushToast('Marked handled', item.purpose, 'success');
                  }}
                  onAddVip={(senderEmail) => {
                    const res = executeUserCommand(`add vip ${senderEmail}`, stateRef.current);
                    setState(res.nextState);
                    pushToast('VIP added', senderEmail, 'success');
                  }}
                  onMuteSender={(senderEmail) => {
                    const res = executeUserCommand(`mute ${senderEmail}`, stateRef.current);
                    setState(res.nextState);
                    pushToast('Sender muted', senderEmail, 'info');
                  }}
                  onReportMisclassified={(item, targetCategory: EmailCategory) => {
                    const res = executeUserCommand(
                      `misclassified ${item.senderEmail} -> ${targetCategory.toLowerCase()}`,
                      stateRef.current
                    );
                    setState(res.nextState);
                    pushToast('Classification updated', `${item.senderEmail} → ${targetCategory}`, 'success');
                  }}
                  onSendWebhook={async (digest) => {
                    await dispatchWebhookDigest(
                      state.config.webhookUrl,
                      digest.header,
                      formatDigestMarkdown(digest)
                    );
                  }}
                />
              </div>
              <div className="hidden xl:block">
                <CommandConsole
                  messages={state.chatHistory}
                  paused={state.config.paused}
                  isBusy={commandBusy}
                  compact
                  onSendCommand={handleCommand}
                />
              </div>
            </div>
          )}

          {(activeTab === 'inbox' || activeTab === 'important') && (
            <InboxListView
              mode={activeTab === 'important' ? 'important' : 'all'}
              emails={workspaceEmails}
              isDemoMode={isDemoMode}
              isScanning={isScanning}
              otpForwardingAddress={
                otpSession && !otpSession.isCollectorOwner ? otpSession.forwardingAddress : null
              }
              onSyncNow={() => void runDigestCycle('auto', undefined, undefined, true)}
              onConnectGmail={() => void handleGoogleSignIn()}
              onSelectEmail={setActiveEmailModal}
            />
          )}

          {activeTab === 'deadlines' && (
            <DeadlinesCenterView
              emails={workspaceEmails}
              completedIds={completedDeadlineIds}
              reminderOverrides={reminderOverrides}
              onToggleComplete={handleToggleDeadline}
              onChangeReminder={(deadlineId, minutes) => {
                setReminderOverrides((prev) => ({ ...prev, [deadlineId]: minutes }));
                pushToast('Reminder updated', `Alert set to ${minutes >= 1440 ? '1 day' : `${minutes}m`} before due time.`, 'info');
              }}
              onSelectEmail={setActiveEmailModal}
            />
          )}

          {activeTab === 'ask' && (
            <AskInboxView
              emails={workspaceEmails}
              isDemoMode={isDemoMode}
              messages={askChatTurns}
              onAppendTurns={handleAppendAskTurns}
              onSelectEmail={setActiveEmailModal}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              emails={workspaceEmails}
              isDemoMode={isDemoMode}
              theme={theme}
            />
          )}

          {activeTab === 'settings' && (
            <RulesSettingsView
              config={state.config}
              overrides={state.overrides}
              theme={theme}
              onToggleTheme={toggleTheme}
              userEmail={connectedVia ? connectedEmailLabel : null}
              connectedVia={connectedVia}
              onConnectGmail={() => void handleGoogleSignIn()}
              onOpenOtpConnect={() => setOtpModalOpen(true)}
              onOpenImapConnect={() => setImapModalOpen(true)}
              onDisconnectAccount={() => void handleDisconnect()}
              onSaveConfig={(nextConfig) => {
                setState((prev) => ({ ...prev, config: nextConfig }));
                if (user?.uid && user.emailVerified) {
                  void updateUserPreferencesInCloud(user.uid, {
                    digestTime: nextConfig.preferredTimes[0] || '08:00',
                    timezone: nextConfig.timezone,
                    outputLanguage: nextConfig.outputLanguage,
                    interval: nextConfig.interval,
                  }).catch(() => {});
                }
                pushToast('Settings saved', 'Preferences updated for future cycles.', 'success');
              }}
              onRemoveOverride={(id) =>
                setState((prev) => ({
                  ...prev,
                  overrides: prev.overrides.filter((o) => o.id !== id),
                }))
              }
              onTestWebhook={async (url) => {
                const latest = state.digests[0];
                const body = latest
                  ? formatDigestMarkdown(latest)
                  : `SignalPost connected (${state.config.interval}, ${state.config.timezone}).`;
                await dispatchWebhookDigest(url, 'SignalPost Webhook Verification', body);
              }}
              onDeleteAllCloudData={
                user?.uid && user.emailVerified
                  ? async () => {
                      await deleteAllUserCloudData(user.uid);
                    }
                  : undefined
              }
              onResetWorkspace={() => {
                void handleDisconnect();
                const fresh = resetMinimalState();
                setState({ ...fresh, config: { ...fresh.config, setupCompleted: true } });
                setAskChatTurns([]);
                setCompletedDeadlineIds(new Set());
                setSelectedDigestId(null);
                setActiveTab('overview');
                pushToast('All stored data deleted', 'Local and cloud records have been cleared.', 'success');
              }}
            />
          )}
        </main>
      </div>

      {/* Modals & Toasts */}
      <EmailDetailModal
        email={activeEmailModal}
        onClose={() => setActiveEmailModal(null)}
        onCopyReply={() => pushToast('Reply draft copied', 'Paste into your email client when ready.', 'success')}
      />
      <ImportEmailsModal
        isOpen={importModalOpen}
        isBusy={isScanning}
        onClose={() => setImportModalOpen(false)}
        onDigestThreads={handleDigestImportedThreads}
      />
      <ImapConnectModal
        isOpen={imapModalOpen}
        initialEmail={imapEmail || ''}
        onClose={() => setImapModalOpen(false)}
        onConnected={handleImapConnected}
      />
      <OtpConnectModal
        isOpen={otpModalOpen}
        activeSession={otpSession}
        onClose={() => setOtpModalOpen(false)}
        onConnected={handleOtpConnected}
        onScanNow={() => void runDigestCycle('auto', undefined, undefined, true)}
      />
      {/* Native-Style Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0A1022]/95 backdrop-blur-md px-1 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        {(
          [
            { id: 'bot', label: 'AI Bot', icon: Bot },
            { id: 'inbox', label: 'Inbox', icon: Mail, counter: workspaceEmails.filter((e) => e.unread).length },
            { id: 'digest', label: 'Digest', icon: Sparkles },
            { id: 'deadlines', label: 'Tasks', icon: CalendarClock, counter: activeDeadlinesRemaining },
            { id: 'settings', label: 'Settings', icon: Settings },
          ] as Array<{ id: DashboardTab; label: string; icon: typeof Bot; counter?: number }>
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-1.5 min-w-[60px] transition-colors ${
                active
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="text-[10px] font-semibold tracking-tight">{item.label}</span>
              {typeof item.counter === 'number' && item.counter > 0 && (
                <span className="absolute top-1 right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[9px] font-bold text-white tabular-nums">
                  {item.counter > 9 ? '9+' : item.counter}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <OfflineIndicator />
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
