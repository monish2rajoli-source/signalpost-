import { buildWeeklyRollup, formatDigestMarkdown } from './digestEngine';
import type {
  DeliveryChannel,
  DigestInterval,
  EmailCategory,
  MinimalAgentState,
} from './types';

export interface CommandExecutionResult {
  handledLocally: boolean;
  nextState: MinimalAgentState;
  replyText: string;
  actionSummary?: string;
}

function normalizeCategory(raw: string): EmailCategory | null {
  const lower = raw.trim().toLowerCase();
  if (lower.startsWith('worth') || lower === 'priority' || lower === 'actionable') {
    return 'Worthy';
  }
  if (lower.startsWith('need') || lower.startsWith('info')) {
    return 'Needed';
  }
  if (lower.startsWith('nois') || lower === 'newsletter' || lower === 'promo') {
    return 'Noise';
  }
  if (lower.startsWith('spam') || lower.startsWith('suspicious') || lower.startsWith('phish')) {
    return 'Spam';
  }
  return null;
}

/**
 * Deterministic chat command executor for all Section 6 user commands:
 * pause / resume, change interval, change channel, add/remove VIP, mute sender,
 * mark handled, show last digest, weekly summary, and misclassification feedback.
 */
export function executeUserCommand(
  rawInput: string,
  state: MinimalAgentState
): CommandExecutionResult {
  const text = rawInput.trim();
  const lower = text.toLowerCase();

  if (!text) {
    return {
      handledLocally: true,
      nextState: state,
      replyText: 'Enter a command (e.g., pause, resume, add vip, mute, mark handled, weekly summary).',
    };
  }

  // 1. pause
  if (/^pause(?:\s+agent|\s+monitoring)?$/i.test(text)) {
    return {
      handledLocally: true,
      nextState: {
        ...state,
        config: { ...state.config, paused: true },
      },
      replyText: 'Monitoring paused. Scheduled digests and polling are halted until you send "resume".',
      actionSummary: 'Paused agent',
    };
  }

  // 2. resume
  if (/^resume(?:\s+agent|\s+monitoring)?$/i.test(text)) {
    return {
      handledLocally: true,
      nextState: {
        ...state,
        config: { ...state.config, paused: false },
      },
      replyText: `Monitoring resumed on ${state.config.interval} interval (${state.config.timezone}).`,
      actionSummary: 'Resumed agent',
    };
  }

  // 3. change interval (6h / 12h / 24h)
  const intervalMatch = text.match(/(?:change\s+interval|set\s+interval|interval)\s+(?:to\s+)?(6h|12h|24h)/i);
  if (intervalMatch) {
    const nextInterval = intervalMatch[1].toLowerCase() as DigestInterval;
    return {
      handledLocally: true,
      nextState: {
        ...state,
        config: { ...state.config, interval: nextInterval },
      },
      replyText: `Digest interval updated to ${nextInterval}.`,
      actionSummary: `Interval → ${nextInterval}`,
    };
  }

  // 4. change channel
  const channelMatch = text.match(
    /(?:change\s+channel|set\s+channel|channel)\s+(?:to\s+)?(in-app|in app|email|slack|teams|push)/i
  );
  if (channelMatch) {
    const rawChan = channelMatch[1].toLowerCase();
    const mapped: DeliveryChannel =
      rawChan === 'in app' ? 'in-app' : rawChan === 'teams' ? 'slack' : (rawChan as DeliveryChannel);
    return {
      handledLocally: true,
      nextState: {
        ...state,
        config: { ...state.config, channel: mapped },
      },
      replyText: `Delivery channel updated to ${mapped === 'slack' ? 'Slack/Teams' : mapped}.`,
      actionSummary: `Channel → ${mapped}`,
    };
  }

  // 5. add vip <sender or keyword>
  const addVipMatch = text.match(/^add\s+vip\s+(.+)$/i);
  if (addVipMatch) {
    const token = addVipMatch[1].trim();
    const isEmailOrDomain = token.includes('@') || token.includes('.');
    const listKey = isEmailOrDomain ? 'vipSenders' : 'vipKeywords';
    const existing = state.config[listKey];
    if (existing.some((v) => v.toLowerCase() === token.toLowerCase())) {
      return {
        handledLocally: true,
        nextState: state,
        replyText: `"${token}" is already in VIP ${isEmailOrDomain ? 'senders' : 'keywords'}.`,
      };
    }
    return {
      handledLocally: true,
      nextState: {
        ...state,
        config: {
          ...state.config,
          [listKey]: [...existing, token],
        },
      },
      replyText: `Added "${token}" to VIP ${isEmailOrDomain ? 'senders' : 'keywords'}. Matching threads will always be prioritized.`,
      actionSummary: `VIP added: ${token}`,
    };
  }

  // 6. remove vip <sender or keyword>
  const removeVipMatch = text.match(/^remove\s+vip\s+(.+)$/i);
  if (removeVipMatch) {
    const token = removeVipMatch[1].trim().toLowerCase();
    const nextSenders = state.config.vipSenders.filter((v) => v.toLowerCase() !== token);
    const nextKeywords = state.config.vipKeywords.filter((v) => v.toLowerCase() !== token);
    const removed =
      nextSenders.length !== state.config.vipSenders.length ||
      nextKeywords.length !== state.config.vipKeywords.length;
    if (!removed) {
      return {
        handledLocally: true,
        nextState: state,
        replyText: `No VIP rule matched "${removeVipMatch[1].trim()}".`,
      };
    }
    return {
      handledLocally: true,
      nextState: {
        ...state,
        config: {
          ...state.config,
          vipSenders: nextSenders,
          vipKeywords: nextKeywords,
        },
      },
      replyText: `Removed "${removeVipMatch[1].trim()}" from VIP rules.`,
      actionSummary: `VIP removed: ${removeVipMatch[1].trim()}`,
    };
  }

  // 7. mute sender
  const muteMatch = text.match(/^mute(?:\s+sender)?\s+(.+)$/i);
  if (muteMatch) {
    const sender = muteMatch[1].trim().toLowerCase();
    if (state.config.mutedSenders.some((m) => m.toLowerCase() === sender)) {
      return {
        handledLocally: true,
        nextState: state,
        replyText: `"${sender}" is already muted.`,
      };
    }
    return {
      handledLocally: true,
      nextState: {
        ...state,
        config: {
          ...state.config,
          mutedSenders: [...state.config.mutedSenders, sender],
        },
      },
      replyText: `Muted "${sender}". Future emails from this sender will always route to Noise.`,
      actionSummary: `Muted: ${sender}`,
    };
  }

  // 8. unmute sender
  const unmuteMatch = text.match(/^unmute(?:\s+sender)?\s+(.+)$/i);
  if (unmuteMatch) {
    const sender = unmuteMatch[1].trim().toLowerCase();
    const nextMuted = state.config.mutedSenders.filter((m) => m.toLowerCase() !== sender);
    return {
      handledLocally: true,
      nextState: {
        ...state,
        config: { ...state.config, mutedSenders: nextMuted },
      },
      replyText: `Unmuted "${sender}".`,
      actionSummary: `Unmuted: ${sender}`,
    };
  }

  // 9. mark handled <item>
  const handledMatch = text.match(/^mark\s+handled\s+(.+)$/i);
  if (handledMatch) {
    const query = handledMatch[1].trim().replace(/^#/, '').toLowerCase();
    const open = state.openItems.filter((i) => !i.handled);
    let target = open.find(
      (i) =>
        i.id.toLowerCase() === query ||
        i.senderName.toLowerCase().includes(query) ||
        i.senderEmail.toLowerCase().includes(query) ||
        i.purpose.toLowerCase().includes(query) ||
        i.subject.toLowerCase().includes(query)
    );

    // Support numeric index e.g. "mark handled 1"
    if (!target && /^\d+$/.test(query)) {
      const idx = Number.parseInt(query, 10) - 1;
      if (idx >= 0 && idx < open.length) {
        target = open[idx];
      }
    }

    if (!target) {
      return {
        handledLocally: true,
        nextState: state,
        replyText: `No open item matched "${handledMatch[1].trim()}".`,
      };
    }

    const handledAt = new Date().toISOString();
    const nextOpenItems = state.openItems.map((i) =>
      i.id === target!.id ? { ...i, handled: true, handledAt } : i
    );
    const nextDigests = state.digests.map((d) => ({
      ...d,
      priorityItems: d.priorityItems.map((i) =>
        i.id === target!.id ? { ...i, handled: true, handledAt } : i
      ),
      carriedOver: d.carriedOver.map((i) =>
        i.id === target!.id ? { ...i, handled: true, handledAt } : i
      ),
      deadlines: d.deadlines.map((dl) =>
        dl.itemId === target!.id ? { ...dl, handled: true } : dl
      ),
    }));

    return {
      handledLocally: true,
      nextState: {
        ...state,
        openItems: nextOpenItems,
        digests: nextDigests,
      },
      replyText: `Marked handled: "${target.purpose}" (${target.senderName}). It will not carry over to future digests.`,
      actionSummary: `Handled: ${target.senderName}`,
    };
  }

  // 10. show last digest
  if (/^(?:show\s+)?last\s+digest$/i.test(text)) {
    const latest = state.digests[0];
    if (!latest) {
      return {
        handledLocally: true,
        nextState: state,
        replyText: 'No digest recorded yet. Run a digest cycle to generate one.',
      };
    }
    return {
      handledLocally: true,
      nextState: state,
      replyText: formatDigestMarkdown(latest),
      actionSummary: `Displayed digest (${latest.windowLabel})`,
    };
  }

  // 11. weekly summary
  if (/^(?:show\s+)?weekly\s+(?:summary|rollup)$/i.test(text)) {
    const rollup = buildWeeklyRollup(state);
    const lines = [
      `Weekly Rollup (${rollup.periodLabel}) — ${rollup.totalProcessed} threads processed`,
      `• Top senders: ${
        rollup.topSenders.length > 0
          ? rollup.topSenders.slice(0, 3).map((s) => `${s.sender} (${s.count})`).join('; ')
          : 'None yet'
      }`,
      `• Items still open: ${rollup.openItems.length}`,
      `• Recurring noise (3+): ${
        rollup.recurringNoiseSources.length > 0
          ? rollup.recurringNoiseSources.map((n) => `${n.senderEmail} (${n.count})`).join(', ')
          : 'None'
      }`,
    ];
    return {
      handledLocally: true,
      nextState: state,
      replyText: lines.join('\n'),
      actionSummary: 'Generated weekly summary',
    };
  }

  // 12. Misclassification feedback learning
  // e.g. "misclassified billing@acme.com -> worthy" or "billing@acme.com should be needed"
  const feedbackMatch =
    text.match(/^misclassified\s+(.+?)\s*(?:->|to|as|should\s+be)\s+(worthy|needed|noise|spam|priority|actionable|informational)$/i) ||
    text.match(/^(.+?)\s+(?:was\s+misclassified.*?)?should\s+be\s+(worthy|needed|noise|spam|priority|actionable|informational)$/i);

  if (feedbackMatch) {
    const pattern = feedbackMatch[1].trim().replace(/^["']|["']$/g, '');
    const targetCategory = normalizeCategory(feedbackMatch[2]);
    if (pattern && targetCategory) {
      const override = {
        id: `ovr-${Date.now()}`,
        pattern,
        targetCategory,
        reason: 'User feedback correction',
        createdAt: new Date().toISOString(),
      };
      const filtered = state.overrides.filter(
        (o) => o.pattern.toLowerCase() !== pattern.toLowerCase()
      );
      return {
        handledLocally: true,
        nextState: {
          ...state,
          overrides: [override, ...filtered],
        },
        replyText: `Learned rule: future emails matching "${pattern}" will classify as ${targetCategory}.`,
        actionSummary: `Rule learned: ${pattern} → ${targetCategory}`,
      };
    }
  }

  // Not matched locally -> let server Gemini command interpreter handle natural phrasing
  if (lower.length > 0) {
    return {
      handledLocally: false,
      nextState: state,
      replyText: '',
    };
  }

  return {
    handledLocally: true,
    nextState: state,
    replyText: 'Command not recognized.',
  };
}
