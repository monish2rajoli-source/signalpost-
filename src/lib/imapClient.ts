import type { GmailDateWindow, GmailFetchError } from './gmailClient';
import type { EphemeralEmailThread } from './types';

export interface ImapCredentials {
  host: string;
  port: number;
  email: string;
  appPassword: string;
  providerLabel: string;
}

export interface ImapProviderPreset {
  id: string;
  label: string;
  host: string;
  port: number;
  helpUrl?: string;
  helpHint: string;
}

export const IMAP_PROVIDER_PRESETS: ImapProviderPreset[] = [
  {
    id: 'gmail',
    label: 'Gmail (App Password)',
    host: 'imap.gmail.com',
    port: 993,
    helpUrl: 'https://myaccount.google.com/apppasswords',
    helpHint:
      'Works on any PC & any Gmail account without Google Cloud setup. Enable 2-Step Verification, create a 16-character App Password, and paste it below.',
  },
  {
    id: 'outlook',
    label: 'Outlook / Hotmail',
    host: 'outlook.office365.com',
    port: 993,
    helpHint: 'Uses Microsoft Outlook IMAPS (port 993) with an app password.',
  },
  {
    id: 'yahoo',
    label: 'Yahoo Mail',
    host: 'imap.mail.yahoo.com',
    port: 993,
    helpHint: 'Generate a Yahoo App Password under Account Security → Manage app passwords.',
  },
  {
    id: 'icloud',
    label: 'iCloud Mail',
    host: 'imap.mail.me.com',
    port: 993,
    helpHint: 'Generate an App-Specific Password at appleid.apple.com.',
  },
  {
    id: 'zoho',
    label: 'Zoho Mail',
    host: 'imap.zoho.com',
    port: 993,
    helpHint: 'Enable IMAP access in Zoho Mail settings and use a Zoho App Password.',
  },
  {
    id: 'fastmail',
    label: 'Fastmail',
    host: 'imap.fastmail.com',
    port: 993,
    helpHint: 'Create a read-only IMAP App Password under Settings → Privacy & Security.',
  },
  {
    id: 'custom',
    label: 'Custom IMAP (TLS 993)',
    host: '',
    port: 993,
    helpHint: 'Connect to any public company or domain mail server supporting IMAPS on port 993.',
  },
];

// Strictly in-memory session cache — NEVER written to localStorage, sessionStorage, or cookies.
let cachedImapSession: ImapCredentials | null = null;

export function setImapSession(creds: ImapCredentials): void {
  cachedImapSession = {
    ...creds,
    email: creds.email.trim(),
    host: creds.host.trim().toLowerCase(),
    appPassword: creds.appPassword.replace(/\s+/g, ''),
  };
}

export function getImapSession(): ImapCredentials | null {
  return cachedImapSession;
}

export function clearImapSession(): void {
  cachedImapSession = null;
}

export async function testImapConnection(creds: ImapCredentials): Promise<{
  ok: boolean;
  totalMessages?: number;
}> {
  const res = await fetch('/api/imap/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      host: creds.host.trim().toLowerCase(),
      port: creds.port,
      email: creds.email.trim(),
      appPassword: creds.appPassword.replace(/\s+/g, ''),
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    totalMessages?: number;
    error?: string;
    message?: string;
  };

  if (!res.ok || !data.ok) {
    const err: GmailFetchError = new Error(
      data.message || `Could not verify IMAP login (HTTP ${res.status}).`
    );
    err.code = data.error || 'IMAP_ERROR';
    throw err;
  }

  return { ok: true, totalMessages: data.totalMessages };
}

export async function fetchImapThreads(
  creds: ImapCredentials,
  intervalHours: number,
  waitingDaysThreshold: number,
  dateWindow?: GmailDateWindow
): Promise<EphemeralEmailThread[]> {
  const res = await fetch('/api/imap/threads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      host: creds.host,
      port: creds.port,
      email: creds.email,
      appPassword: creds.appPassword,
      intervalHours,
      waitingDaysThreshold,
      afterEpochSec: dateWindow?.afterEpochSec,
      beforeEpochSec: dateWindow?.beforeEpochSec,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    threads?: EphemeralEmailThread[];
    error?: string;
    message?: string;
  };

  if (!res.ok) {
    const err: GmailFetchError = new Error(
      data.message || `Failed to read IMAP threads (HTTP ${res.status}).`
    );
    err.code = data.error || (res.status === 401 ? 'AUTH_REVOKED' : 'IMAP_ERROR');
    throw err;
  }

  return data.threads || [];
}
