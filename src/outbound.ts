import type { ChannelOutboundAdapter, PollInput } from "openclaw/plugin-sdk";
import { loadWebMedia } from "openclaw/plugin-sdk";
import { resolveWahaV2Account } from "./accounts.js";
import { requireWahaV2Client } from "./runtime.js";
import { WAHA_V2_CHANNEL_ID } from "./types.js";

// WhatsApp has a 4096 character limit per message.
const TEXT_CHUNK_LIMIT = 4096;

function resolveMessageId(id: string | undefined, serialized: string | undefined): string {
  return id ?? serialized ?? "";
}

export const wahaV2Outbound: ChannelOutboundAdapter = {
  deliveryMode: "gateway",
  chunkerMode: "text",
  textChunkLimit: TEXT_CHUNK_LIMIT,
  pollMaxOptions: 12,

  async sendText({ cfg, to, text, accountId }) {
    const account = resolveWahaV2Account(cfg, accountId);
    const client = requireWahaV2Client(account.accountId);
    const result = await client.sendText(account.session, to, text);
    return {
      channel: WAHA_V2_CHANNEL_ID,
      messageId: resolveMessageId(result.id, result._serialized),
    };
  },

  async sendMedia({ cfg, to, text, mediaUrl, accountId }) {
    if (!mediaUrl) {
      throw new Error("waha-v2: mediaUrl is required for media sends");
    }
    const account = resolveWahaV2Account(cfg, accountId);
    const client = requireWahaV2Client(account.accountId);

    // Fetch media from the URL provided by the agent framework.
    const media = await loadWebMedia(mediaUrl);
    const contentType =
      (media.contentType ?? "application/octet-stream").split(";")[0]?.trim() ??
      "application/octet-stream";
    const filename = media.fileName ?? "file";
    const file = {
      data: media.buffer.toString("base64"),
      mimetype: contentType,
      filename,
    };
    const caption = text?.trim() || undefined;

    let result;
    if (contentType.startsWith("image/")) {
      result = await client.sendImage(account.session, to, file, caption);
    } else if (contentType.startsWith("video/")) {
      result = await client.sendVideo(account.session, to, file, caption);
    } else if (
      contentType.startsWith("audio/") ||
      filename.endsWith(".ogg") ||
      filename.endsWith(".opus")
    ) {
      // Audio/voice notes use the WAHA sendVoice endpoint.
      result = await client.sendVoice(account.session, to, file);
    } else {
      result = await client.sendFile(account.session, to, file, caption);
    }

    return {
      channel: WAHA_V2_CHANNEL_ID,
      messageId: resolveMessageId(result.id, result._serialized),
    };
  },

  async sendPoll({ cfg, to, poll, accountId }) {
    const account = resolveWahaV2Account(cfg, accountId);
    const client = requireWahaV2Client(account.accountId);
    const p = poll as PollInput;
    const result = await client.sendPoll(account.session, to, {
      name: p.question,
      options: p.options,
      // WAHA treats maxSelections > 1 as multi-answer; OpenClaw uses maxSelections.
      multipleAnswers: (p.maxSelections ?? 1) > 1,
    });
    return { messageId: resolveMessageId(result.id, result._serialized) };
  },
};
