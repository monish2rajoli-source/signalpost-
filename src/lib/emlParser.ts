import { maskSensitiveData, stripActiveLinks } from './security.ts';
import { decodeBase64UrlUtf8, parseFromHeader } from './gmailClient.ts';
import type { EmailAttachmentMeta, EphemeralEmailThread } from './types.ts';

function decodeQuotedPrintable(input: string): string {
  const unfolded = input.replace(/=\r?\n/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < unfolded.length; i++) {
    if (
      unfolded[i] === '=' &&
      i + 2 < unfolded.length &&
      /^[0-9A-Fa-f]{2}$/.test(unfolded.slice(i + 1, i + 3))
    ) {
      bytes.push(parseInt(unfolded.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(unfolded.charCodeAt(i) & 0xff);
    }
  }
  try {
    return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
  } catch {
    return unfolded;
  }
}

function stripHtmlSimple(html: string): string {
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

function parseHeadersBlock(rawHeaders: string): Record<string, string> {
  const headers: Record<string, string> = {};
  const lines = rawHeaders.split(/\r?\n/);
  let currentKey = '';
  for (const line of lines) {
    if (/^[ \t]+/.test(line) && currentKey) {
      headers[currentKey] = `${headers[currentKey]} ${line.trim()}`;
    } else {
      const idx = line.indexOf(':');
      if (idx > 0) {
        currentKey = line.slice(0, idx).trim().toLowerCase();
        headers[currentKey] = line.slice(idx + 1).trim();
      }
    }
  }
  return headers;
}

function decodeMimeWords(value: string): string {
  return value.replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi, (_m, _charset, enc: string, text: string) => {
    if (enc.toUpperCase() === 'B') {
      return decodeBase64UrlUtf8(text);
    }
    return decodeQuotedPrintable(text.replace(/_/g, ' '));
  });
}

function decodeBodyByTransferEncoding(body: string, encoding: string): string {
  const enc = (encoding || '').toLowerCase().trim();
  if (enc === 'base64') {
    return decodeBase64UrlUtf8(body.replace(/\s+/g, ''));
  }
  if (enc === 'quoted-printable') {
    return decodeQuotedPrintable(body);
  }
  return body;
}

/**
 * Parses an RFC 5322 .eml file into a sanitized EphemeralEmailThread.
 * Extracts attachment metadata only (never executes or downloads content),
 * strips active links, and masks OTPs, passwords, and payment/account numbers.
 */
export function parseEmlContent(rawEml: string, fallbackName = 'imported.eml', index = 0): EphemeralEmailThread {
  const splitIdx = rawEml.search(/\r?\n\r?\n/);
  const rawHeaderPart = splitIdx >= 0 ? rawEml.slice(0, splitIdx) : '';
  const rawBodyPart = splitIdx >= 0 ? rawEml.slice(splitIdx).replace(/^\r?\n\r?\n/, '') : rawEml;

  const headers = parseHeadersBlock(rawHeaderPart);
  const fromRaw = decodeMimeWords(headers['from'] || `Unknown Sender <sender@imported.local>`);
  const from = parseFromHeader(fromRaw);
  const toRaw = decodeMimeWords(headers['to'] || '');
  const subjectRaw = decodeMimeWords(headers['subject'] || fallbackName.replace(/\.eml$/i, '') || '(No subject)');
  const dateHeader = headers['date'];
  const parsedDate = dateHeader && !Number.isNaN(Date.parse(dateHeader))
    ? new Date(Date.parse(dateHeader)).toISOString()
    : new Date().toISOString();

  const contentType = headers['content-type'] || 'text/plain';
  const transferEncoding = headers['content-transfer-encoding'] || '';
  const attachments: EmailAttachmentMeta[] = [];

  let plainBody = '';
  let htmlBody = '';

  const boundaryMatch = contentType.match(/boundary="?([^";\r\n]+)"?/i);
  if (boundaryMatch) {
    const boundary = boundaryMatch[1];
    const parts = rawBodyPart.split(`--${boundary}`);
    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed || trimmed === '--') continue;
      const pSplit = part.search(/\r?\n\r?\n/);
      if (pSplit < 0) continue;
      const pHeaders = parseHeadersBlock(part.slice(0, pSplit).trim());
      const pBody = part.slice(pSplit).replace(/^\r?\n\r?\n/, '').trim();
      const pCt = (pHeaders['content-type'] || 'text/plain').toLowerCase();
      const pDisp = pHeaders['content-disposition'] || '';
      const pEnc = pHeaders['content-transfer-encoding'] || '';

      const filenameMatch =
        pDisp.match(/filename="?([^";\r\n]+)"?/i) ||
        pCt.match(/name="?([^";\r\n]+)"?/i);

      if (filenameMatch) {
        attachments.push({
          name: decodeMimeWords(filenameMatch[1].trim()),
          mimeType: pCt.split(';')[0].trim() || 'application/octet-stream',
          sizeBytes: pBody.length,
        });
      } else if (pCt.startsWith('text/plain')) {
        plainBody += `\n${decodeBodyByTransferEncoding(pBody, pEnc)}`;
      } else if (pCt.startsWith('text/html')) {
        htmlBody += `\n${decodeBodyByTransferEncoding(pBody, pEnc)}`;
      }
    }
  } else {
    const decoded = decodeBodyByTransferEncoding(rawBodyPart, transferEncoding);
    if (contentType.toLowerCase().includes('text/html')) {
      htmlBody = decoded;
    } else {
      plainBody = decoded;
    }
  }

  const cleanText = (plainBody.trim() || stripHtmlSimple(htmlBody) || rawBodyPart.trim()).slice(0, 4000);
  const maskedBody = maskSensitiveData(stripActiveLinks(cleanText)).masked;
  const maskedSubject = maskSensitiveData(stripActiveLinks(subjectRaw)).masked;
  const threadId = `eml-${Date.now().toString(36)}-${index}-${Math.abs(
    maskedSubject.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 7)
  ).toString(36)}`;

  return {
    threadId,
    subject: maskedSubject,
    senderName: from.name,
    senderEmail: from.email,
    recipients: toRaw ? [toRaw] : [],
    receivedAt: parsedDate,
    messageCount: 1,
    snippet: maskedBody.slice(0, 220),
    bodyText: maskedBody,
    isSentByUser: false,
    hasIncomingReplyAfterUserSent: true,
    attachments,
  };
}

/**
 * Parses one or more pasted emails separated by lines containing "---".
 * Supports optional From:/Subject:/Date: headers or raw plain-text email pastes.
 */
export function parsePastedEmails(rawText: string): EphemeralEmailThread[] {
  const blocks = rawText
    .split(/\r?\n\s*---+\s*\r?\n/)
    .map((b) => b.trim())
    .filter((b) => b.length > 0);

  return blocks.map((block, idx) => {
    const hasHeaderSyntax = /^(from|subject|date|to)\s*:/im.test(block.split(/\r?\n/).slice(0, 6).join('\n'));
    if (hasHeaderSyntax) {
      // Ensure a blank line separates headers from body if the user didn't add one
      const lines = block.split(/\r?\n/);
      let headerEnd = 0;
      while (headerEnd < lines.length && /^[a-z-]+\s*:/i.test(lines[headerEnd])) {
        headerEnd++;
      }
      const normalized =
        headerEnd < lines.length && lines[headerEnd].trim() !== ''
          ? `${lines.slice(0, headerEnd).join('\n')}\n\n${lines.slice(headerEnd).join('\n')}`
          : block;
      return parseEmlContent(normalized, `Pasted Email #${idx + 1}`, idx);
    }

    const firstLine = block.split(/\r?\n/)[0].trim().slice(0, 90);
    const maskedBody = maskSensitiveData(stripActiveLinks(block.slice(0, 4000))).masked;
    const maskedSubject = maskSensitiveData(stripActiveLinks(firstLine || `Pasted Email #${idx + 1}`)).masked;

    return {
      threadId: `pasted-${Date.now().toString(36)}-${idx}`,
      subject: maskedSubject,
      senderName: 'Pasted Email',
      senderEmail: 'pasted@external.local',
      recipients: [],
      receivedAt: new Date().toISOString(),
      messageCount: 1,
      snippet: maskedBody.slice(0, 220),
      bodyText: maskedBody,
      isSentByUser: false,
      hasIncomingReplyAfterUserSent: true,
      attachments: [],
    };
  });
}
