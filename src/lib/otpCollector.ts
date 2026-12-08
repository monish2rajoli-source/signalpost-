/**
 * Pure, runtime-agnostic helpers for Email OTP + Collector IMAP Forwarding.
 * Used by both server.ts (for strict header validation & tenant isolation) and client UI.
 */

export function isValidEmailAddress(raw: string): boolean {
  const email = raw.trim();
  if (!email || email.length > 254) return false;
  // Block CRLF / SMTP header injection characters and whitespace
  if (/[\r\n\s<>,"';]/.test(email)) return false;
  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || local.length > 64 || !domain || domain.length > 253) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (!/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return false;
  if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/.test(domain)) {
    return false;
  }
  return true;
}

/**
 * Builds a deterministic per-user plus-addressed forwarding address on the collector inbox.
 * Example: collector@gmail.com + tag "a9f2k1m8q3" -> "collector+sp_a9f2k1m8q3@gmail.com".
 */
export function buildPlusForwardingAddress(collectorEmail: string, userTag: string): string {
  const cleaned = collectorEmail.trim().toLowerCase();
  const atIdx = cleaned.indexOf('@');
  if (atIdx <= 0) {
    throw new Error('Collector email address is invalid.');
  }
  const localRaw = cleaned.slice(0, atIdx);
  const domain = cleaned.slice(atIdx + 1);
  // Strip any existing +tag on collector address so we never nest plus-tags
  const baseLocal = localRaw.split('+')[0];
  const safeTag = userTag.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
  if (!safeTag) {
    throw new Error('User forwarding tag is empty.');
  }
  return `${baseLocal}+sp_${safeTag}@${domain}`;
}

/**
 * Masks the collector email for unauthenticated status responses (e.g. "si***@gmail.com").
 */
export function maskCollectorEmail(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 1) return '***';
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

/**
 * Strict multi-tenant isolation check:
 * Returns true ONLY if the message's recipient headers or SMTP envelope explicitly target
 * the authenticated user's cryptographic forwarding address (collector+sp_<tag>@domain).
 */
export function matchesForwardingAddress(
  recipientCandidates: string[],
  expectedForwardingAddress: string
): boolean {
  const target = expectedForwardingAddress.trim().toLowerCase();
  if (!target || !target.includes('+sp_')) return false;

  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Boundary-aware exact address match (handles "Name <addr>", comma lists, bare headers)
  const exactRegex = new RegExp(`(?:^|[\\s<,;("'])${escaped}(?:$|[\\s>,;)"'])`, 'i');

  for (const candidate of recipientCandidates) {
    if (candidate && exactRegex.test(candidate)) {
      return true;
    }
  }
  return false;
}

/**
 * Pure decision rule for whether a collector INBOX message belongs to an authenticated Email OTP session.
 * - Always excludes SignalPost system OTP verification emails.
 * - Allows direct read-only inbox access when the user verified ownership of the collector mailbox itself.
 * - Strictly isolates all other users to messages explicitly addressed to their cryptographic +sp_<tag> address.
 */
export function shouldAcceptCollectorMessage(params: {
  isCollectorOwner: boolean;
  recipientCandidates: string[];
  expectedForwardingAddress: string;
  isSystemOtp: boolean;
}): boolean {
  if (params.isSystemOtp) return false;
  if (params.isCollectorOwner) return true;
  return matchesForwardingAddress(
    params.recipientCandidates,
    params.expectedForwardingAddress
  );
}

/**
 * Validates an outbound SMTP host and port (465 SMTPS or 587 STARTTLS only).
 * Blocks loopback, private, internal, and raw IP hosts.
 */
export function validateSmtpHost(
  rawHost: string,
  port: number = 465
): { valid: boolean; host?: string; port?: number; reason?: string } {
  const host = rawHost.trim().toLowerCase();
  if (!host) {
    return { valid: false, reason: 'SMTP server hostname is required.' };
  }

  const numericPort = Number(port);
  if (numericPort !== 465 && numericPort !== 587) {
    return {
      valid: false,
      reason: 'Only encrypted SMTP on port 465 (SMTPS) or 587 (STARTTLS) is permitted.',
    };
  }

  if (
    host.includes('://') ||
    host.includes('/') ||
    host.includes('@') ||
    host.includes(':') ||
    /\s/.test(host)
  ) {
    return { valid: false, reason: 'Invalid SMTP hostname format.' };
  }

  if (
    /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.lan') ||
    host === 'metadata.google.internal'
  ) {
    return {
      valid: false,
      reason: 'Private, loopback, internal, and raw IP SMTP hosts are blocked.',
    };
  }

  if (
    !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(
      host
    )
  ) {
    return { valid: false, reason: 'Invalid SMTP domain hostname.' };
  }

  return { valid: true, host, port: numericPort };
}

/**
 * Strips accidental wrapping quotes and zero-width characters from env secrets.
 */
export function sanitizeEnvSecret(raw: string | undefined): string {
  if (!raw) return '';
  let val = raw.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  return val;
}

export interface ParsedCollectorEnv {
  configured: boolean;
  email: string;
  appPassword: string;
  imapHost: string;
  smtpHost: string;
  smtpPort: number;
}

/**
 * Parses COLLECTOR_* or standard SMTP_* environment variables with quote/whitespace sanitization.
 */
export function parseCollectorEnv(
  env: Record<string, string | undefined>
): ParsedCollectorEnv {
  const email = sanitizeEnvSecret(env.COLLECTOR_EMAIL || env.SMTP_USER).toLowerCase();
  const rawPass = sanitizeEnvSecret(env.COLLECTOR_APP_PASSWORD || env.SMTP_PASS);
  const smtpHost = (
    sanitizeEnvSecret(env.COLLECTOR_SMTP_HOST || env.SMTP_HOST) || 'smtp.gmail.com'
  ).toLowerCase();
  const imapHost = (
    sanitizeEnvSecret(env.COLLECTOR_IMAP_HOST || env.IMAP_HOST) || 'imap.gmail.com'
  ).toLowerCase();
  const rawPort = Number(sanitizeEnvSecret(env.COLLECTOR_SMTP_PORT || env.SMTP_PORT) || 465);
  const smtpPort = rawPort === 587 ? 587 : 465;

  // Gmail App Passwords are displayed as 4 groups of 4 letters separated by spaces — strip whitespace safely
  const appPassword = smtpHost.includes('gmail.com')
    ? rawPass.replace(/\s+/g, '')
    : rawPass;

  const configured = Boolean(isValidEmailAddress(email) && appPassword.length >= 6);
  return { configured, email, appPassword, imapHost, smtpHost, smtpPort };
}

/**
 * Classifies Nodemailer/SMTP errors into actionable user diagnostics without leaking secrets.
 */
export function classifySmtpError(
  rawMessage: string,
  collectorEmail: string,
  passwordLength: number,
  smtpHost: string
): {
  code: 'SMTP_AUTH_FAILED' | 'OTP_DELIVERY_FAILED';
  collectorHint: string;
  passwordLength: number;
  message: string;
} {
  const hint = maskCollectorEmail(collectorEmail);
  const isAuthErr =
    /535|5\.7\.8|BadCredentials|Invalid login|EAUTH|Authentication failed|Username and Password not accepted/i.test(
      rawMessage
    );

  if (isAuthErr) {
    const isGmail = smtpHost.includes('gmail.com');
    const lenNote =
      isGmail && passwordLength !== 16
        ? ` Detected ${passwordLength} characters in COLLECTOR_APP_PASSWORD — Google App Passwords are always 16 letters.`
        : '';
    return {
      code: 'SMTP_AUTH_FAILED',
      collectorHint: hint,
      passwordLength,
      message: isGmail
        ? `Gmail rejected SMTP login for ${hint} (535-5.7.8).${lenNote} Google blocks normal Gmail passwords — update COLLECTOR_EMAIL and COLLECTOR_APP_PASSWORD in Settings → Secrets with a real 16-character Google App Password generated under that exact Gmail account.`
        : `SMTP login was rejected by ${smtpHost} for ${hint}. Verify COLLECTOR_EMAIL and COLLECTOR_APP_PASSWORD in your environment secrets.`,
    };
  }

  return {
    code: 'OTP_DELIVERY_FAILED',
    collectorHint: hint,
    passwordLength,
    message: `Could not send verification email via ${smtpHost}: ${rawMessage.slice(0, 180)}`,
  };
}

