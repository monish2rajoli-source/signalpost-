import type {
  AgentConfig,
  DeadlineEntry,
  DigestCycle,
  WaitingOnOtherItem,
} from './types';

export type ScanWindowPreset = 'schedule' | 'today' | 'yesterday' | '7d' | 'custom';

export interface ResolvedScanWindow {
  preset: ScanWindowPreset;
  afterEpochSec: number;
  beforeEpochSec?: number;
  windowLabel: string;
  isCustomRange: boolean;
}

function formatShortDateTime(date: Date): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${months[date.getMonth()]} ${date.getDate()}, ${hh}:${mm}`;
}

export function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Resolves a preset or explicit user-selected start/end date & time window
 * into Gmail API epoch bounds and a clean digest header label.
 */
export function resolveScanWindow(
  preset: ScanWindowPreset,
  config: AgentConfig,
  customStartLocal?: string,
  customEndLocal?: string,
  now: Date = new Date()
): ResolvedScanWindow {
  const tz = config.timezone || 'IST';

  if (preset === 'today') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return {
      preset,
      afterEpochSec: Math.floor(start.getTime() / 1000),
      beforeEpochSec: Math.floor(now.getTime() / 1000),
      windowLabel: `Today 00:00–${hh}:${mm} ${tz}`,
      isCustomRange: true,
    };
  }

  if (preset === 'yesterday') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59);
    return {
      preset,
      afterEpochSec: Math.floor(start.getTime() / 1000),
      beforeEpochSec: Math.floor(end.getTime() / 1000),
      windowLabel: `Yesterday (${formatShortDateTime(start)} – 23:59 ${tz})`,
      isCustomRange: true,
    };
  }

  if (preset === '7d') {
    const start = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
    return {
      preset,
      afterEpochSec: Math.floor(start.getTime() / 1000),
      beforeEpochSec: Math.floor(now.getTime() / 1000),
      windowLabel: `Last 7 days (${formatShortDateTime(start)} – ${formatShortDateTime(now)} ${tz})`,
      isCustomRange: true,
    };
  }

  if (preset === 'custom' && customStartLocal && customEndLocal) {
    const parsedStart = new Date(customStartLocal);
    const parsedEnd = new Date(customEndLocal);
    if (!Number.isNaN(parsedStart.getTime()) && !Number.isNaN(parsedEnd.getTime())) {
      const start = parsedStart.getTime() <= parsedEnd.getTime() ? parsedStart : parsedEnd;
      const end = parsedStart.getTime() <= parsedEnd.getTime() ? parsedEnd : parsedStart;
      // Ensure at least a 1-minute window
      const safeEnd = end.getTime() === start.getTime() ? new Date(start.getTime() + 60 * 1000) : end;
      return {
        preset: 'custom',
        afterEpochSec: Math.floor(start.getTime() / 1000),
        beforeEpochSec: Math.floor(safeEnd.getTime() / 1000),
        windowLabel: `${formatShortDateTime(start)} – ${formatShortDateTime(safeEnd)} ${tz}`,
        isCustomRange: true,
      };
    }
  }

  const intervalHours =
    config.interval === '6h' ? 6 : config.interval === '24h' ? 24 : 12;
  const times = config.preferredTimes.filter(Boolean);
  const label =
    times.length >= 2
      ? `${times[0]}–${times[1]} ${tz}`
      : `Last ${intervalHours}h (${tz})`;

  return {
    preset: 'schedule',
    afterEpochSec: Math.floor((now.getTime() - intervalHours * 3600 * 1000) / 1000),
    windowLabel: label,
    isCustomRange: false,
  };
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function toIcsUtcStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

/**
 * Generates an RFC 5545 .ics calendar file for one or more extracted deadlines.
 * Works with Google Calendar, Outlook, and Apple Calendar with zero extra OAuth scopes.
 */
export function generateDeadlinesIcs(
  deadlines: DeadlineEntry[],
  calendarName = 'SignalPost Deadlines'
): string {
  const nowStamp = toIcsUtcStamp(new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SignalPost//Background Email Intelligence//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const dl of deadlines) {
    const start = !Number.isNaN(Date.parse(dl.dueIso))
      ? new Date(Date.parse(dl.dueIso))
      : new Date(Date.now() + 24 * 3600 * 1000);
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    const uid = `${dl.id.replace(/[^a-zA-Z0-9_-]/g, '')}@signalpost.app`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${toIcsUtcStamp(start)}`,
      `DTEND:${toIcsUtcStamp(end)}`,
      `SUMMARY:${escapeIcsText(dl.title)}`,
      `DESCRIPTION:${escapeIcsText(`From: ${dl.sender}\nDue: ${dl.dueLabel}\nUrgency: ${dl.urgency}\nExtracted by SignalPost (Read-Only).`)}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT30M',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`Deadline in 30m: ${dl.title}`)}`,
      'END:VALARM',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

/**
 * Builds a crisp, 20-30 second spoken executive briefing script for local browser SpeechSynthesis.
 */
export function buildSpokenBriefingScript(digest: DigestCycle): string {
  if (digest.emptyLine) {
    return `${digest.emptyLine} ${
      digest.carriedOver.length > 0
        ? `You still have ${digest.carriedOver.length} carried over priority item${digest.carriedOver.length > 1 ? 's' : ''} open.`
        : 'Your inbox is clear.'
    }`;
  }

  const parts: string[] = [];
  parts.push(
    `SignalPost briefing for ${digest.header}. ${digest.counts.worthy} actionable, ${digest.counts.needed} informational, ${digest.counts.noise} noise, and ${digest.counts.spam} suspicious.`
  );

  const openPriority = digest.priorityItems.filter((i) => !i.handled).slice(0, 4);
  if (openPriority.length > 0) {
    parts.push('Top priority items:');
    openPriority.forEach((item, idx) => {
      const due = item.deadline ? ` Due ${item.deadline}.` : '';
      parts.push(`${idx + 1}. From ${item.senderName}: ${item.purpose}.${due} ${item.remark}.`);
    });
  } else {
    parts.push('All priority items in this cycle are marked handled.');
  }

  if (digest.waitingOnOthers.length > 0) {
    parts.push(
      `Waiting on others: ${digest.waitingOnOthers.length} sent thread${digest.waitingOnOthers.length > 1 ? 's have' : ' has'} no reply yet.`
    );
  }

  if (digest.carriedOver.length > 0) {
    parts.push(
      `${digest.carriedOver.length} earlier item${digest.carriedOver.length > 1 ? 's remain' : ' remains'} carried over.`
    );
  }

  return parts.join(' ');
}

export interface SignalMetrics {
  totalCount: number;
  noiseFilteredPct: number;
  minutesSaved: number;
  totalRedactions: number;
}

/**
 * Quantifies noise filtered, estimated reading time saved, and sensitive fields redacted.
 */
export function computeSignalMetrics(digest: DigestCycle): SignalMetrics {
  const { worthy, needed, noise, spam } = digest.counts;
  const totalCount = worthy + needed + noise + spam;
  const filtered = noise + spam;
  const noiseFilteredPct = totalCount > 0 ? Math.round((filtered / totalCount) * 100) : 0;
  // ~1.5 min saved per filtered noise/spam thread + ~1 min saved summarizing each signal thread
  const minutesSaved = Math.max(
    totalCount > 0 ? Math.round(filtered * 1.5 + (worthy + needed) * 1.0) : 0,
    0
  );
  const allItems = [...digest.priorityItems, ...digest.otherNotable, ...digest.carriedOver];
  const totalRedactions = allItems.reduce((sum, item) => sum + (item.redactionCount || 0), 0);
  return { totalCount, noiseFilteredPct, minutesSaved, totalRedactions };
}

/**
 * Generates a concise, read-only follow-up nudge draft for an overdue sent thread.
 */
export function buildFollowUpNudge(item: WaitingOnOtherItem): string {
  const recipientName = item.recipient.split('@')[0].replace(/[._-]+/g, ' ').trim();
  const greeting = recipientName ? `Hi ${recipientName.charAt(0).toUpperCase()}${recipientName.slice(1)},` : 'Hi,';
  return `${greeting} Following up on "${item.subject}" from ${item.daysWaiting} days ago — let me know if you need anything else from my side to move forward.`;
}
