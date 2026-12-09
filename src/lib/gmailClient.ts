import { maskSensitiveData, stripActiveLinks } from './security.ts';
import type { EmailAttachmentMeta, EphemeralEmailThread } from './types.ts';

export interface GmailFetchError extends Error {
  code?: string;
  status?: number;
}

export interface GmailPart {
  mimeType?: string;
  filename?: string;
  body?: { data?: string; size?: number };
  parts?: GmailPart[];
}

export interface GmailThreadDetailPayload {
  id: string;
  messages?: Array<{
    internalDate?: string;
    labelIds?: string[];
    snippet?: string;
    payload?: {
      headers?: Array<{ name?: string; value?: string }>;
      mimeType?: string;
      filename?: string;
      body?: { data?: string; size?: number };
      parts?: GmailPart[];
    };
  }>;
}

export function decodeBase64UrlUtf8(input: string): string {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLength);
    if (typeof atob === 'function') {
      const binary = atob(padded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new TextDecoder('utf-8').decode(bytes);
    }
    return Buffer.from(padded, 'base64').toString('utf8');
  } catch {
    return '';
  }
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractBodyAndAttachments(payload: GmailPart | undefined): {
  bodyText: string;
  attachments: EmailAttachmentMeta[];
} {
  const attachments: EmailAttachmentMeta[] = [];
  let plainText = '';
  let htmlText = '';

  const walk = (part: GmailPart | undefined) => {
    if (!part) return;
    if (part.filename && part.filename.trim().length > 0) {
      // Metadata only — never download attachment content
      attachments.push({
        name: part.filename.trim(),
        mimeType: part.mimeType || 'application/octet-stream',
        sizeBytes: part.body?.size,
      });
    } else if (part.mimeType === 'text/plain' && part.body?.data) {
      plainText += `\n${decodeBase64UrlUtf8(part.body.data)}`;
    } else if (part.mimeType === 'text/html' && part.body?.data) {
      htmlText += `\n${decodeBase64UrlUtf8(part.body.data)}`;
    }
    if (Array.isArray(part.parts)) {
      for (const child of part.parts) {
        walk(child);
      }
    }
  };

  walk(payload);
  const raw = plainText.trim() || stripHtmlTags(htmlText);
  return {
    bodyText: raw.slice(0, 4000),
    attachments,
  };
}

export function parseFromHeader(raw: string): { name: string; email: string } {
  const match = raw.match(/^\s*"?([^"<]+?)"?\s*<([^>]+)>\s*$/);
  if (match) {
    return { name: match[1].trim(), email: match[2].trim().toLowerCase() };
  }
  const clean = raw.trim().replace(/^<|>$/g, '');
  return { name: clean.split('@')[0] || clean, email: clean.toLowerCase() };
}

function getHeader(
  headers: Array<{ name?: string; value?: string }> | undefined,
  target: string
): string {
  if (!Array.isArray(headers)) return '';
  const found = headers.find((h) => (h.name || '').toLowerCase() === target.toLowerCase());
  return found?.value || '';
}

export function parseGmailThreadDetail(
  detail: GmailThreadDetailPayload
): EphemeralEmailThread | null {
  const msgs = detail.messages || [];
  if (msgs.length === 0) return null;

  const latest = msgs[msgs.length - 1];
  const headers = latest.payload?.headers;
  const from = parseFromHeader(getHeader(headers, 'From'));
  const toRaw = getHeader(headers, 'To');
  const subject = getHeader(headers, 'Subject') || '(No subject)';
  const receivedAt = latest.internalDate
    ? new Date(Number(latest.internalDate)).toISOString()
    : new Date().toISOString();

  const latestLabels = latest.labelIds || [];
  const isSentByUser = latestLabels.includes('SENT') && !latestLabels.includes('INBOX');
  const isUnread = msgs.some((m) => (m.labelIds || []).includes('UNREAD'));
  const hasIncomingReplyAfterUserSent = isSentByUser
    ? false
    : msgs.some((m) => !(m.labelIds || []).includes('SENT'));

  const { bodyText, attachments } = extractBodyAndAttachments(latest.payload);
  const maskedBody = maskSensitiveData(stripActiveLinks(bodyText)).masked;

  return {
    threadId: detail.id,
    subject: maskSensitiveData(stripActiveLinks(subject)).masked,
    senderName: from.name,
    senderEmail: from.email,
    recipients: toRaw ? [toRaw] : [],
    receivedAt,
    messageCount: msgs.length,
    snippet: maskSensitiveData(stripActiveLinks(latest.snippet || '')).masked,
    bodyText: maskedBody,
    isSentByUser,
    isUnread,
    hasIncomingReplyAfterUserSent,
    attachments,
  };
}

export function parseGmailApiError(
  status: number,
  rawBody: string
): { code: string; message: string } {
  let apiMessage = '';
  let apiReason = '';
  try {
    const parsed = JSON.parse(rawBody) as {
      error?: {
        message?: string;
        status?: string;
        errors?: Array<{ reason?: string; message?: string }>;
      };
    };
    apiMessage = parsed?.error?.message || '';
    apiReason = parsed?.error?.errors?.[0]?.reason || parsed?.error?.status || '';
  } catch {
    apiMessage = rawBody.slice(0, 180).trim();
  }

  const combined = `${apiReason} ${apiMessage} ${rawBody}`;

  if (status === 401) {
    return {
      code: 'AUTH_REVOKED',
      message: 'Gmail access expired or was revoked. Monitoring paused until you reconnect.',
    };
  }

  if (status === 403) {
    if (/insufficient|ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions/i.test(combined)) {
      return {
        code: 'GMAIL_SCOPE_MISSING',
        message:
          'Read-only Gmail permission was not granted during sign-in. Click Sign in with Google again and check the Gmail read-only access box.',
      };
    }
    if (/accessNotConfigured|SERVICE_DISABLED|has not been used/i.test(combined)) {
      return {
        code: 'GMAIL_API_DISABLED',
        message:
          'The Gmail API is not enabled in this Google Cloud project yet. Enable Gmail API in Google Cloud Console and retry.',
      };
    }
    return {
      code: 'GMAIL_FORBIDDEN',
      message: `Gmail access denied (403): ${apiMessage || 'Check Gmail read-only permissions and retry.'}`,
    };
  }

  if (status === 429) {
    return {
      code: 'GMAIL_RATE_LIMIT',
      message: 'Gmail API rate limit reached briefly. Wait a minute and scan again.',
    };
  }

  return {
    code: 'GMAIL_FETCH_ERROR',
    message: `Gmail API returned HTTP ${status}${apiMessage ? `: ${apiMessage}` : '.'}`,
  };
}

export interface GmailDateWindow {
  afterEpochSec?: number;
  beforeEpochSec?: number;
  includeUnreadInbox?: boolean;
}

/**
 * Builds Gmail read-only search queries so default live sync captures BOTH
 * unread emails currently in the user's inbox (even older than 12h) AND
 * all recent messages inside the configured date window.
 */
export function buildGmailInboxQueries(
  afterEpochSec: number,
  beforeEpochSec?: number,
  includeUnreadInbox: boolean = true
): string[] {
  const hasBefore = typeof beforeEpochSec === 'number' && beforeEpochSec > afterEpochSec;
  const beforeClause = hasBefore ? ` before:${Math.floor(beforeEpochSec!)}` : '';
  const windowQuery = `after:${Math.floor(afterEpochSec)}${beforeClause} -in:drafts`;

  // For default live sync (no historical end-date cap), always prioritize unread inbox emails too
  if (includeUnreadInbox && !hasBefore) {
    return ['in:inbox is:unread -in:drafts', windowQuery];
  }
  return [windowQuery];
}

/**
 * Directly reads Gmail threads from the browser using the user's in-memory
 * read-only OAuth access token (strictly GET, zero mutations).
 * Sensitive values and links are stripped in-browser before anything reaches Gemini.
 */
export async function fetchGmailThreadsDirect(
  accessToken: string,
  intervalHours: number,
  waitingDaysThreshold: number,
  dateWindow?: GmailDateWindow
): Promise<EphemeralEmailThread[]> {
  const safeInterval = Math.min(Math.max(Number(intervalHours) || 12, 1), 168);
  const safeWaiting = Math.min(Math.max(Number(waitingDaysThreshold) || 3, 1), 30);

  const afterEpochSec =
    typeof dateWindow?.afterEpochSec === 'number' && dateWindow.afterEpochSec > 0
      ? Math.floor(dateWindow.afterEpochSec)
      : Math.floor((Date.now() - safeInterval * 3600 * 1000) / 1000);
  const beforeEpochSec =
    typeof dateWindow?.beforeEpochSec === 'number' && dateWindow.beforeEpochSec > afterEpochSec
      ? Math.floor(dateWindow.beforeEpochSec)
      : undefined;

  const queries = buildGmailInboxQueries(
    afterEpochSec,
    beforeEpochSec,
    dateWindow?.includeUnreadInbox ?? true
  );

  // Run unread + window queries in parallel (strictly read-only GET)
  const listResponses = await Promise.all(
    queries.map(async (q) => {
      const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/threads?q=${encodeURIComponent(q)}&maxResults=16`;
      const resp = await fetch(listUrl, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!resp.ok) {
        const rawBody = await resp.text().catch(() => '');
        const parsed = parseGmailApiError(resp.status, rawBody);
        const err: GmailFetchError = new Error(parsed.message);
        err.code = parsed.code;
        err.status = resp.status;
        throw err;
      }
      const data = (await resp.json()) as { threads?: Array<{ id: string }> };
      return (data.threads || []).map((t) => t.id);
    })
  );

  // Deduplicate while keeping unread threads prioritized first
  const seenIds = new Set<string>();
  const threadIds: string[] = [];
  for (const idBatch of listResponses) {
    for (const id of idBatch) {
      if (!seenIds.has(id)) {
        seenIds.add(id);
        threadIds.push(id);
      }
    }
  }

  // Also fetch recent SENT threads older than waitingDaysThreshold for "Waiting on others"
  const sentOlderSec = Math.floor((Date.now() - safeWaiting * 24 * 3600 * 1000) / 1000);
  const sentAfterSec = Math.floor((Date.now() - 21 * 24 * 3600 * 1000) / 1000);
  const sentQuery = encodeURIComponent(`in:sent after:${sentAfterSec} before:${sentOlderSec}`);

  const sentIds: string[] = [];
  try {
    const sentResp = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/threads?q=${sentQuery}&maxResults=6`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (sentResp.ok) {
      const sentData = (await sentResp.json()) as { threads?: Array<{ id: string }> };
      for (const t of sentData.threads || []) {
        if (!seenIds.has(t.id)) {
          seenIds.add(t.id);
          sentIds.push(t.id);
        }
      }
    }
  } catch {
    // Non-fatal: still return inbox threads even if sent-folder lookup fails
  }

  const combinedIds = [...threadIds.slice(0, 22), ...sentIds.slice(0, 6)];
  const threads: EphemeralEmailThread[] = [];

  // Fetch thread details in small concurrent batches of 5
  const BATCH_SIZE = 5;
  for (let i = 0; i < combinedIds.length; i += BATCH_SIZE) {
    const batch = combinedIds.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (id): Promise<EphemeralEmailThread | null> => {
        try {
          const detailResp = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/threads/${encodeURIComponent(id)}?format=full`,
            {
              method: 'GET',
              headers: { Authorization: `Bearer ${accessToken}` },
            }
          );
          if (!detailResp.ok) return null;
          const detail = (await detailResp.json()) as GmailThreadDetailPayload;
          return parseGmailThreadDetail(detail);
        } catch {
          return null;
        }
      })
    );
    for (const item of results) {
      if (item) threads.push(item);
    }
  }

  return threads.sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt));
}
