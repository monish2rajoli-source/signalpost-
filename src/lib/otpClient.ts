import type { GmailFetchError } from './api';
import type { EphemeralEmailThread } from './types';

export interface OtpCollectorSession {
  email: string;
  forwardingAddress: string;
  isCollectorOwner?: boolean;
  sessionToken: string;
  expiresAt: string;
}

export interface CollectorStatusResponse {
  configured: boolean;
  collectorHint?: string;
  imapHost?: string;
  smtpHost?: string;
  smtpPort?: number;
  passwordLength?: number;
  smtpVerified?: boolean;
  smtpErrorCode?: string;
  smtpError?: string;
}

export interface OtpRequestError extends Error {
  code?: string;
  collectorHint?: string;
  passwordLength?: number;
}

/**
 * Strictly IN-MEMORY ONLY verified Email OTP session.
 * Never persisted to localStorage, sessionStorage, or cookies.
 */
let activeOtpSession: OtpCollectorSession | null = null;

export function setOtpSession(session: OtpCollectorSession): void {
  activeOtpSession = { ...session };
}

export function getOtpSession(): OtpCollectorSession | null {
  return activeOtpSession;
}

export function clearOtpSession(): void {
  activeOtpSession = null;
}

export async function getCollectorStatus(verifySmtp = false): Promise<CollectorStatusResponse> {
  const url = verifySmtp ? '/api/collector/status?verify=1' : '/api/collector/status';
  const resp = await fetch(url, { method: 'GET' });
  if (!resp.ok) {
    return { configured: false };
  }
  return (await resp.json()) as CollectorStatusResponse;
}

export async function requestEmailOtp(
  email: string
): Promise<{ ok: boolean; expiresInMinutes?: number; message?: string }> {
  const resp = await fetch('/api/otp/request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    collectorHint?: string;
    passwordLength?: number;
    expiresInMinutes?: number;
    message?: string;
  };

  if (!resp.ok) {
    const err = new Error(data.message || 'Could not send verification OTP.') as OtpRequestError;
    err.code = data.error;
    err.collectorHint = data.collectorHint;
    err.passwordLength = data.passwordLength;
    throw err;
  }

  return {
    ok: true,
    expiresInMinutes: data.expiresInMinutes || 5,
    message: data.message,
  };
}

export async function verifyEmailOtp(
  email: string,
  code: string
): Promise<OtpCollectorSession> {
  const resp = await fetch('/api/otp/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      code: code.replace(/\s+/g, ''),
    }),
  });

  const data = (await resp.json().catch(() => ({}))) as Partial<OtpCollectorSession> & {
    message?: string;
  };

  if (!resp.ok || !data.sessionToken || !data.forwardingAddress || !data.email) {
    throw new Error(data.message || 'OTP verification failed.');
  }

  return {
    email: data.email,
    forwardingAddress: data.forwardingAddress,
    isCollectorOwner: Boolean(data.isCollectorOwner),
    sessionToken: data.sessionToken,
    expiresAt: data.expiresAt || new Date(Date.now() + 12 * 3600 * 1000).toISOString(),
  };
}

export async function fetchCollectorThreads(
  session: OtpCollectorSession,
  intervalHours: number,
  waitingDaysThreshold: number,
  dateWindow?: { afterEpochSec: number; beforeEpochSec?: number }
): Promise<EphemeralEmailThread[]> {
  const resp = await fetch('/api/collector/threads', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      // Use custom session header to avoid Cloud Run proxy Authorization header collisions
      'X-Collector-Session-Token': session.sessionToken,
    },
    body: JSON.stringify({
      intervalHours,
      waitingDaysThreshold,
      afterEpochSec: dateWindow?.afterEpochSec,
      beforeEpochSec: dateWindow?.beforeEpochSec,
    }),
  });

  if (!resp.ok) {
    const errBody = (await resp.json().catch(() => ({}))) as {
      error?: string;
      message?: string;
    };
    const error = new Error(
      errBody.message || 'Failed to read forwarded emails from collector IMAP mailbox.'
    ) as GmailFetchError;
    error.code = errBody.error || 'COLLECTOR_FETCH_ERROR';
    error.status = resp.status;
    throw error;
  }

  const data = (await resp.json()) as { threads: EphemeralEmailThread[] };
  return data.threads || [];
}
