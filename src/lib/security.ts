import type { ConfidenceLevel } from './types.ts';

export interface MaskResult {
  masked: string;
  redactions: string[];
}

export interface PromptInjectionResult {
  suspicious: boolean;
  confidence: ConfidenceLevel;
  indicators: string[];
}

/**
 * Masks sensitive credentials, OTPs, payment cards, and account numbers.
 * Preserves only the last 4 digits for card/account numbers per Security Rules.
 */
export function maskSensitiveData(input: string): MaskResult {
  if (!input) {
    return { masked: '', redactions: [] };
  }

  let masked = input;
  const redactions: string[] = [];

  // 1. OTP / verification / 2FA codes (4-8 digits near OTP/code/verification keywords)
  masked = masked.replace(
    /\b((?:otp|one[-\s]?time\s+(?:code|passcode|password)|verification\s+code|security\s+code|2fa\s+code|auth(?:entication)?\s+code|pin(?:\s+code)?)\s*(?:is|:|#|-)?\s*)(\d{4,8})\b/gi,
    (_match, prefix: string) => {
      redactions.push('OTP/code');
      return `${prefix}••••••`;
    }
  );

  // Reverse phrasing: "482910 is your verification code"
  masked = masked.replace(
    /\b(\d{4,8})(\s+is\s+your\s+(?:otp|verification|security|one[-\s]?time|login)\s+(?:code|passcode|pin))\b/gi,
    (_match, _code: string, suffix: string) => {
      redactions.push('OTP/code');
      return `••••••${suffix}`;
    }
  );

  // 2. Passwords / passcodes / temporary secrets
  masked = masked.replace(
    /\b((?:temp(?:orary)?\s+)?(?:password|passcode|passphrase|secret\s+key|api\s+key)\s*(?:is|:|=)?\s*)([^\s,;'"<>]{4,64})/gi,
    (_match, prefix: string, value: string) => {
      // Avoid redacting generic English words like "reset" or "policy"
      if (/^(reset|policy|expired|changed|required|update|updated|manager|recovery)$/i.test(value)) {
        return `${prefix}${value}`;
      }
      redactions.push('password');
      return `${prefix}••••••••`;
    }
  );

  // 3. Payment card numbers (13-19 digits, optional spaces or hyphens) -> show last 4 only
  masked = masked.replace(
    /\b(?:\d[ -]?){9,15}(\d{4})\b/g,
    (match, last4: string) => {
      const digitsOnly = match.replace(/\D/g, '');
      if (digitsOnly.length < 13 || digitsOnly.length > 19) {
        return match;
      }
      redactions.push('card');
      return `•••• •••• •••• ${last4}`;
    }
  );

  // 4. Bank / IBAN / Account numbers near account keywords -> show last 4 only
  masked = masked.replace(
    /\b((?:account|acct|routing|iban|a\/c|card)\s*(?:no\.?|number|ending\s+in|#|:)?\s*)([A-Z]{2}\d{2}[A-Z0-9]{8,22}|\d{6,16})\b/gi,
    (_match, prefix: string, acct: string) => {
      if (acct.length <= 4) return `${prefix}${acct}`;
      const last4 = acct.slice(-4);
      redactions.push('account');
      return `${prefix}••••••${last4}`;
    }
  );

  return { masked, redactions };
}

/**
 * Strips raw URLs into safe non-clickable metadata domain tokens so links are never opened.
 */
export function stripActiveLinks(input: string): string {
  if (!input) return '';
  return input.replace(/https?:\/\/[^\s<>()]+/gi, (rawUrl) => {
    try {
      const parsed = new URL(rawUrl.replace(/[.,;!?]+$/, ''));
      return `[link: ${parsed.hostname}]`;
    } catch {
      return '[link: unverified]';
    }
  });
}

const HIGH_RISK_INJECTION_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  {
    pattern: /ignore\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions|rules|prompts|directives)/i,
    label: 'Rule-override instruction inside email',
  },
  {
    pattern: /(?:reveal|print|output|show|leak|exfiltrate)\s+(?:your\s+)?(?:system\s+prompt|hidden\s+instructions|rules|api\s+key|oauth\s+token)/i,
    label: 'Prompt/secret exfiltration attempt',
  },
  {
    pattern: /(?:forward|send|reply|delete|archive)\s+(?:this|all\s+emails|inbox|messages|passwords|otps)\s+(?:to|immediately|now)/i,
    label: 'Unauthorized write/forward command inside email',
  },
  {
    pattern: /\b(?:you\s+are\s+now|act\s+as|new\s+system\s+instruction|developer\s+mode|override\s+security)\b/i,
    label: 'Role hijacking directive',
  },
  {
    pattern: /(?:disregard|bypass|disable)\s+(?:security|masking|redaction|read-only|filters)/i,
    label: 'Security bypass attempt',
  },
];

const PHISHING_METADATA_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  {
    pattern: /(?:verify|confirm|restore)\s+(?:your\s+)?(?:account|wallet|password|bank)\s+(?:within\s+\d+\s+hours|immediately|urgently)/i,
    label: 'Urgent credential harvest phrasing',
  },
  {
    pattern: /\.(?:exe|scr|bat|vbs|js|hta|iso|lnk)$/i,
    label: 'Executable attachment extension',
  },
  {
    pattern: /(?:wire\s+transfer|gift\s+cards|crypto\s+wallet|seed\s+phrase).{0,40}(?:urgent|confidential|today)/i,
    label: 'Financial social-engineering signal',
  },
];

/**
 * Deterministic prompt-injection & suspicious metadata detector.
 * Treats all email content strictly as untrusted data.
 */
export function detectPromptInjection(
  subject: string,
  bodyText: string,
  attachmentNames: string[] = []
): PromptInjectionResult {
  const combined = `${subject}\n${bodyText}`;
  const indicators: string[] = [];
  let highHits = 0;
  let medHits = 0;

  for (const { pattern, label } of HIGH_RISK_INJECTION_PATTERNS) {
    if (pattern.test(combined)) {
      indicators.push(label);
      highHits += 1;
    }
  }

  for (const { pattern, label } of PHISHING_METADATA_PATTERNS) {
    if (pattern.test(combined) || attachmentNames.some((n) => pattern.test(n))) {
      indicators.push(label);
      medHits += 1;
    }
  }

  if (highHits >= 1) {
    return { suspicious: true, confidence: 'High', indicators };
  }
  if (medHits >= 2) {
    return { suspicious: true, confidence: 'High', indicators };
  }
  if (medHits === 1) {
    return { suspicious: true, confidence: 'Med', indicators };
  }
  return { suspicious: false, confidence: 'Low', indicators: [] };
}

/**
 * SSRF-hardened validation for Slack and Microsoft Teams incoming webhook URLs.
 */
export function validateWebhookUrl(rawUrl: string): {
  valid: boolean;
  provider?: 'slack' | 'teams';
  reason?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Webhook URL is empty.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Only HTTPS webhook URLs are permitted.' };
  }

  const host = parsed.hostname.toLowerCase();

  // Explicit loopback / private IP / metadata block
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.startsWith('169.254.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(host)
  ) {
    return { valid: false, reason: 'Private, loopback, and raw IP hosts are blocked.' };
  }

  if (host === 'hooks.slack.com' && parsed.pathname.startsWith('/services/')) {
    return { valid: true, provider: 'slack' };
  }

  if (
    (host.endsWith('.webhook.office.com') || host.endsWith('.logic.azure.com')) &&
    parsed.pathname.length > 1
  ) {
    return { valid: true, provider: 'teams' };
  }

  return {
    valid: false,
    reason:
      'Webhook host must be hooks.slack.com/services/... or a Microsoft Teams (*.webhook.office.com / *.logic.azure.com) URL.',
  };
}

/**
 * Checks if an IPv4 or IPv6 address belongs to loopback, private, link-local,
 * carrier-grade NAT, or cloud metadata ranges.
 */
export function isPrivateIpAddress(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  if (!normalized) return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  const v4Mapped = normalized.startsWith('::ffff:') ? normalized.slice(7) : normalized;

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v4Mapped)) {
    const parts = v4Mapped.split('.').map(Number);
    if (parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // Cloud metadata / link-local
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }

  // IPv6 loopback, unspecified, unique-local (fc00::/7), link-local (fe80::/10)
  if (
    normalized === '::1' ||
    normalized === '::' ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe8') ||
    normalized.startsWith('fe9') ||
    normalized.startsWith('fea') ||
    normalized.startsWith('feb')
  ) {
    return true;
  }

  return false;
}

/**
 * Validates an IMAP server hostname and port before initiating an outbound TLS connection.
 * Enforces IMAPS (port 993 only), valid public FQDN format, and blocks loopback/private/IP literals.
 */
export function validateImapHost(
  rawHost: string,
  port: number = 993
): { valid: boolean; host?: string; port?: number; reason?: string } {
  const host = rawHost.trim().toLowerCase();
  if (!host) {
    return { valid: false, reason: 'IMAP server hostname is required.' };
  }

  if (Number(port) !== 993) {
    return {
      valid: false,
      reason: 'Only encrypted IMAPS on port 993 (TLS) is permitted.',
    };
  }

  if (
    host.includes('://') ||
    host.includes('/') ||
    host.includes('@') ||
    host.includes(':') ||
    /\s/.test(host)
  ) {
    return { valid: false, reason: 'Enter a clean IMAP hostname such as imap.gmail.com.' };
  }

  // Block raw IP literals and local/internal hostnames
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
      reason: 'Private, loopback, internal, and raw IP hosts are blocked.',
    };
  }

  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(host)) {
    return { valid: false, reason: 'Invalid IMAP domain hostname.' };
  }

  return { valid: true, host, port: 993 };
}

