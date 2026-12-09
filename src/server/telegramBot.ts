import dns from 'node:dns/promises';
import { ImapFlow } from 'imapflow';
import {
  answerBotQuestionLocally,
  formatTelegramDeadlines,
  formatTelegramDigest,
  formatTelegramHelp,
  formatTelegramUnread,
  formatTelegramUrgent,
  isAuthorizedTelegramChat,
  maskChatId,
  parseBotCommand,
  sanitizeForTelegram,
  truncateTelegramMessage,
  type BotEmailSummary,
} from '../lib/botEngine.ts';
import { parseEmlContent } from '../lib/emlParser.ts';
import {
  buildGmailInboxQueries,
  parseGmailThreadDetail,
  type GmailThreadDetailPayload,
} from '../lib/gmailClient.ts';
import {
  maskCollectorEmail,
  parseCollectorEnv,
  sanitizeEnvSecret,
  shouldAcceptCollectorMessage,
} from '../lib/otpCollector.ts';
import {
  detectPromptInjection,
  isPrivateIpAddress,
  maskSensitiveData,
  stripActiveLinks,
  validateImapHost,
} from '../lib/security.ts';
import { defaultAiProvider, type AskInboxEmailContext } from './aiProvider.ts';

export type LinkedBotAccount =
  | {
      mode: 'gmail';
      email: string;
      accessToken: string;
      linkedAt: string;
    }
  | {
      mode: 'imap';
      email: string;
      appPassword: string;
      imapHost: string;
      linkedAt: string;
    }
  | {
      mode: 'otp';
      email: string;
      forwardingAddress: string;
      isCollectorOwner: boolean;
      linkedAt: string;
    };

export interface BotActivityEntry {
  id: string;
  at: string;
  channel: 'telegram' | 'scheduler' | 'console';
  command: string;
  summary: string;
}

export interface BotRuntimeStatus {
  telegramConfigured: boolean;
  telegramConnected: boolean;
  botUsername: string | null;
  botName: string | null;
  chatIdConfigured: boolean;
  chatIdHint: string;
  linkedEmail: string | null;
  linkedMode: 'gmail' | 'imap' | 'otp' | null;
  mailboxConfigured: boolean;
  mailboxHint: string;
  aiConfigured: boolean;
  pollingActive: boolean;
  schedulerActive: boolean;
  paused: boolean;
  intervalMinutes: number;
  lastScanAt: string | null;
  lastPushAt: string | null;
  lastError: string | null;
  recentActivity: BotActivityEntry[];
}

interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    text?: string;
    chat: {
      id: number;
      type: string;
      first_name?: string;
      username?: string;
    };
    from?: {
      first_name?: string;
      username?: string;
    };
  };
}

function classifyEmailHeuristically(
  subject: string,
  bodyText: string,
  senderEmail: string
): {
  category: string;
  priority: BotEmailSummary['priority'];
  deadlineLabel?: string;
} {
  const combined = `${subject}\n${bodyText.slice(0, 1200)}`;
  const lower = combined.toLowerCase();

  const injection = detectPromptInjection(subject, bodyText);
  if (injection.suspicious && injection.confidence === 'High') {
    return { category: 'Spam', priority: 'low' };
  }

  if (
    /unsubscribe|flash sale|% off|limited time offer|newsletter|promotional/i.test(lower) &&
    !/invoice|receipt|payment|security|deadline|interview/i.test(lower)
  ) {
    return { category: 'Promotional', priority: 'low' };
  }

  // Extract concise deadline phrase if present
  const deadlineMatch = combined.match(
    /\b(?:due|deadline|by|before|expires?)\s+(?:on\s+)?(today|tonight|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:,?\s+\d{4})?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)(?:\s+at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm))?/i
  );
  const deadlineLabel = deadlineMatch ? deadlineMatch[0].trim().slice(0, 48) : undefined;

  if (
    /urgent|action required|payment declined|overdue|final reminder|security alert|suspended|immediately/i.test(
      lower
    )
  ) {
    return {
      category: /payment|invoice|bank|card|billing/i.test(lower) ? 'Finance' : 'Urgent',
      priority: 'critical',
      deadlineLabel,
    };
  }

  if (/assignment|lab \d|homework|submission|professor|syllabus|course|exam/i.test(lower) || senderEmail.endsWith('.edu')) {
    return {
      category: 'Assignment',
      priority: deadlineLabel ? 'high' : 'normal',
      deadlineLabel,
    };
  }

  if (/interview|meeting|calendar|invite|zoom|google meet|teams call/i.test(lower)) {
    return {
      category: 'Meeting',
      priority: 'high',
      deadlineLabel,
    };
  }

  if (/invoice|receipt|payment|statement|wire|bank|billing|subscription/i.test(lower)) {
    return {
      category: 'Finance',
      priority: deadlineLabel ? 'high' : 'normal',
      deadlineLabel,
    };
  }

  return {
    category: 'Important',
    priority: deadlineLabel ? 'high' : 'normal',
    deadlineLabel,
  };
}

/**
 * Scans an IMAP mailbox in strict READ-ONLY mode (EXAMINE) with optional tenant forwarding filter.
 */
async function scanImapMailboxForBot(options: {
  imapHost: string;
  email: string;
  appPassword: string;
  intervalHours: number;
  otpFilter?: {
    isCollectorOwner: boolean;
    expectedForwardingAddress: string;
  };
}): Promise<BotEmailSummary[]> {
  const hostCheck = validateImapHost(options.imapHost, 993);
  if (!hostCheck.valid || !hostCheck.host) {
    throw new Error(hostCheck.reason || 'Invalid IMAP host configuration.');
  }

  const records = await dns.lookup(hostCheck.host, { all: true });
  if (!records.length || records.some((r) => isPrivateIpAddress(r.address))) {
    throw new Error('IMAP host resolved to a restricted private IP address.');
  }

  const client = new ImapFlow({
    host: hostCheck.host,
    port: 993,
    secure: true,
    auth: {
      user: options.email,
      pass: options.appPassword,
    },
    logger: false,
    connectionTimeout: 12000,
    greetingTimeout: 10000,
    socketTimeout: 18000,
  });

  await client.connect();
  const results: BotEmailSummary[] = [];

  try {
    const lock = await client.getMailboxLock('INBOX', { readOnly: true });
    try {
      const clampedHours = Math.min(Math.max(options.intervalHours, 1), 168);
      const afterMs = Date.now() - clampedHours * 3600 * 1000;
      const sinceDate = new Date(afterMs - 24 * 3600 * 1000);

      const recentUids = await client.search({ since: sinceDate }, { uid: true });
      const unseenUids = await client
        .search({ seen: false }, { uid: true })
        .catch(() => [] as number[]);

      const merged = Array.from(
        new Set<number>([
          ...(Array.isArray(recentUids) ? recentUids.slice(-50) : []),
          ...(Array.isArray(unseenUids) ? unseenUids.slice(-50) : []),
        ])
      )
        .sort((a, b) => a - b)
        .slice(-40);

      if (merged.length > 0) {
        let targetUids = merged.slice(-24);

        // If scanning via Email OTP forwarding, enforce strict tenant header isolation first
        if (options.otpFilter) {
          const matched: number[] = [];
          for await (const meta of client.fetch(
            merged,
            {
              uid: true,
              flags: true,
              internalDate: true,
              envelope: true,
              headers: [
                'delivered-to',
                'x-forwarded-to',
                'x-forwarded-for',
                'x-original-to',
                'to',
                'cc',
                'envelope-to',
                'received',
                'x-signalpost-system',
              ],
            },
            { uid: true }
          )) {
            const headerStr = meta.headers ? meta.headers.toString('utf8') : '';
            const isSystemOtp = /^x-signalpost-system\s*:\s*otp/im.test(headerStr);
            const envRecipients = [
              ...(meta.envelope?.to || []).map((a) => a.address || ''),
              ...(meta.envelope?.cc || []).map((a) => a.address || ''),
            ].filter(Boolean);

            if (
              shouldAcceptCollectorMessage({
                isCollectorOwner: options.otpFilter.isCollectorOwner,
                recipientCandidates: [headerStr, ...envRecipients],
                expectedForwardingAddress: options.otpFilter.expectedForwardingAddress,
                isSystemOtp,
              })
            ) {
              matched.push(meta.uid);
            }
          }
          targetUids = matched.slice(-24);
        }

        if (targetUids.length > 0) {
          for await (const msg of client.fetch(
            targetUids,
            { uid: true, flags: true, internalDate: true, source: true },
            { uid: true }
          )) {
            const rawMime = msg.source ? msg.source.toString('utf8') : '';
            if (!rawMime) continue;
            if (/^x-signalpost-system\s*:\s*otp/im.test(rawMime.slice(0, 3000))) {
              continue;
            }

            const msgDate = msg.internalDate ? new Date(msg.internalDate) : new Date();
            const isUnread = !(msg.flags && msg.flags.has('\\Seen'));
            if (msgDate.getTime() < afterMs && !isUnread) {
              continue;
            }

            const parsed = parseEmlContent(rawMime, `bot-${msg.uid}`);
            const safeSubject = maskSensitiveData(stripActiveLinks(parsed.subject)).masked;
            const safeSnippet = maskSensitiveData(
              stripActiveLinks(parsed.snippet || parsed.bodyText.slice(0, 220))
            ).masked;
            const { category, priority, deadlineLabel } = classifyEmailHeuristically(
              safeSubject,
              parsed.bodyText,
              parsed.senderEmail
            );

            results.push({
              id: `bot-${msg.uid}`,
              senderName: parsed.senderName || parsed.senderEmail,
              senderEmail: parsed.senderEmail,
              subject: safeSubject || '(No Subject)',
              receivedAt: msgDate.toISOString(),
              timeLabel: msgDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              unread: isUnread,
              category,
              priority,
              snippet: safeSnippet,
              aiSummary: safeSnippet,
              deadlineLabel,
            });
          }
        }
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => {});
  }

  return results.sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt));
}

/**
 * Scans the signed-in user's Gmail inbox directly via Read-Only Gmail API.
 */
async function scanGmailInboxForBot(
  email: string,
  accessToken: string,
  intervalHours: number = 48
): Promise<BotEmailSummary[]> {
  const afterEpochSec = Math.floor((Date.now() - Math.min(Math.max(intervalHours, 1), 168) * 3600 * 1000) / 1000);
  const queries = buildGmailInboxQueries(afterEpochSec);
  const threadIds: string[] = [];
  const seen = new Set<string>();

  for (const q of queries) {
    const url = `https://gmail.googleapis.com/gmail/v1/users/me/threads?maxResults=16&q=${encodeURIComponent(q)}`;
    const listResp = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      redirect: 'error',
    });
    if (listResp.status === 401) {
      throw new Error(
        `Your Google sign-in session for ${email} expired. Open SignalPost and tap Sync (or sign in again) to refresh your Telegram bot link.`
      );
    }
    if (!listResp.ok) {
      throw new Error(`Gmail API returned HTTP ${listResp.status} while scanning ${email}.`);
    }
    const listData = (await listResp.json()) as { threads?: Array<{ id: string }> };
    for (const t of listData.threads || []) {
      if (t.id && !seen.has(t.id)) {
        seen.add(t.id);
        threadIds.push(t.id);
      }
      if (threadIds.length >= 20) break;
    }
    if (threadIds.length >= 20) break;
  }

  const results: BotEmailSummary[] = [];
  for (const id of threadIds.slice(0, 20)) {
    const detailUrl = `https://gmail.googleapis.com/gmail/v1/users/me/threads/${encodeURIComponent(id)}?format=full`;
    const detailResp = await fetch(detailUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
      redirect: 'error',
    });
    if (!detailResp.ok) continue;
    const rawDetail = (await detailResp.json()) as GmailThreadDetailPayload;
    const parsed = parseGmailThreadDetail(rawDetail);
    if (!parsed) continue;

    const safeSubject = maskSensitiveData(stripActiveLinks(parsed.subject)).masked;
    const safeSnippet = maskSensitiveData(
      stripActiveLinks(parsed.snippet || parsed.bodyText.slice(0, 220))
    ).masked;
    const { category, priority, deadlineLabel } = classifyEmailHeuristically(
      safeSubject,
      parsed.bodyText,
      parsed.senderEmail
    );
    const dt = new Date(parsed.receivedAt);

    results.push({
      id: `gmail-${parsed.threadId}`,
      senderName: parsed.senderName || parsed.senderEmail,
      senderEmail: parsed.senderEmail,
      subject: safeSubject || '(No Subject)',
      receivedAt: parsed.receivedAt,
      timeLabel: Number.isNaN(dt.getTime())
        ? 'Recent'
        : dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      unread: Boolean(parsed.isUnread),
      category,
      priority,
      snippet: safeSnippet,
      aiSummary: safeSnippet,
      deadlineLabel,
    });
  }

  return results.sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt));
}

/**
 * Scans the configured server collector mailbox in strict READ-ONLY IMAP mode (EXAMINE).
 */
export async function scanConfiguredInboxForBot(
  intervalHours: number = 48
): Promise<BotEmailSummary[]> {
  const cfg = parseCollectorEnv(process.env);
  if (!cfg.configured) {
    throw new Error(
      'No email is linked yet. Sign into SignalPost with Google, Read-Only IMAP, or Email OTP to connect your inbox to this bot.'
    );
  }
  return scanImapMailboxForBot({
    imapHost: cfg.imapHost,
    email: cfg.email,
    appPassword: cfg.appPassword,
    intervalHours,
  });
}

function toAskContext(emails: BotEmailSummary[]): AskInboxEmailContext[] {
  return emails.slice(0, 24).map((e) => ({
    id: e.id,
    senderName: e.senderName,
    senderEmail: e.senderEmail,
    subject: e.subject,
    dateLabel: e.timeLabel || e.receivedAt.slice(0, 10),
    category: e.category,
    priority: e.priority,
    aiSummary: e.aiSummary,
    bodyExcerpt: e.snippet,
    deadlineLabel: e.deadlineLabel,
  }));
}

export class SignalPostTelegramBot {
  private started = false;
  private pollingActive = false;
  private botUsername: string | null = null;
  private botName: string | null = null;
  private paused = false;
  private lastScanAt: string | null = null;
  private lastPushAt: string | null = null;
  private lastError: string | null = null;
  private offset = 0;
  private abortController: AbortController | null = null;
  private schedulerTimer: NodeJS.Timeout | null = null;
  private pushedMessageIds = new Set<string>();
  private recentActivity: BotActivityEntry[] = [];
  private linkedAccount: LinkedBotAccount | null = null;

  linkAccount(account: LinkedBotAccount): BotRuntimeStatus {
    const emailChanged = this.linkedAccount?.email !== account.email;
    this.linkedAccount = account;
    if (emailChanged) {
      this.pushedMessageIds.clear();
    }
    this.lastError = null;
    this.recordActivity(
      'console',
      'link',
      `Linked signed-in mailbox ${account.email} (${account.mode}) to Telegram Bot.`
    );
    return this.getStatus();
  }

  unlinkAccount(): BotRuntimeStatus {
    this.linkedAccount = null;
    this.pushedMessageIds.clear();
    this.recordActivity('console', 'unlink', 'Unlinked signed-in mailbox from Telegram Bot.');
    return this.getStatus();
  }

  private async scanActiveInbox(intervalHours: number = 48): Promise<BotEmailSummary[]> {
    const linked = this.linkedAccount;
    if (linked) {
      if (linked.mode === 'gmail') {
        return scanGmailInboxForBot(linked.email, linked.accessToken, intervalHours);
      }
      if (linked.mode === 'imap') {
        return scanImapMailboxForBot({
          imapHost: linked.imapHost,
          email: linked.email,
          appPassword: linked.appPassword,
          intervalHours,
        });
      }
      if (linked.mode === 'otp') {
        const cfg = parseCollectorEnv(process.env);
        if (!cfg.configured) {
          throw new Error('Collector mailbox is not configured on the server.');
        }
        return scanImapMailboxForBot({
          imapHost: cfg.imapHost,
          email: cfg.email,
          appPassword: cfg.appPassword,
          intervalHours,
          otpFilter: {
            isCollectorOwner: linked.isCollectorOwner,
            expectedForwardingAddress: linked.forwardingAddress,
          },
        });
      }
    }

    return scanConfiguredInboxForBot(intervalHours);
  }

  private getToken(): string {
    return sanitizeEnvSecret(process.env.TELEGRAM_BOT_TOKEN);
  }

  private getAllowedChatId(): string {
    return sanitizeEnvSecret(process.env.TELEGRAM_CHAT_ID);
  }

  private getIntervalMinutes(): number {
    const raw = Number(sanitizeEnvSecret(process.env.BOT_INTERVAL_MINUTES) || 360);
    if (!Number.isFinite(raw)) return 360;
    return Math.min(Math.max(Math.round(raw), 15), 1440);
  }

  private recordActivity(
    channel: BotActivityEntry['channel'],
    command: string,
    summary: string
  ): void {
    this.recentActivity.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      at: new Date().toISOString(),
      channel,
      command: command.slice(0, 40),
      summary: summary.slice(0, 140),
    });
    if (this.recentActivity.length > 15) {
      this.recentActivity.length = 15;
    }
  }

  /**
   * Calls the fixed official Telegram Bot API HTTPS origin only.
   */
  private async callTelegram<T>(
    method: string,
    payload?: Record<string, unknown>,
    signal?: AbortSignal
  ): Promise<T> {
    const token = this.getToken();
    if (!token) {
      throw new Error('TELEGRAM_BOT_TOKEN is not configured.');
    }

    const endpoint = `https://api.telegram.org/bot${encodeURIComponent(token)}/${method}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload ? JSON.stringify(payload) : '{}',
      redirect: 'error',
      signal,
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      result?: T;
      description?: string;
    };

    if (!response.ok || !data.ok) {
      throw new Error(data.description || `Telegram API returned HTTP ${response.status}.`);
    }

    return data.result as T;
  }

  private async sendMessage(chatId: string | number, text: string): Promise<void> {
    const safeText = truncateTelegramMessage(text);
    await this.callTelegram('sendMessage', {
      chat_id: chatId,
      text: safeText,
      disable_web_page_preview: true,
    });
  }

  async start(): Promise<void> {
    if (this.started) return;

    const token = this.getToken();
    if (!token) {
      console.log(
        '[SignalPost Bot] TELEGRAM_BOT_TOKEN not set yet — in-app Bot Console is active; add TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID to enable 24/7 Telegram bot mode.'
      );
      return;
    }

    this.started = true;
    this.lastError = null;

    try {
      const me = await this.callTelegram<{ username?: string; first_name?: string }>('getMe');
      this.botUsername = me?.username || null;
      this.botName = me?.first_name || 'SignalPost Bot';

      // Register native Telegram slash command menu
      await this.callTelegram('setMyCommands', {
        commands: [
          { command: 'digest', description: 'Get priority inbox briefing' },
          { command: 'urgent', description: 'Show critical & high-priority emails' },
          { command: 'deadlines', description: 'List upcoming due dates & bills' },
          { command: 'unread', description: 'Show unread emails' },
          { command: 'ask', description: 'Ask AI anything about your inbox' },
          { command: 'status', description: 'Check bot & scheduler status' },
          { command: 'pause', description: 'Pause automatic digest schedule' },
          { command: 'resume', description: 'Resume automatic digest schedule' },
          { command: 'help', description: 'Show command guide' },
        ],
      }).catch(() => {});

      console.log(
        `[SignalPost Bot] Connected to Telegram as @${this.botUsername || 'bot'} (Autonomous interval: ${this.getIntervalMinutes()}m)`
      );
      this.recordActivity(
        'telegram',
        'startup',
        `Connected as @${this.botUsername || 'bot'} (${this.getIntervalMinutes()}m schedule)`
      );

      this.startPollingLoop();
      this.startScheduler();
    } catch (err) {
      this.started = false;
      this.lastError =
        err instanceof Error ? err.message : 'Failed to connect to Telegram Bot API.';
      console.error('[SignalPost Bot] Startup failed:', this.lastError);
    }
  }

  stop(): void {
    this.started = false;
    this.pollingActive = false;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private startScheduler(): void {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
    }
    const intervalMs = this.getIntervalMinutes() * 60 * 1000;
    this.schedulerTimer = setInterval(() => {
      void this.runScheduledCycle();
    }, intervalMs);
    if (typeof this.schedulerTimer.unref === 'function') {
      this.schedulerTimer.unref();
    }
  }

  private async runScheduledCycle(): Promise<void> {
    if (this.paused) return;
    const allowedChatId = this.getAllowedChatId();
    if (!allowedChatId || !this.getToken()) return;
    const cfg = parseCollectorEnv(process.env);
    if (!this.linkedAccount && !cfg.configured) return;

    try {
      const lookbackHours = Math.max(6, Math.ceil(this.getIntervalMinutes() / 60) + 4);
      const emails = await this.scanActiveInbox(lookbackHours);
      this.lastScanAt = new Date().toISOString();

      const freshActionable = emails.filter(
        (e) =>
          !this.pushedMessageIds.has(e.id) &&
          e.category !== 'Spam' &&
          e.category !== 'Promotional' &&
          (e.unread || e.priority === 'critical' || e.priority === 'high')
      );

      if (freshActionable.length === 0) {
        this.recordActivity('scheduler', 'auto-scan', 'Scanned inbox: no new urgent or unread mail.');
        return;
      }

      const text = formatTelegramDigest(
        freshActionable,
        `SignalPost Autonomous Update (${freshActionable.length} new)`
      );
      await this.sendMessage(allowedChatId, text);
      this.lastPushAt = new Date().toISOString();

      for (const item of freshActionable) {
        this.pushedMessageIds.add(item.id);
      }
      if (this.pushedMessageIds.size > 500) {
        const recent = Array.from(this.pushedMessageIds).slice(-250);
        this.pushedMessageIds = new Set(recent);
      }

      this.recordActivity(
        'scheduler',
        'auto-push',
        `Pushed ${freshActionable.length} new emails to authorized Telegram chat.`
      );
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Scheduled bot scan failed.';
      this.recordActivity('scheduler', 'error', 'Scheduled scan failed — check mailbox credentials.');
    }
  }

  private startPollingLoop(): void {
    if (this.pollingActive) return;
    this.pollingActive = true;

    const loop = async () => {
      while (this.started && this.pollingActive) {
        this.abortController = new AbortController();
        try {
          const updates = await this.callTelegram<TelegramUpdate[]>(
            'getUpdates',
            {
              offset: this.offset,
              timeout: 20,
              allowed_updates: ['message'],
            },
            this.abortController.signal
          );

          if (Array.isArray(updates) && updates.length > 0) {
            for (const update of updates) {
              this.offset = Math.max(this.offset, update.update_id + 1);
              const msg = update.message;
              if (msg && typeof msg.text === 'string' && msg.chat?.id !== undefined) {
                await this.handleIncomingTelegramMessage(msg.chat.id, msg.text);
              }
            }
          }
          this.lastError = null;
        } catch (err) {
          if (!this.started) break;
          const msg = err instanceof Error ? err.message : String(err);
          if (!/abort/i.test(msg)) {
            this.lastError = msg.slice(0, 180);
            await new Promise((resolve) => setTimeout(resolve, 4000));
          }
        }
      }
      this.pollingActive = false;
    };

    void loop();
  }

  private async handleIncomingTelegramMessage(chatId: number, text: string): Promise<void> {
    const allowedChatId = this.getAllowedChatId();

    // Strict owner-only authorization gate
    if (!isAuthorizedTelegramChat(chatId, allowedChatId)) {
      const setupHint = allowedChatId
        ? 'This SignalPost AI Bot is restricted to its owner.'
        : `SignalPost Bot is connected, but TELEGRAM_CHAT_ID is not configured yet.\n\nYour numeric Telegram Chat ID is:\n${chatId}\n\nAdd TELEGRAM_CHAT_ID=${chatId} to your server environment secrets and restart SignalPost to unlock live inbox commands.`;
      await this.sendMessage(chatId, setupHint).catch(() => {});
      this.recordActivity(
        'telegram',
        'blocked',
        'Ignored message from unauthorized Telegram chat.'
      );
      return;
    }

    const parsed = parseBotCommand(text);
    try {
      const reply = await this.executeAuthorizedCommand(parsed.intent, parsed.query);
      await this.sendMessage(chatId, reply);
      this.recordActivity('telegram', `/${parsed.intent}`, 'Replied to authorized Telegram chat.');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Unable to complete bot command.';
      await this.sendMessage(chatId, `SignalPost Error: ${errMsg}`).catch(() => {});
      this.recordActivity('telegram', `/${parsed.intent}`, 'Command returned an error.');
    }
  }

  private async executeAuthorizedCommand(
    intent: ReturnType<typeof parseBotCommand>['intent'],
    query: string
  ): Promise<string> {
    if (intent === 'start' || intent === 'help') {
      return formatTelegramHelp(this.botUsername || undefined);
    }

    if (intent === 'pause') {
      this.paused = true;
      return 'Autonomous scheduled digests are now PAUSED. You can still run /digest, /urgent, or /ask manually anytime. Send /resume to re-enable auto-pushes.';
    }

    if (intent === 'resume') {
      this.paused = false;
      return `Autonomous scheduled digests are now ACTIVE (every ${this.getIntervalMinutes()} minutes).`;
    }

    if (intent === 'status') {
      const st = this.getStatus();
      const mailboxLabel = st.linkedEmail
        ? `${st.linkedEmail} (${st.linkedMode === 'gmail' ? 'Gmail OAuth' : st.linkedMode === 'imap' ? 'Read-Only IMAP' : 'Email OTP'})`
        : st.mailboxConfigured
        ? `${st.mailboxHint} (Server Fallback)`
        : 'Not signed in — open SignalPost to link your email';
      return [
        'SignalPost AI Bot Status',
        `Bot: @${this.botUsername || 'connected'}`,
        `Linked Email: ${mailboxLabel}`,
        `AI Engine: ${defaultAiProvider.isConfigured() ? defaultAiProvider.providerName : 'Local deterministic fallback'}`,
        `Autonomous Schedule: ${this.paused ? 'PAUSED' : `Active every ${this.getIntervalMinutes()}m`}`,
        `Last Scan: ${this.lastScanAt ? new Date(this.lastScanAt).toUTCString() : 'Not scanned yet'}`,
      ].join('\n');
    }

    // Mailbox-backed commands
    const emails = await this.scanActiveInbox(intent === 'ask' ? 72 : 48);
    this.lastScanAt = new Date().toISOString();

    if (intent === 'digest') {
      return formatTelegramDigest(emails);
    }
    if (intent === 'urgent') {
      return formatTelegramUrgent(emails);
    }
    if (intent === 'deadlines') {
      return formatTelegramDeadlines(emails);
    }
    if (intent === 'unread') {
      return formatTelegramUnread(emails);
    }

    // Free-form AI question
    if (defaultAiProvider.isConfigured() && emails.length > 0) {
      try {
        const aiResp = await defaultAiProvider.answerInboxQuestion(
          query,
          toAskContext(emails),
          []
        );
        return truncateTelegramMessage(sanitizeForTelegram(aiResp.answer));
      } catch {
        // Fall back seamlessly to local deterministic Q&A
      }
    }

    return answerBotQuestionLocally(query, emails).answer;
  }

  /**
   * Manually triggers an immediate digest push strictly to the server-configured TELEGRAM_CHAT_ID.
   * Never returns raw mailbox items to HTTP callers.
   */
  async pushDigestNow(): Promise<{ ok: boolean; sentCount: number; message: string }> {
    const token = this.getToken();
    const allowedChatId = this.getAllowedChatId();
    if (!token) {
      return {
        ok: false,
        sentCount: 0,
        message: 'TELEGRAM_BOT_TOKEN is not set. Add it in Settings → Secrets to activate Telegram delivery.',
      };
    }
    if (!allowedChatId) {
      return {
        ok: false,
        sentCount: 0,
        message: 'TELEGRAM_CHAT_ID is not set. Send /start to your Telegram bot first to get your numeric Chat ID.',
      };
    }

    const emails = await this.scanActiveInbox(48);
    this.lastScanAt = new Date().toISOString();
    const text = formatTelegramDigest(
      emails,
      this.linkedAccount
        ? `SignalPost Digest (${this.linkedAccount.email})`
        : 'SignalPost On-Demand Digest'
    );
    await this.sendMessage(allowedChatId, text);
    this.lastPushAt = new Date().toISOString();
    this.recordActivity(
      'telegram',
      'manual-push',
      `Pushed digest (${emails.length} scanned emails) to authorized Telegram chat.`
    );

    return {
      ok: true,
      sentCount: emails.length,
      message: `Digest sent to your Telegram chat (${maskChatId(allowedChatId)}) for ${this.linkedAccount ? this.linkedAccount.email : 'configured mailbox'} (${emails.length} email${emails.length === 1 ? '' : 's'}).`,
    };
  }

  togglePause(): BotRuntimeStatus {
    this.paused = !this.paused;
    this.recordActivity(
      'console',
      this.paused ? '/pause' : '/resume',
      this.paused ? 'Paused autonomous scheduler.' : 'Resumed autonomous scheduler.'
    );
    return this.getStatus();
  }

  recordConsoleSimulation(intent: string): void {
    this.recordActivity('console', `/${intent}`, 'Executed command in interactive AI Bot console.');
  }

  getStatus(): BotRuntimeStatus {
    const cfg = parseCollectorEnv(process.env);
    const token = this.getToken();
    const chatId = this.getAllowedChatId();

    return {
      telegramConfigured: Boolean(token),
      telegramConnected: Boolean(this.started && this.botUsername),
      botUsername: this.botUsername,
      botName: this.botName,
      chatIdConfigured: Boolean(chatId),
      chatIdHint: maskChatId(chatId),
      linkedEmail: this.linkedAccount?.email ?? null,
      linkedMode: this.linkedAccount?.mode ?? null,
      mailboxConfigured: Boolean(this.linkedAccount || cfg.configured),
      mailboxHint: this.linkedAccount
        ? this.linkedAccount.email
        : cfg.configured
        ? maskCollectorEmail(cfg.email)
        : 'Sign in to link your email',
      aiConfigured: defaultAiProvider.isConfigured(),
      pollingActive: this.pollingActive,
      schedulerActive: Boolean(this.schedulerTimer && !this.paused && token && chatId),
      paused: this.paused,
      intervalMinutes: this.getIntervalMinutes(),
      lastScanAt: this.lastScanAt,
      lastPushAt: this.lastPushAt,
      lastError: this.lastError,
      recentActivity: [...this.recentActivity],
    };
  }
}

export const signalPostBot = new SignalPostTelegramBot();
