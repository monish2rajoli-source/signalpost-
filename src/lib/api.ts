import type {
  AgentConfig,
  ClassificationOverride,
  ClassifiedEmailItem,
  EphemeralEmailThread,
} from './types';
import {
  fetchGmailThreadsDirect,
  type GmailDateWindow,
  type GmailFetchError,
} from './gmailClient';

export type { GmailDateWindow, GmailFetchError };

export async function fetchGmailThreads(
  accessToken: string,
  intervalHours: number,
  waitingDaysThreshold: number,
  dateWindow?: GmailDateWindow
): Promise<EphemeralEmailThread[]> {
  return fetchGmailThreadsDirect(accessToken, intervalHours, waitingDaysThreshold, dateWindow);
}

export async function analyzeThreadsWithGemini(
  threads: EphemeralEmailThread[],
  config: AgentConfig,
  overrides: ClassificationOverride[]
): Promise<ClassifiedEmailItem[]> {
  const res = await fetch('/api/agent/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ threads, config, overrides }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    items?: ClassifiedEmailItem[];
    error?: string;
    message?: string;
  };

  if (!res.ok) {
    throw new Error(data.message || `Failed to analyze threads (HTTP ${res.status}).`);
  }

  return data.items || [];
}

export async function interpretNaturalCommand(
  message: string,
  contextSummary: string
): Promise<{ canonicalCommand: string; reply: string }> {
  const res = await fetch('/api/agent/command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, contextSummary }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    canonicalCommand?: string;
    reply?: string;
    message?: string;
  };

  if (!res.ok) {
    throw new Error(data.message || 'Could not interpret command.');
  }

  return {
    canonicalCommand: data.canonicalCommand || '',
    reply: data.reply || 'Acknowledged.',
  };
}

export async function dispatchWebhookDigest(
  webhookUrl: string,
  title: string,
  text: string
): Promise<{ ok: boolean; provider: 'slack' | 'teams' }> {
  const res = await fetch('/api/webhook/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ webhookUrl, title, text }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    provider?: 'slack' | 'teams';
    message?: string;
  };

  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Webhook delivery failed.');
  }

  return { ok: true, provider: data.provider || 'slack' };
}

export async function askYourInbox(
  question: string,
  emails: Array<{
    id: string;
    senderName: string;
    senderEmail: string;
    subject: string;
    dateLabel: string;
    category: string;
    priority: string;
    aiSummary: string;
    bodyExcerpt: string;
    deadlineLabel?: string;
  }>,
  history: Array<{ role: 'user' | 'assistant'; text: string }>
): Promise<{ answer: string; sourceEmailIds: string[]; provider: string }> {
  const res = await fetch('/api/inbox/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, emails, history }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    answer?: string;
    sourceEmailIds?: string[];
    provider?: string;
    message?: string;
  };

  if (!res.ok) {
    throw new Error(data.message || `Ask Your Inbox failed (HTTP ${res.status}).`);
  }

  return {
    answer: data.answer || '',
    sourceEmailIds: data.sourceEmailIds || [],
    provider: data.provider || 'gemini',
  };
}

