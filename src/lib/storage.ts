import { createInitialAgentState } from './demoData';
import type { MinimalAgentState } from './types';

const STORAGE_KEY = 'signalpost_minimal_state_v1';

/**
 * Loads minimal persisted state (digest history, open items, VIP/mute rules, overrides, setup).
 * Full email bodies are never stored.
 */
export function loadMinimalState(): MinimalAgentState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialAgentState();
    const parsed = JSON.parse(raw) as Partial<MinimalAgentState>;
    const fallback = createInitialAgentState();
    return {
      ...fallback,
      ...parsed,
      config: {
        ...fallback.config,
        ...(parsed.config || {}),
      },
      digests: Array.isArray(parsed.digests) ? parsed.digests.slice(0, 25) : [],
      openItems: Array.isArray(parsed.openItems) ? parsed.openItems : fallback.openItems,
      urgentAlerts: Array.isArray(parsed.urgentAlerts) ? parsed.urgentAlerts.slice(0, 50) : [],
      seenAlertFingerprints: Array.isArray(parsed.seenAlertFingerprints)
        ? parsed.seenAlertFingerprints.slice(-200)
        : [],
      seenThreadFingerprints: parsed.seenThreadFingerprints || {},
      overrides: Array.isArray(parsed.overrides) ? parsed.overrides : [],
      senderStats: parsed.senderStats || fallback.senderStats,
      chatHistory: Array.isArray(parsed.chatHistory) && parsed.chatHistory.length > 0
        ? parsed.chatHistory.slice(-60)
        : fallback.chatHistory,
      lastCycleAt: parsed.lastCycleAt || null,
      authErrorNotified: Boolean(parsed.authErrorNotified),
    };
  } catch {
    return createInitialAgentState();
  }
}

export function saveMinimalState(state: MinimalAgentState): void {
  try {
    const bounded: MinimalAgentState = {
      ...state,
      digests: state.digests.slice(0, 25),
      urgentAlerts: state.urgentAlerts.slice(0, 50),
      seenAlertFingerprints: state.seenAlertFingerprints.slice(-200),
      chatHistory: state.chatHistory.slice(-60),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bounded));
  } catch {
    // Storage quota exceeded or unavailable; keep in-memory state active
  }
}

export function resetMinimalState(): MinimalAgentState {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return createInitialAgentState();
}
