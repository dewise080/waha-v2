import { buildChannelConfigSchema } from "openclaw/plugin-sdk";
import { z } from "zod";

const allowFromEntry = z.union([z.string(), z.number()]);

/**
 * Typing indicator and message-chunking config exposed to the control UI.
 */
const WahaV2TypingConfigSchema = z
  .object({
    enabled: z.boolean().optional(),
    chunking: z.boolean().optional(),
    charsPerSecond: z.number().int().positive().optional(),
    maxChunkLength: z.number().int().positive().optional(),
  })
  .optional();

const WahaV2LabelRuleSchema = z.object({
  match: z.string(),
  instruction: z.string(),
  by: z.enum(["name", "id"]).optional(),
});

const WahaV2LabelRoutingConfigSchema = z
  .object({
    enabled: z.boolean().optional(),
    defaultInstruction: z.string().optional(),
    rules: z.array(WahaV2LabelRuleSchema).optional(),
    cacheTtlSec: z.number().int().positive().optional(),
    autoAssignPersonal: z.boolean().optional(),
    personalLabel: z.string().optional(),
    pauseLabels: z.array(z.string()).optional(),
  })
  .optional();

/**
 * Per-group action enable/disable flags exposed to the control UI.
 * Each field defaults to `true` (enabled) when omitted.
 */
const WahaV2ActionConfigSchema = z
  .object({
    sessionManagement: z.boolean().optional(),
    messaging: z.boolean().optional(),
    chats: z.boolean().optional(),
    contacts: z.boolean().optional(),
    groups: z.boolean().optional(),
    status: z.boolean().optional(),
    waChannels: z.boolean().optional(),
  })
  .optional();

/**
 * Config schema for a single WAHA account (root or nested under accounts.*).
 */
const WahaV2AccountSchema = z.object({
  /** Whether this account is enabled. */
  enabled: z.boolean().optional(),

  /** Friendly display name for this account. */
  name: z.string().optional(),

  /** Base URL of the WAHA HTTP API instance. */
  baseUrl: z.string().optional(),

  /** API key for authenticating with WAHA. */
  apiKey: z.string().optional(),

  /** WAHA session name to use (defaults to "default"). */
  session: z.string().optional(),

  /**
   * Public URL WAHA will POST inbound messages to.
   * Example: https://your-openclaw-host/webhooks/waha-v2
   * The gateway appends /{accountId} automatically.
   */
  webhookUrl: z.string().optional(),

  /** DM access policy. */
  dmPolicy: z.enum(["allow", "deny"]).optional(),

  /** Group access policy. */
  groupPolicy: z.enum(["allow", "deny", "allowlist"]).optional(),

  /** Debounce inbound bursts per chat before dispatching to the agent. */
  debounceMs: z.number().int().min(0).optional(),

  /** Allowlist of group JIDs allowed when groupPolicy=allowlist (e.g. 1203...@g.us). */
  allowGroups: z.array(allowFromEntry).optional(),

  /** Allowlist of WhatsApp JIDs allowed to message this account (e.g. 15550001234@c.us). */
  allowFrom: z.array(allowFromEntry).optional(),

  /** Pause the bot whenever the WhatsApp owner sends any message in the chat. */
  pauseOnOwnerMessage: z.boolean().optional(),

  /** Owner-authored message texts that pause the bot immediately, e.g. ["//"]. */
  ownerPauseWords: z.array(z.string()).optional(),

  /** Owner-authored message texts that resume a manually paused chat, e.g. ["///"]. */
  ownerResumeWords: z.array(z.string()).optional(),

  /**
   * Action group enable/disable flags.
   * Controls which categories of agent actions are available for this account.
   */
  actions: WahaV2ActionConfigSchema,

  /** Typing indicator and message-chunking behaviour. */
  typing: WahaV2TypingConfigSchema,

  /** Label-based inbound instruction routing. */
  labelRouting: WahaV2LabelRoutingConfigSchema,
});

/**
 * Full channels.waha-v2 config schema.
 * Top-level fields are the default account; additional accounts live under `accounts`.
 */
export const WahaV2ConfigSchema = WahaV2AccountSchema.extend({
  /** Additional named accounts — each key is an accountId. */
  accounts: z.record(z.string(), WahaV2AccountSchema).optional(),
});

export type WahaV2Config = z.infer<typeof WahaV2ConfigSchema>;

/**
 * Channel config schema exposed to the control UI.
 * `buildChannelConfigSchema` converts the Zod schema to JSON Schema Draft-7.
 * uiHints add labels, placeholders, and sensitivity flags for each field.
 */
export const wahaV2ChannelConfigSchema = {
  ...buildChannelConfigSchema(WahaV2ConfigSchema),
  uiHints: {
    baseUrl: {
      label: "WAHA Server URL",
      help: "Base URL of your self-hosted WAHA instance.",
      placeholder: "https://waha.example.com",
    },
    apiKey: {
      label: "API Key",
      sensitive: true,
      help: "Authentication key for the WAHA HTTP API.",
      placeholder: "your-api-key",
    },
    session: {
      label: "Session Name",
      help: 'WAHA session name to use. Defaults to "default".',
      placeholder: "default",
    },
    webhookUrl: {
      label: "Webhook URL",
      help: "Public URL WAHA will POST inbound messages to. Must be reachable by your WAHA server. The gateway appends /{accountId} automatically.",
      placeholder: "https://your-openclaw-host/webhooks/waha-v2",
    },
    dmPolicy: {
      label: "DM Policy",
      help: "Whether to allow or deny direct messages from unknown contacts.",
      advanced: true,
    },
    groupPolicy: {
      label: "Group Policy",
      help: "Whether to allow, deny, or allowlist group messages for this account.",
      advanced: true,
    },
    debounceMs: {
      label: "Inbound Debounce (ms)",
      help: "Wait this long for follow-up messages from the same chat before dispatching one reply cycle.",
      advanced: true,
      placeholder: "1200",
    },
    allowGroups: {
      label: "Allow Groups",
      help: "Allowlist of group JIDs when Group Policy is allowlist. Format: 1203...@g.us",
      advanced: true,
    },
    allowFrom: {
      label: "Allow From",
      help: "Allowlist of WhatsApp JIDs allowed to message this account. Leave empty to allow all. Format: 15550001234@c.us",
      advanced: true,
    },
    pauseOnOwnerMessage: {
      label: "Pause On Owner Message",
      help: "Pause the bot for a chat when the connected WhatsApp owner sends any message in that chat.",
      advanced: true,
    },
    ownerPauseWords: {
      label: "Owner Pause Words",
      help: 'Owner-authored texts that pause the bot immediately. Example: ["//"].',
      advanced: true,
    },
    ownerResumeWords: {
      label: "Owner Resume Words",
      help: 'Owner-authored texts that resume a manually paused chat. Example: ["///"].',
      advanced: true,
    },
    name: {
      label: "Account Label",
      help: "Friendly name for this account (displayed in the UI).",
      advanced: true,
      placeholder: "My WhatsApp",
    },
    enabled: {
      label: "Enabled",
      help: "Enable or disable this WAHA account.",
    },
    accounts: {
      label: "Additional Accounts",
      help: "Configure multiple WAHA accounts (each with its own server, API key, and session). Keyed by account ID.",
      advanced: true,
    },
    actions: {
      label: "Action Groups",
      help: "Enable or disable categories of agent actions. All groups are enabled by default.",
      advanced: true,
    },
    "actions.sessionManagement": {
      label: "Session Management",
      help: "Allow agents to start sessions, scan QR codes, request pairing codes, and log out.",
      advanced: true,
    },
    "actions.messaging": {
      label: "Messaging Actions",
      help: "Allow agents to react, mark seen, send locations/contacts, forward, star, edit, delete, and pin messages.",
      advanced: true,
    },
    "actions.chats": {
      label: "Chat Actions",
      help: "Allow agents to list chats, read history, archive/unarchive, delete chats, and mark as unread.",
      advanced: true,
    },
    "actions.contacts": {
      label: "Contact Actions",
      help: "Allow agents to look up, check, block, and unblock contacts.",
      advanced: true,
    },
    "actions.groups": {
      label: "Group Actions",
      help: "Allow agents to create and manage groups, participants, admins, and invite codes.",
      advanced: true,
    },
    "actions.status": {
      label: "Status / Stories",
      help: "Allow agents to post and delete WhatsApp Status (Stories).",
      advanced: true,
    },
    "actions.waChannels": {
      label: "WA Channels (Newsletters)",
      help: "Allow agents to list, read, create, and delete WhatsApp Channels (newsletters).",
      advanced: true,
    },
    typing: {
      label: "Typing & Chunking",
      help: "Control the typing indicator and how long replies are split into multiple messages.",
      advanced: true,
    },
    "typing.enabled": {
      label: "Typing Indicator",
      help: "Show the 'typing…' indicator in WhatsApp while the agent is composing a reply.",
      advanced: true,
    },
    "typing.chunking": {
      label: "Message Chunking",
      help: "Split long replies into multiple messages at paragraph breaks for a more natural feel.",
      advanced: true,
    },
    "typing.charsPerSecond": {
      label: "Typing Speed (chars/sec)",
      help: "Simulated typing speed used to calculate the delay between chunks. Default: 25 (≈ 5 words/s).",
      advanced: true,
      placeholder: "25",
    },
    "typing.maxChunkLength": {
      label: "Max Chunk Length",
      help: "Maximum number of characters per message chunk before splitting further. Default: 1500.",
      advanced: true,
      placeholder: "1500",
    },
    labelRouting: {
      label: "Label Routing",
      help: "Inject instruction guardrails based on WhatsApp chat labels.",
      advanced: true,
    },
    "labelRouting.enabled": {
      label: "Enable Label Routing",
      help: "When enabled, inbound messages are enriched with instructions based on chat labels.",
      advanced: true,
    },
    "labelRouting.defaultInstruction": {
      label: "Default Instruction",
      help: "Fallback instruction used when no label rule matches.",
      advanced: true,
    },
    "labelRouting.rules": {
      label: "Label Rules",
      help: "Ordered rules. First matching label injects its instruction.",
      advanced: true,
    },
    "labelRouting.rules[].match": {
      label: "Match Label",
      help: "Label name or ID to match.",
      advanced: true,
    },
    "labelRouting.rules[].by": {
      label: "Match By",
      help: "Match by label name (default) or label ID.",
      advanced: true,
    },
    "labelRouting.rules[].instruction": {
      label: "Instruction",
      help: "Instruction text injected into agent context when the rule matches.",
      advanced: true,
    },
    "labelRouting.cacheTtlSec": {
      label: "Label Cache TTL (sec)",
      help: "How long to cache chat-label lookups. Default: 120 seconds.",
      advanced: true,
      placeholder: "120",
    },
    "labelRouting.autoAssignPersonal": {
      label: "Auto Assign Personal",
      help: "Automatically add the personal label when an inbound message looks non-business.",
      advanced: true,
    },
    "labelRouting.personalLabel": {
      label: "Personal Label",
      help: "Label name or ID to assign for non-business chats. Default: personal",
      advanced: true,
      placeholder: "personal",
    },
    "labelRouting.pauseLabels": {
      label: "Pause Labels",
      help: 'Labels that make the bot stay silent for a chat. Example: ["owner_intervention"].',
      advanced: true,
    },
  },
};
