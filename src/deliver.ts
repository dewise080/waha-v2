/**
 * WhatsApp-specific reply delivery helpers.
 *
 * Chunks a long agent reply into multiple WhatsApp messages (splitting at
 * paragraph breaks), and calculates a proportional human-like typing delay
 * for each chunk so the conversation feels natural.
 */
import { chunkTextForOutbound } from "openclaw/plugin-sdk";

/** Maximum characters per WhatsApp message chunk (well under the 4096 limit). */
const MAX_CHUNK_LENGTH = 1500;

/**
 * Assumed human typing speed in characters per second.
 * ~25 chars/s ≈ 5 words/s — a comfortably fast but realistic pace.
 */
const CHARS_PER_SECOND = 25;

/** Minimum typing delay shown before a chunk, in ms. */
const MIN_DELAY_MS = 600;

/** Maximum typing delay cap — keeps the bot from stalling on very long chunks. */
const MAX_DELAY_MS = 8000;

/**
 * Split a reply into multiple WhatsApp messages.
 *
 * Strategy:
 *  1. Split at paragraph breaks (`\n\n`).
 *  2. If a paragraph still exceeds `maxLength`, break it further at
 *     newline/space boundaries via `chunkTextForOutbound`.
 *  3. Always returns at least one non-empty chunk.
 */
export function chunkWahaMessage(text: string, maxLength = MAX_CHUNK_LENGTH): string[] {
  const paragraphs = text.split(/\n\n+/);
  const chunks: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;

    if (trimmed.length <= maxLength) {
      chunks.push(trimmed);
    } else {
      // Paragraph too long — split at word/line boundaries.
      for (const sub of chunkTextForOutbound(trimmed, maxLength)) {
        const s = sub.trim();
        if (s) chunks.push(s);
      }
    }
  }

  // Fallback: if the entire text had no paragraph breaks and didn't split, return as-is.
  return chunks.length > 0 ? chunks : [text.trim()].filter(Boolean);
}

/**
 * Calculate a human-like typing delay proportional to the chunk length.
 *
 * `delay = clamp(length / charsPerSecond * 1000, MIN_DELAY_MS, MAX_DELAY_MS)`
 *
 * Examples at the default speed of 25 chars/s:
 *  - 50-char chunk  → 2 000 ms → clamped to 2 000 ms
 *  - 15-char chunk  → 600 ms   → clamped to MIN (600 ms)
 *  - 300-char chunk → 12 000 ms → clamped to MAX (8 000 ms)
 */
export function calcTypingDelayMs(text: string, charsPerSecond = CHARS_PER_SECOND): number {
  const raw = Math.round((text.length / charsPerSecond) * 1000);
  return Math.max(MIN_DELAY_MS, Math.min(MAX_DELAY_MS, raw));
}
