import crypto from 'node:crypto';

export interface CollectorSessionPayload {
  email: string;
  tag: string;
  iat: number;
  exp: number;
}

/**
 * Generates a cryptographically strong 6-digit numeric OTP code.
 */
export function generateSixDigitOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Hashes a 6-digit OTP code with a unique random 16-byte salt using scrypt.
 * Plaintext OTPs are never retained in memory after sending.
 */
export function hashOtpCode(code: string): { salt: string; hashHex: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(code.trim(), salt, 32);
  return { salt, hashHex: derived.toString('hex') };
}

/**
 * Constant-time verification of a candidate OTP against a stored scrypt hash.
 */
export function verifyOtpHash(code: string, salt: string, expectedHashHex: string): boolean {
  const cleaned = code.trim();
  if (!/^\d{6}$/.test(cleaned)) return false;
  const candidate = crypto.scryptSync(cleaned, salt, 32);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

/**
 * Derives an unguessable, deterministic 12-char forwarding tag for an email address.
 * Ensures the same verified email keeps the same personal forwarding address across sessions,
 * while preventing other users from guessing or enumerating another tenant's inbox tag.
 */
export function deriveForwardingTag(email: string, secretKey: string): string {
  const normalized = email.trim().toLowerCase();
  const digest = crypto
    .createHmac('sha256', secretKey)
    .update(`signalpost-forwarding-tag:v1:${normalized}`)
    .digest('hex');
  return digest.slice(0, 12);
}

/**
 * Signs a stateless collector session token with HMAC-SHA256.
 * Token is held strictly in browser JS/React memory (never localStorage).
 */
export function signCollectorSessionToken(
  email: string,
  tag: string,
  secretKey: string,
  ttlMs: number = 12 * 3600 * 1000
): { token: string; expiresAt: string } {
  const now = Date.now();
  const payload: CollectorSessionPayload = {
    email: email.trim().toLowerCase(),
    tag,
    iat: now,
    exp: now + ttlMs,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', secretKey)
    .update(payloadB64)
    .digest('base64url');

  return {
    token: `${payloadB64}.${sigB64}`,
    expiresAt: new Date(payload.exp).toISOString(),
  };
}

/**
 * Verifies an HMAC-SHA256 collector session token with constant-time signature comparison
 * and expiration enforcement.
 */
export function verifyCollectorSessionToken(
  token: string,
  secretKey: string,
  nowMs: number = Date.now()
): CollectorSessionPayload | null {
  const trimmed = token.trim();
  const dotIdx = trimmed.indexOf('.');
  if (dotIdx <= 0 || trimmed.indexOf('.', dotIdx + 1) !== -1) {
    return null;
  }

  const payloadB64 = trimmed.slice(0, dotIdx);
  const sigB64 = trimmed.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  const expectedSigB64 = crypto
    .createHmac('sha256', secretKey)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSigB64, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as CollectorSessionPayload;
    if (
      !parsed ||
      typeof parsed.email !== 'string' ||
      typeof parsed.tag !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (nowMs >= parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
