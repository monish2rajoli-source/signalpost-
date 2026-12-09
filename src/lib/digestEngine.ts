import { detectPromptInjection, maskSensitiveData, stripActiveLinks } from './security.ts';
import type {
  AgentConfig,
  ClassificationOverride,
  ClassifiedEmailItem,
  DeadlineEntry,
  DigestCycle,
  EphemeralEmailThread,
  MinimalAgentState,
  NoiseSenderStat,
  SenderFrequencyRecord,
  UrgentAlert,
  WaitingOnOtherItem,
  WeeklyRollup,
} from './types.ts';

function matchesRuleToken(value: string, token: string): boolean {
  const cleanToken = token.trim().toLowerCase();
  if (!cleanToken) return false;
  return value.toLowerCase().includes(cleanToken);
}

/**
 * Enforces user rules, under-flagging policy, prompt injection defense,
 * and sensitive data masking on any classified item (whether from Gemini or fallback).
 */
export function applySecurityAndUserRules(
  rawItem: ClassifiedEmailItem,
  rawThread: EphemeralEmailThread | undefined,
  config: AgentConfig,
  overrides: ClassificationOverride[]
): ClassifiedEmailItem {
  const senderEmail = rawItem.senderEmail.toLowerCase();
  const searchable = `${rawItem.senderName} ${rawItem.senderEmail} ${rawItem.subject} ${rawItem.purpose}`;

  let category = rawItem.category;
  let urgency = rawItem.urgency;
  let remark = rawItem.remark;
  let spamConfidence = rawItem.spamConfidence;
  let isVipMatch = false;
  let promptInjectionDetected = Boolean(rawItem.promptInjectionDetected);

  // 1. Prompt injection & metadata phishing guard (highest priority security rule)
  if (rawThread) {
    const injection = detectPromptInjection(
      rawThread.subject,
      rawThread.bodyText,
      rawThread.attachments.map((a) => a.name)
    );
    if (injection.suspicious) {
      promptInjectionDetected = true;
      category = 'Spam';
      spamConfidence = injection.confidence;
      urgency = injection.confidence === 'High' ? 'high' : 'normal';
      remark = `Suspicious (${injection.confidence}): ${injection.indicators[0]}. Verify sender before trusting.`;
    }
  }

  // 2. Apply user feedback overrides (unless prompt injection triggered)
  if (!promptInjectionDetected) {
    const matchedOverride = overrides.find(
      (o) => matchesRuleToken(senderEmail, o.pattern) || matchesRuleToken(searchable, o.pattern)
    );
    if (matchedOverride) {
      category = matchedOverride.targetCategory;
    }
  }

  // 3. Muted senders always go to Noise (unless prompt injection detected)
  const isMuted = config.mutedSenders.some((m) => matchesRuleToken(senderEmail, m));
  if (isMuted && !promptInjectionDetected) {
    category = 'Noise';
    urgency = 'low';
    remark = 'Muted sender';
  }

  // 4. VIP senders / keywords are always Priority (unless prompt injection detected)
  const isVipSender = config.vipSenders.some((v) => matchesRuleToken(senderEmail, v));
  const isVipKeyword = config.vipKeywords.some((k) => matchesRuleToken(searchable, k));
  if ((isVipSender || isVipKeyword) && !promptInjectionDetected && !isMuted) {
    isVipMatch = true;
    category = 'Worthy';
    if (urgency === 'low' || urgency === 'normal') {
      urgency = 'high';
    }
  }

  // 5. Prefer under-flagging: uncertain Low-confidence Spam without injection -> Needed
  if (category === 'Spam' && !promptInjectionDetected && spamConfidence === 'Low') {
    category = 'Needed';
    spamConfidence = undefined;
    remark = remark || 'Verify sender (moved from low-confidence spam)';
  }

  // 6. Mask sensitive data & neutralize links across every stored text field
  let totalRedactions = rawItem.redactionCount || 0;
  const sanitize = (text: string): string => {
    const noLinks = stripActiveLinks(text);
    const { masked, redactions } = maskSensitiveData(noLinks);
    totalRedactions += redactions.length;
    return masked;
  };

  const sanitizedKeyPoints = rawItem.keyPoints.map(sanitize).slice(0, 5);
  const sanitizedAmounts = rawItem.amountsOrEvents.map(sanitize).slice(0, 5);
  const sanitizedPurpose = sanitize(rawItem.purpose);
  const sanitizedRemark = sanitize(remark);
  const sanitizedSubject = sanitize(rawItem.subject);
  const sanitizedDraft =
    config.replyDraftsEnabled && category === 'Worthy' && rawItem.suggestedReplyDraft
      ? sanitize(rawItem.suggestedReplyDraft)
      : undefined;

  return {
    ...rawItem,
    subject: sanitizedSubject,
    category,
    urgency,
    purpose: sanitizedPurpose,
    keyPoints: sanitizedKeyPoints,
    amountsOrEvents: sanitizedAmounts,
    remark: sanitizedRemark,
    suggestedReplyDraft: sanitizedDraft,
    spamConfidence: category === 'Spam' ? spamConfidence || 'Med' : undefined,
    promptInjectionDetected,
    redactionCount: totalRedactions,
    isVipMatch,
  };
}

/**
 * Computes sent threads awaiting a reply after N days (default 3).
 */
export function extractWaitingOnOthers(
  threads: EphemeralEmailThread[],
  waitingDaysThreshold: number,
  nowMs: number = Date.now()
): WaitingOnOtherItem[] {
  const results: WaitingOnOtherItem[] = [];
  for (const t of threads) {
    if (!t.isSentByUser || t.hasIncomingReplyAfterUserSent) continue;
    const sentMs = Date.parse(t.receivedAt);
    if (Number.isNaN(sentMs)) continue;
    const daysWaiting = Math.floor((nowMs - sentMs) / (1000 * 60 * 60 * 24));
    if (daysWaiting >= waitingDaysThreshold) {
      results.push({
        id: `wait-${t.threadId}`,
        threadId: t.threadId,
        recipient: t.recipients?.[0] || t.senderEmail,
        subject: maskSensitiveData(stripActiveLinks(t.subject)).masked,
        sentAt: t.receivedAt,
        daysWaiting,
        remark: `No reply after ${daysWaiting}d — consider a brief nudge`,
      });
    }
  }
  return results.sort((a, b) => b.daysWaiting - a.daysWaiting);
}

export function formatWindowLabel(config: AgentConfig): string {
  const times = config.preferredTimes.filter(Boolean);
  if (times.length >= 2) {
    return `${times[0]}–${times[1]} ${config.timezone}`;
  }
  if (config.interval === '6h') return `Last 6h (${config.timezone})`;
  if (config.interval === '12h') return `08:00–20:00 ${config.timezone}`;
  return `Last 24h (${config.timezone})`;
}

export interface CompileDigestParams {
  classifiedItems: ClassifiedEmailItem[];
  rawThreads: EphemeralEmailThread[];
  previousState: MinimalAgentState;
  source: 'gmail' | 'imap' | 'otp-imap' | 'imported' | 'sample';
  windowLabel?: string;
  allowReplayForCustomWindow?: boolean;
  now?: Date;
}

export interface CompileDigestOutput {
  digest: DigestCycle;
  nextOpenItems: ClassifiedEmailItem[];
  newUrgentAlerts: UrgentAlert[];
  nextSeenAlertFingerprints: string[];
  nextSeenThreadFingerprints: Record<string, string>;
  nextSenderStats: Record<string, SenderFrequencyRecord>;
}

/**
 * Compiles a single cycle digest following sections (a)–(g) with deduplication,
 * carried-over tracking, deadline sorting, 3+ recurring noise suggestions, and urgent alerts.
 */
export function compileDigestCycle(params: CompileDigestParams): CompileDigestOutput {
  const {
    classifiedItems,
    rawThreads,
    previousState,
    source,
    now = new Date(),
  } = params;
  const config = previousState.config;
  const windowLabel = params.windowLabel || formatWindowLabel(config);
  const nowIso = now.toISOString();

  // Map raw threads by threadId for security scanning
  const threadMap = new Map<string, EphemeralEmailThread>();
  for (const t of rawThreads) {
    threadMap.set(t.threadId, t);
  }

  // Apply security & user rules to every item
  const processed = classifiedItems.map((item) =>
    applySecurityAndUserRules(
      item,
      threadMap.get(item.threadId),
      config,
      previousState.overrides
    )
  );

  // Deduplicate against previous digests unless updated (or user explicitly scanned a custom date range)
  const nextSeenThreadFingerprints: Record<string, string> = {
    ...previousState.seenThreadFingerprints,
  };
  const freshItems: ClassifiedEmailItem[] = [];
  for (const item of processed) {
    const fingerprint = item.updatedFingerprint || `${item.threadId}:${item.receivedAt}`;
    if (
      !params.allowReplayForCustomWindow &&
      previousState.seenThreadFingerprints[item.threadId] === fingerprint
    ) {
      continue;
    }
    nextSeenThreadFingerprints[item.threadId] = fingerprint;
    freshItems.push(item);
  }

  // Update sender frequency stats across cycles (minimal state only)
  const nextSenderStats: Record<string, SenderFrequencyRecord> = {
    ...previousState.senderStats,
  };
  for (const item of freshItems) {
    const key = item.senderEmail.toLowerCase();
    const prev = nextSenderStats[key];
    nextSenderStats[key] = {
      senderEmail: key,
      senderName: item.senderName || prev?.senderName || key,
      totalCount: (prev?.totalCount || 0) + 1,
      noiseCount: (prev?.noiseCount || 0) + (item.category === 'Noise' ? 1 : 0),
      worthyCount: (prev?.worthyCount || 0) + (item.category === 'Worthy' ? 1 : 0),
      lastSubject: item.subject,
      lastSeenAt: item.receivedAt || nowIso,
    };
  }

  const waitingOnOthers = extractWaitingOnOthers(
    rawThreads,
    config.waitingDaysThreshold,
    now.getTime()
  );

  // Carried over: earlier unresolved Priority items (listed once, marked carried)
  const freshThreadIds = new Set(freshItems.map((i) => i.threadId));
  const carriedOver: ClassifiedEmailItem[] = previousState.openItems
    .filter((open) => !open.handled && !freshThreadIds.has(open.threadId))
    .map((open) => ({ ...open, carriedOver: true }));

  // Counts for current cycle
  const counts = {
    worthy: freshItems.filter((i) => i.category === 'Worthy').length,
    needed: freshItems.filter((i) => i.category === 'Needed').length,
    noise: freshItems.filter((i) => i.category === 'Noise').length,
    spam: freshItems.filter((i) => i.category === 'Spam').length,
  };

  // b. Priority: Worthy + high-urgency/critical Needed
  const priorityItems = freshItems.filter(
    (i) =>
      i.category === 'Worthy' ||
      (i.category === 'Needed' && (i.urgency === 'high' || i.urgency === 'critical'))
  );

  // f. Other notable items: non-high-urgency Needed
  const otherNotable = freshItems.filter(
    (i) => i.category === 'Needed' && i.urgency !== 'high' && i.urgency !== 'critical'
  );

  // c. Deadlines: extracted from fresh + carried items, sorted soonest first
  const deadlineSource = [...priorityItems, ...otherNotable, ...carriedOver];
  const deadlines: DeadlineEntry[] = deadlineSource
    .filter((i) => Boolean(i.deadline && i.deadlineIso))
    .map((i) => ({
      id: `dl-${i.id}`,
      itemId: i.id,
      title: i.purpose,
      sender: i.senderName || i.senderEmail,
      dueLabel: i.deadline!,
      dueIso: i.deadlineIso!,
      urgency: i.urgency,
      handled: Boolean(i.handled),
    }))
    .sort((a, b) => Date.parse(a.dueIso) - Date.parse(b.dueIso));

  // g. Noise & Spam: 1–2 examples + mute suggestions for senders repeating 3+ times
  const noiseAndSpam = freshItems.filter(
    (i) => i.category === 'Noise' || i.category === 'Spam'
  );
  const noiseExamples = noiseAndSpam.slice(0, 2).map((i) => ({
    sender: i.senderName || i.senderEmail,
    subject: i.subject,
    category: i.category as 'Noise' | 'Spam',
    confidence: i.spamConfidence,
  }));

  const unsubscribeSuggestions: NoiseSenderStat[] = Object.values(nextSenderStats)
    .filter(
      (s) =>
        s.noiseCount >= 3 &&
        !config.mutedSenders.some((m) => s.senderEmail.includes(m.toLowerCase()))
    )
    .sort((a, b) => b.noiseCount - a.noiseCount)
    .map((s) => ({
      senderEmail: s.senderEmail,
      senderName: s.senderName,
      count: s.noiseCount,
      sampleSubject: s.lastSubject,
      suggestMute: true,
    }));

  // 5. Urgent Alerts: interrupt outside schedule ONLY for security, payment failures,
  // legal/official deadlines within hours, or urgent VIP messages. Deduplicated.
  const seenAlertSet = new Set(previousState.seenAlertFingerprints);
  const newUrgentAlerts: UrgentAlert[] = [];
  for (const item of freshItems) {
    const isUrgentCandidate =
      Boolean(item.urgentReason) ||
      item.promptInjectionDetected ||
      (item.isVipMatch && item.urgency === 'critical');

    if (!isUrgentCandidate) continue;

    const reason =
      item.urgentReason ||
      (item.promptInjectionDetected ? 'security_alert' : 'vip_urgent');
    const alertFingerprint = `${item.threadId}:${reason}`;
    if (seenAlertSet.has(alertFingerprint)) continue;

    seenAlertSet.add(alertFingerprint);
    newUrgentAlerts.push({
      id: `alert-${item.threadId}-${now.getTime()}`,
      threadId: item.threadId,
      fingerprint: alertFingerprint,
      reason,
      title: item.purpose,
      sender: `${item.senderName} (${item.senderEmail})`,
      summary: item.keyPoints[0] || item.subject,
      remark: item.remark,
      createdAt: nowIso,
      acknowledged: false,
    });
  }

  // Empty window check
  const isEmptyWindow = freshItems.length === 0;
  const digest: DigestCycle = {
    id: `digest-${now.getTime()}`,
    createdAt: nowIso,
    windowLabel,
    header: `Emails received ${windowLabel}`,
    emptyLine: isEmptyWindow ? `No new emails ${windowLabel}.` : undefined,
    source,
    counts,
    priorityItems,
    deadlines,
    waitingOnOthers,
    carriedOver,
    otherNotable,
    allItems: freshItems,
    noiseExamples,
    unsubscribeSuggestions,
  };

  // Next open items: carried over unresolved + new priority items
  const nextOpenItems: ClassifiedEmailItem[] = [
    ...priorityItems.filter((i) => !i.handled),
    ...carriedOver.filter((i) => !i.handled),
  ];

  return {
    digest,
    nextOpenItems,
    newUrgentAlerts,
    nextSeenAlertFingerprints: Array.from(seenAlertSet),
    nextSeenThreadFingerprints,
    nextSenderStats,
  };
}

/**
 * Generates the optional weekly rollup from minimal persisted state.
 */
export function buildWeeklyRollup(state: MinimalAgentState): WeeklyRollup {
  const statsList = Object.values(state.senderStats);
  const totalProcessed = statsList.reduce((acc, s) => acc + s.totalCount, 0);

  const topSenders = [...statsList]
    .sort((a, b) => b.totalCount - a.totalCount)
    .slice(0, 6)
    .map((s) => ({
      sender: `${s.senderName} (${s.senderEmail})`,
      count: s.totalCount,
      worthyCount: s.worthyCount,
    }));

  const recurringNoiseSources: NoiseSenderStat[] = statsList
    .filter((s) => s.noiseCount >= 3)
    .sort((a, b) => b.noiseCount - a.noiseCount)
    .map((s) => ({
      senderEmail: s.senderEmail,
      senderName: s.senderName,
      count: s.noiseCount,
      sampleSubject: s.lastSubject,
      suggestMute: !state.config.mutedSenders.some((m) =>
        s.senderEmail.includes(m.toLowerCase())
      ),
    }));

  return {
    generatedAt: new Date().toISOString(),
    periodLabel: 'Last 7 days',
    totalProcessed,
    topSenders,
    openItems: state.openItems.filter((i) => !i.handled),
    recurringNoiseSources,
  };
}

/**
 * Renders a concise plain-text / Markdown digest strictly matching section 4 & 7 style.
 */
export function formatDigestMarkdown(digest: DigestCycle): string {
  if (digest.emptyLine) {
    return digest.emptyLine;
  }

  const lines: string[] = [];
  lines.push(digest.header);
  lines.push(
    `Counts: Worthy ${digest.counts.worthy} | Needed ${digest.counts.needed} | Noise ${digest.counts.noise} | Spam ${digest.counts.spam}`
  );

  if (digest.priorityItems.length > 0) {
    lines.push('');
    lines.push('PRIORITY');
    for (const item of digest.priorityItems) {
      lines.push(`- ${item.senderName} (${item.senderContext}) — ${item.purpose}`);
      for (const pt of item.keyPoints) {
        lines.push(`  • ${pt}`);
      }
      if (item.attachments.length > 0) {
        lines.push(
          `  • Attachments: ${item.attachments.map((a) => `${a.name} (${a.mimeType})`).join(', ')}`
        );
      }
      lines.push(`  • Remark: ${item.remark}`);
      if (item.suggestedReplyDraft) {
        lines.push(`  • Draft (never sent): "${item.suggestedReplyDraft}"`);
      }
    }
  }

  if (digest.deadlines.length > 0) {
    lines.push('');
    lines.push('DEADLINES');
    for (const dl of digest.deadlines) {
      lines.push(`- ${dl.dueLabel}: ${dl.title} (${dl.sender})`);
    }
  }

  if (digest.waitingOnOthers.length > 0) {
    lines.push('');
    lines.push('WAITING ON OTHERS');
    for (const w of digest.waitingOnOthers) {
      lines.push(`- ${w.recipient} — ${w.subject} (${w.daysWaiting}d)`);
    }
  }

  if (digest.carriedOver.length > 0) {
    lines.push('');
    lines.push('CARRIED OVER');
    for (const c of digest.carriedOver) {
      lines.push(`- [carried] ${c.senderName} — ${c.purpose} (${c.remark})`);
    }
  }

  if (digest.otherNotable.length > 0) {
    lines.push('');
    lines.push('OTHER NOTABLE');
    for (const o of digest.otherNotable) {
      lines.push(`- ${o.senderName} — ${o.purpose}. ${o.remark}`);
    }
  }

  lines.push('');
  lines.push(
    `NOISE & SPAM: ${digest.counts.noise} noise, ${digest.counts.spam} spam`
  );
  for (const ex of digest.noiseExamples) {
    const conf = ex.confidence ? ` [${ex.confidence}]` : '';
    lines.push(`- ${ex.category}${conf}: ${ex.sender} — ${ex.subject}`);
  }
  for (const sug of digest.unsubscribeSuggestions) {
    lines.push(`- Suggest mute/unsubscribe: ${sug.senderEmail} (${sug.count} emails)`);
  }

  return lines.join('\n');
}
