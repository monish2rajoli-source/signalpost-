export type DigestInterval = '6h' | '12h' | '24h';

export type DeliveryChannel = 'in-app' | 'email' | 'slack' | 'push';

export type EmailCategory = 'Worthy' | 'Needed' | 'Noise' | 'Spam';

export type ConfidenceLevel = 'Low' | 'Med' | 'High';

export type UrgencyLevel = 'critical' | 'high' | 'normal' | 'low';

export type UrgentReason =
  | 'security_alert'
  | 'payment_failure'
  | 'legal_deadline'
  | 'vip_urgent';

export interface EmailAttachmentMeta {
  name: string;
  mimeType: string;
  sizeBytes?: number;
}

/**
 * Ephemeral input for a single grouped thread during the active cycle only.
 * Full bodies are discarded immediately after classification and NEVER persisted.
 */
export interface EphemeralEmailThread {
  threadId: string;
  subject: string;
  senderName: string;
  senderEmail: string;
  recipients?: string[];
  receivedAt: string; // ISO string
  messageCount: number;
  snippet: string;
  bodyText: string; // Ephemeral only
  isSentByUser?: boolean;
  isUnread?: boolean;
  lastReplyAt?: string;
  hasIncomingReplyAfterUserSent?: boolean;
  languageHint?: string;
  attachments: EmailAttachmentMeta[];
}

export interface AgentConfig {
  setupCompleted: boolean;
  paused: boolean;
  interval: DigestInterval;
  preferredTimes: string[]; // e.g., ['08:00', '20:00']
  timezone: string; // e.g., 'IST', 'UTC', 'America/Los_Angeles'
  channel: DeliveryChannel;
  vipSenders: string[];
  vipKeywords: string[];
  mutedSenders: string[];
  replyDraftsEnabled: boolean;
  weeklyRollupEnabled: boolean;
  waitingDaysThreshold: number; // Default 3
  outputLanguage: string; // Default 'English'
  webhookUrl: string; // Optional Slack / Teams incoming webhook
  webhookProvider: 'slack' | 'teams' | 'none';
}

export interface ClassificationOverride {
  id: string;
  pattern: string; // sender email, domain, or keyword
  targetCategory: EmailCategory;
  reason: string;
  createdAt: string;
}

export interface ClassifiedEmailItem {
  id: string;
  threadId: string;
  senderName: string;
  senderEmail: string;
  senderContext: string;
  subject: string;
  receivedAt: string;
  category: EmailCategory;
  urgency: UrgencyLevel;
  purpose: string;
  keyPoints: string[];
  deadline?: string; // ISO date or human string
  deadlineIso?: string; // Sortable ISO timestamp if parsed
  amountsOrEvents: string[];
  attachments: EmailAttachmentMeta[];
  remark: string;
  suggestedReplyDraft?: string;
  spamConfidence?: ConfidenceLevel;
  promptInjectionDetected?: boolean;
  redactionCount: number;
  isVipMatch?: boolean;
  isUnread?: boolean;
  carriedOver?: boolean;
  handled?: boolean;
  handledAt?: string;
  sourceLanguage?: string;
  urgentReason?: UrgentReason;
  updatedFingerprint?: string;
}

export interface WaitingOnOtherItem {
  id: string;
  threadId: string;
  recipient: string;
  subject: string;
  sentAt: string;
  daysWaiting: number;
  remark: string;
}

export interface DeadlineEntry {
  id: string;
  itemId: string;
  title: string;
  sender: string;
  dueLabel: string;
  dueIso: string;
  urgency: UrgencyLevel;
  handled: boolean;
}

export interface NoiseSenderStat {
  senderEmail: string;
  senderName: string;
  count: number;
  sampleSubject: string;
  suggestMute: boolean;
}

export interface DigestCounts {
  worthy: number;
  needed: number;
  noise: number;
  spam: number;
}

export interface DigestCycle {
  id: string;
  createdAt: string;
  windowLabel: string; // e.g. "08:00–20:00 IST"
  header: string; // e.g. "Emails received 08:00–20:00 IST"
  emptyLine?: string; // e.g. "No new emails 08:00–20:00 IST."
  source: 'gmail' | 'imap' | 'otp-imap' | 'imported' | 'sample';
  counts: DigestCounts;
  priorityItems: ClassifiedEmailItem[];
  deadlines: DeadlineEntry[];
  waitingOnOthers: WaitingOnOtherItem[];
  carriedOver: ClassifiedEmailItem[];
  otherNotable: ClassifiedEmailItem[];
  allItems?: ClassifiedEmailItem[];
  noiseExamples: { sender: string; subject: string; category: 'Noise' | 'Spam'; confidence?: ConfidenceLevel }[];
  unsubscribeSuggestions: NoiseSenderStat[];
}

export interface UrgentAlert {
  id: string;
  threadId: string;
  fingerprint: string;
  reason: UrgentReason;
  title: string;
  sender: string;
  summary: string;
  remark: string;
  createdAt: string;
  acknowledged: boolean;
}

export interface WeeklyRollup {
  generatedAt: string;
  periodLabel: string;
  totalProcessed: number;
  topSenders: { sender: string; count: number; worthyCount: number }[];
  openItems: ClassifiedEmailItem[];
  recurringNoiseSources: NoiseSenderStat[];
}

export interface ChatCommandMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  timestamp: string;
  actionSummary?: string;
}

export interface SenderFrequencyRecord {
  senderEmail: string;
  senderName: string;
  totalCount: number;
  noiseCount: number;
  worthyCount: number;
  lastSubject: string;
  lastSeenAt: string;
}

/**
 * Minimal persisted state only. Full email bodies are NEVER stored here.
 */
export interface MinimalAgentState {
  config: AgentConfig;
  digests: DigestCycle[];
  openItems: ClassifiedEmailItem[];
  urgentAlerts: UrgentAlert[];
  seenAlertFingerprints: string[];
  seenThreadFingerprints: Record<string, string>; // threadId -> updatedFingerprint
  overrides: ClassificationOverride[];
  senderStats: Record<string, SenderFrequencyRecord>;
  chatHistory: ChatCommandMessage[];
  lastCycleAt: string | null;
  authErrorNotified: boolean;
}
