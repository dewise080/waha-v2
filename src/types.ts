// ---------------------------------------------------------------------------
// Config types — mirrors cfg.channels["waha-v2"] in OpenClaw config file
// ---------------------------------------------------------------------------

/**
 * Typing indicator and message-chunking config for the WAHA v2 channel.
 * All fields are optional; defaults produce natural human-like behaviour.
 */
export type WahaV2TypingConfig = {
  /** Show "typing…" indicator while the agent composes a reply. Default: true */
  enabled?: boolean;
  /** Split long replies into multiple messages at paragraph breaks. Default: true */
  chunking?: boolean;
  /**
   * Simulated typing speed in characters per second, used to compute
   * the per-chunk delay: delay = clamp(length / charsPerSecond * 1000, min, max).
   * Default: 25 (≈ 5 words/s).
   */
  charsPerSecond?: number;
  /** Maximum characters per message chunk before splitting further. Default: 1500 */
  maxChunkLength?: number;
};

export type WahaV2LabelRule = {
  /** Label name or ID to match (case-insensitive for name). */
  match: string;
  /** Instruction injected into BodyForAgent when the rule matches. */
  instruction: string;
  /** Match by label `name` (default) or `id`. */
  by?: "name" | "id";
};

export type WahaV2LabelRoutingConfig = {
  /** Enables label-based instruction injection for inbound messages. */
  enabled?: boolean;
  /** Fallback instruction when no label rule matches. */
  defaultInstruction?: string;
  /** Ordered list of matching rules; first match wins. */
  rules?: WahaV2LabelRule[];
  /** Cache TTL (seconds) for chat label lookups. Default: 120. */
  cacheTtlSec?: number;
  /** Auto-assign personal label when message appears non-business. */
  autoAssignPersonal?: boolean;
  /** Target label name or id used for non-business auto-assignment. Default: "personal". */
  personalLabel?: string;
  /** Labels that pause bot replies while present on the chat. */
  pauseLabels?: string[];
};

/**
 * Per-group action enable/disable flags for the WAHA v2 channel.
 * Each key controls a category of agent actions; defaults to `true` (enabled).
 */
export type WahaV2ActionConfig = {
  /** start/stop/QR/logout session management actions. */
  sessionManagement?: boolean;
  /** Message-level actions: react, seen, location, contact, forward, star, edit, delete, pin. */
  messaging?: boolean;
  /** Chat list/history/archive/delete actions. */
  chats?: boolean;
  /** Contact lookup/block/unblock actions. */
  contacts?: boolean;
  /** Group create/manage/participant/admin actions. */
  groups?: boolean;
  /** WhatsApp Status (Stories) send/delete actions. */
  status?: boolean;
  /** WhatsApp Channels (Newsletters) actions. */
  waChannels?: boolean;
};

export type WahaV2AccountConfig = {
  enabled?: boolean;
  name?: string;
  baseUrl?: string;
  apiKey?: string;
  session?: string;
  /**
   * Full public URL that WAHA should POST inbound events to.
   * Example: "https://your-openclaw-host/webhooks/waha-v2"
   * If set, the gateway registers it with the WAHA session on startup.
   */
  webhookUrl?: string;
  dmPolicy?: string;
  groupPolicy?: string;
  debounceMs?: number;
  allowFrom?: string[];
  allowGroups?: string[];
  /** Pause the bot for a chat when the WhatsApp owner sends any message in it. */
  pauseOnOwnerMessage?: boolean;
  /** Owner-authored message texts that pause the bot immediately, e.g. ["//"]. */
  ownerPauseWords?: string[];
  /** Owner-authored message texts that resume a manually paused chat, e.g. ["///"]. */
  ownerResumeWords?: string[];
  actions?: WahaV2ActionConfig;
  typing?: WahaV2TypingConfig;
  labelRouting?: WahaV2LabelRoutingConfig;
};

export type WahaV2RootConfig = WahaV2AccountConfig & {
  accounts?: Record<string, WahaV2AccountConfig>;
};

export const WAHA_V2_CHANNEL_ID = "waha-v2" as const;
export const WAHA_V2_DEFAULT_ACCOUNT_ID = "default" as const;
/**
 * Base path for inbound WAHA webhooks.
 * Per-account paths are: `${WAHA_V2_WEBHOOK_BASE}/${accountId}`
 * e.g. /webhooks/waha-v2/personal, /webhooks/waha-v2/business
 */
export const WAHA_V2_WEBHOOK_BASE = "/webhooks/waha-v2" as const;
/** @deprecated Use WAHA_V2_WEBHOOK_BASE */
export const WAHA_V2_WEBHOOK_PATH = WAHA_V2_WEBHOOK_BASE;

// ---------------------------------------------------------------------------
// Resolved account — what the channel plugin operates on at runtime
// ---------------------------------------------------------------------------

export type ResolvedWahaV2Account = {
  accountId: string;
  name?: string;
  baseUrl: string;
  apiKey: string;
  session: string;
  /** Full public URL for WAHA to POST inbound events to. Optional — user must set this. */
  webhookUrl?: string;
  enabled: boolean;
  dmPolicy?: string;
  groupPolicy?: string;
  debounceMs?: number;
  allowFrom?: string[];
  allowGroups?: string[];
  pauseOnOwnerMessage?: boolean;
  ownerPauseWords?: string[];
  ownerResumeWords?: string[];
  typing?: WahaV2TypingConfig;
  labelRouting?: WahaV2LabelRoutingConfig;
};

// ---------------------------------------------------------------------------
// WAHA webhook event payload — structure common across WEBJS / NOWEB / GOWS
// ---------------------------------------------------------------------------

export type WahaV2MediaInfo = {
  url?: string;
  mimetype?: string;
  filename?: string;
  /** Base64-encoded data (some engines embed it directly). */
  data?: string;
};

export type WahaV2WebhookPayload = {
  id?: string;
  from?: string;
  to?: string;
  body?: string;
  type?: string;
  fromMe?: boolean;
  isGroupMsg?: boolean;
  hasMedia?: boolean;
  /** Can be a plain string or WEBJS-style `{ _serialized: "..." }` object. */
  chatId?: string | { _serialized?: string };
  timestamp?: number;
  /** Present when type is image / video / audio / document / ptt. */
  media?: WahaV2MediaInfo;
  /** Some engines embed media info under _data. */
  _data?: { media?: WahaV2MediaInfo; body?: string } & Record<string, unknown>;
};

export type WahaV2WebhookEvent = {
  event: string;
  session: string;
  payload?: WahaV2WebhookPayload;
};

// ---------------------------------------------------------------------------
// Typed API responses (replaces waha-node's pervasive `any`)
// ---------------------------------------------------------------------------

export type WahaV2MessageResult = {
  id?: string;
  _serialized?: string;
};

export type WahaV2SessionInfo = {
  name?: string;
  status?: string;
};

export type WahaV2ProbeResult = {
  ok: boolean;
  status?: string;
  error?: string;
};
