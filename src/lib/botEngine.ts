import { maskSensitiveData, stripActiveLinks } from './security.ts';

export type BotCommandIntent =
  | 'start'
  | 'help'
  | 'digest'
  | 'urgent'
  | 'deadlines'
  | 'unread'
  | 'status'
  | 'pause'
  | 'resume'
  | 'ask';

export interface BotEmailSummary {
  id: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  receivedAt: string;
  timeLabel: string;
  unread: boolean;
  category: string;
  priority: 'critical' | 'high' | 'normal' | 'low';
  snippet: string;
  aiSummary: string;
  deadlineLabel?: string;
}

export interface ParsedBotCommand {
  intent: BotCommandIntent;
  query: string;
}

const MAX_TELEGRAM_TEXT_LENGTH = 3900;

/**
 * Parses slash commands (including Telegram group mentions like /digest@MyBot)
 * and free-form natural language questions into structured bot intents.
 */
export function parseBotCommand(rawText: string): ParsedBotCommand {
  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    return { intent: 'help', query: '' };
  }

  if (trimmed.startsWith('/')) {
    const spaceIdx = trimmed.search(/\s/);
    const head = (spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx)).toLowerCase();
    const args = spaceIdx === -1 ? '' : trimmed.slice(spaceIdx + 1).trim();
    const baseCmd = head.split('@')[0];

    switch (baseCmd) {
      case '/start':
        return { intent: 'start', query: args };
      case '/help':
      case '/commands':
        return { intent: 'help', query: args };
      case '/digest':
      case '/summary':
      case '/brief':
      case '/today':
        return { intent: 'digest', query: args };
      case '/urgent':
      case '/priority':
      case '/alerts':
        return { intent: 'urgent', query: args };
      case '/deadlines':
      case '/due':
      case '/tasks':
        return { intent: 'deadlines', query: args };
      case '/unread':
      case '/inbox':
      case '/new':
        return { intent: 'unread', query: args };
      case '/status':
      case '/health':
        return { intent: 'status', query: args };
      case '/pause':
      case '/mute':
        return { intent: 'pause', query: args };
      case '/resume':
      case '/unmute':
        return { intent: 'resume', query: args };
      case '/ask':
        return args
          ? { intent: 'ask', query: args }
          : { intent: 'help', query: '' };
      default:
        return { intent: 'help', query: args };
    }
  }

  return { intent: 'ask', query: trimmed };
}

/**
 * Strict exact-match authorization gate for Telegram Chat IDs.
 * Fails closed whenever TELEGRAM_CHAT_ID is unset or blank.
 */
export function isAuthorizedTelegramChat(
  incomingChatId: string | number | undefined | null,
  allowedChatId: string | undefined | null
): boolean {
  const allowed = String(allowedChatId ?? '').trim();
  const incoming = String(incomingChatId ?? '').trim();
  if (!allowed || !incoming) return false;
  if (!/^-?\d+$/.test(allowed) || !/^-?\d+$/.test(incoming)) return false;
  return incoming === allowed;
}

/**
 * Masks a numeric Telegram Chat ID for safe display in status payloads (e.g., "***4821").
 */
export function maskChatId(chatId: string | undefined | null): string {
  const trimmed = String(chatId ?? '').trim();
  if (!trimmed) return 'Not set';
  if (trimmed.length <= 4) return '••••';
  return `•••${trimmed.slice(-4)}`;
}

/**
 * Sanitizes outbound bot messages by redacting OTPs, passwords, full card numbers,
 * and replacing active links with safe hostname markers.
 */
export function sanitizeForTelegram(text: string): string {
  if (!text) return '';
  const noLinks = stripActiveLinks(text);
  const masked = maskSensitiveData(noLinks).masked;
  return masked.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Truncates text safely within Telegram's 4096-character message ceiling.
 */
export function truncateTelegramMessage(
  text: string,
  maxLength: number = MAX_TELEGRAM_TEXT_LENGTH
): string {
  if (text.length <= maxLength) return text;
  const suffix = '\n\n... (truncated to fit Telegram message limit)';
  return `${text.slice(0, Math.max(0, maxLength - suffix.length)).trimEnd()}${suffix}`;
}

export function formatTelegramHelp(botUsername?: string): string {
  const handle = botUsername ? `@${botUsername.replace(/^@/, '')}` : 'SignalPost AI Bot';
  return [
    `${handle} — Autonomous Inbox Assistant (Read-Only)`,
    '',
    'Commands:',
    '/digest — Full priority briefing of your latest emails',
    '/urgent — Critical and high-priority items needing action',
    '/deadlines — Upcoming due dates, bills, and meetings',
    '/unread — Unread emails waiting in your inbox',
    '/ask <question> — Ask anything about your emails',
    '/status — Check bot health and autonomous schedule',
    '/pause — Pause automatic scheduled digests',
    '/resume — Resume automatic scheduled digests',
    '/help — Show this command reference',
    '',
    'Or just send any plain-English question (for example: "Any deadlines due this week?").',
    'Security: Read-only access. OTPs, passwords, card numbers, and raw links are automatically masked.',
  ].join('\n');
}

function priorityBadge(priority: BotEmailSummary['priority']): string {
  if (priority === 'critical') return '[CRITICAL]';
  if (priority === 'high') return '[HIGH]';
  if (priority === 'low') return '[LOW]';
  return '[INFO]';
}

export function formatTelegramDigest(
  emails: BotEmailSummary[],
  header: string = 'SignalPost AI Digest'
): string {
  if (emails.length === 0) {
    return `${header}\n\nNo recent or unread emails found in the active window. Your inbox is clear.`;
  }

  const actionable = emails.filter(
    (e) => e.category !== 'Spam' && e.category !== 'Promotional'
  );
  const criticalCount = actionable.filter((e) => e.priority === 'critical').length;
  const unreadCount = emails.filter((e) => e.unread).length;
  const filteredNoise = emails.length - actionable.length;

  const lines: string[] = [
    header,
    `Scanned: ${emails.length} | Unread: ${unreadCount} | Critical: ${criticalCount} | Noise filtered: ${filteredNoise}`,
    '',
  ];

  const topItems = (actionable.length > 0 ? actionable : emails).slice(0, 8);
  topItems.forEach((item, index) => {
    const cleanSender = sanitizeForTelegram(item.senderName || item.senderEmail);
    const cleanSubject = sanitizeForTelegram(item.subject).slice(0, 120);
    const cleanSummary = sanitizeForTelegram(item.aiSummary || item.snippet).slice(0, 190);
    const duePart = item.deadlineLabel
      ? ` | Due: ${sanitizeForTelegram(item.deadlineLabel)}`
      : '';
    const unreadMark = item.unread ? ' (Unread)' : '';

    lines.push(
      `${index + 1}. ${priorityBadge(item.priority)} ${cleanSender}${unreadMark}`,
      `   Subject: ${cleanSubject}${duePart}`,
      `   Summary: ${cleanSummary}`,
      ''
    );
  });

  if (actionable.length > topItems.length) {
    lines.push(`+ ${actionable.length - topItems.length} more notable emails.`);
  }

  return truncateTelegramMessage(lines.join('\n').trim());
}

export function formatTelegramUrgent(emails: BotEmailSummary[]): string {
  const urgent = emails.filter(
    (e) =>
      (e.priority === 'critical' || e.priority === 'high' || e.category === 'Urgent') &&
      e.category !== 'Spam'
  );

  if (urgent.length === 0) {
    return 'Urgent Check — All Clear\n\nNo critical or high-priority emails require immediate action right now.';
  }

  const lines: string[] = [
    `Urgent & High-Priority Emails (${urgent.length})`,
    '',
  ];

  urgent.slice(0, 8).forEach((item, index) => {
    const sender = sanitizeForTelegram(item.senderName || item.senderEmail);
    const subject = sanitizeForTelegram(item.subject).slice(0, 120);
    const summary = sanitizeForTelegram(item.aiSummary || item.snippet).slice(0, 180);
    const due = item.deadlineLabel ? ` | Due: ${sanitizeForTelegram(item.deadlineLabel)}` : '';
    lines.push(
      `${index + 1}. ${priorityBadge(item.priority)} ${sender} — ${subject}${due}`,
      `   ${summary}`,
      ''
    );
  });

  return truncateTelegramMessage(lines.join('\n').trim());
}

export function formatTelegramDeadlines(emails: BotEmailSummary[]): string {
  const withDeadlines = emails.filter(
    (e) => Boolean(e.deadlineLabel && e.deadlineLabel.trim()) && e.category !== 'Spam'
  );

  if (withDeadlines.length === 0) {
    return 'Deadlines & Due Dates\n\nNo upcoming deadlines were detected in your recent emails.';
  }

  const lines: string[] = [
    `Upcoming Deadlines (${withDeadlines.length})`,
    '',
  ];

  withDeadlines.slice(0, 10).forEach((item, index) => {
    const sender = sanitizeForTelegram(item.senderName || item.senderEmail);
    const subject = sanitizeForTelegram(item.subject).slice(0, 110);
    const due = sanitizeForTelegram(item.deadlineLabel || '');
    lines.push(
      `${index + 1}. [${due}] ${subject}`,
      `   From: ${sender}`,
      ''
    );
  });

  return truncateTelegramMessage(lines.join('\n').trim());
}

export function formatTelegramUnread(emails: BotEmailSummary[]): string {
  const unread = emails.filter((e) => e.unread && e.category !== 'Spam');

  if (unread.length === 0) {
    return 'Unread Inbox\n\nZero unread emails in the scanned window.';
  }

  const lines: string[] = [
    `Unread Emails (${unread.length})`,
    '',
  ];

  unread.slice(0, 10).forEach((item, index) => {
    const sender = sanitizeForTelegram(item.senderName || item.senderEmail);
    const subject = sanitizeForTelegram(item.subject).slice(0, 120);
    const summary = sanitizeForTelegram(item.aiSummary || item.snippet).slice(0, 160);
    lines.push(
      `${index + 1}. ${sender} (${item.timeLabel || 'Recent'})`,
      `   ${subject}`,
      `   ${summary}`,
      ''
    );
  });

  return truncateTelegramMessage(lines.join('\n').trim());
}

/**
 * Deterministic fallback Q&A engine over BotEmailSummary items when Gemini is unavailable.
 */
export function answerBotQuestionLocally(
  question: string,
  emails: BotEmailSummary[]
): { answer: string; sourceEmailIds: string[] } {
  const q = (question || '').trim().toLowerCase();
  if (!q || emails.length === 0) {
    return {
      answer:
        emails.length === 0
          ? 'No emails are currently loaded in the bot context. Connect or sync your mailbox first.'
          : 'Ask me about deadlines, urgent alerts, unread mail, or a specific sender or topic.',
      sourceEmailIds: [],
    };
  }

  if (/(deadline|due|submit|assignment|exam|tomorrow|tonight|payment|bill|invoice)/i.test(q)) {
    const matches = emails.filter(
      (e) =>
        Boolean(e.deadlineLabel) ||
        e.category === 'Assignment' ||
        e.category === 'Finance' ||
        /due|deadline|invoice|payment|submit/i.test(`${e.subject} ${e.aiSummary}`)
    );
    if (matches.length > 0) {
      const top = matches.slice(0, 5);
      const body = top
        .map(
          (m) =>
            `- ${sanitizeForTelegram(m.senderName)}: ${sanitizeForTelegram(m.subject)}${
              m.deadlineLabel ? ` (Due: ${sanitizeForTelegram(m.deadlineLabel)})` : ''
            }`
        )
        .join('\n');
      return {
        answer: truncateTelegramMessage(`Found ${matches.length} deadline or action-related emails:\n\n${body}`),
        sourceEmailIds: top.map((m) => m.id),
      };
    }
  }

  if (/(urgent|critical|important|priority|alert)/i.test(q)) {
    const matches = emails.filter(
      (e) => (e.priority === 'critical' || e.priority === 'high') && e.category !== 'Spam'
    );
    if (matches.length > 0) {
      const top = matches.slice(0, 5);
      return {
        answer: formatTelegramUrgent(top),
        sourceEmailIds: top.map((m) => m.id),
      };
    }
  }

  if (/(unread|new|missed)/i.test(q)) {
    const matches = emails.filter((e) => e.unread && e.category !== 'Spam');
    return {
      answer: formatTelegramUnread(matches),
      sourceEmailIds: matches.slice(0, 5).map((m) => m.id),
    };
  }

  if (/(summary|digest|brief|today|overview)/i.test(q)) {
    return {
      answer: formatTelegramDigest(emails, 'SignalPost Summary'),
      sourceEmailIds: emails.slice(0, 5).map((m) => m.id),
    };
  }

  const stopWords = new Set([
    'the',
    'and',
    'for',
    'from',
    'about',
    'what',
    'did',
    'any',
    'have',
    'with',
    'are',
    'there',
    'this',
    'that',
    'show',
    'tell',
    'email',
    'emails',
  ]);
  const tokens = q
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stopWords.has(t));

  const scored = emails
    .map((e) => {
      const hay = `${e.senderName} ${e.senderEmail} ${e.subject} ${e.aiSummary} ${e.snippet} ${e.category}`.toLowerCase();
      const score = tokens.reduce((acc, tok) => acc + (hay.includes(tok) ? 1 : 0), 0);
      return { email: e, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  if (scored.length > 0) {
    const lines = scored.map(
      ({ email }) =>
        `- ${sanitizeForTelegram(email.senderName)} — ${sanitizeForTelegram(email.subject)}: ${sanitizeForTelegram(
          email.aiSummary || email.snippet
        ).slice(0, 170)}`
    );
    return {
      answer: truncateTelegramMessage(
        `Found ${scored.length} matching email${scored.length === 1 ? '' : 's'}:\n\n${lines.join('\n')}`
      ),
      sourceEmailIds: scored.map((s) => s.email.id),
    };
  }

  return {
    answer: `No emails matched "${sanitizeForTelegram(question).slice(0, 80)}". Try /digest, /urgent, /deadlines, /unread, or ask about a specific sender.`,
    sourceEmailIds: [],
  };
}
