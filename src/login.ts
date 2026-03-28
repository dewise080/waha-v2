import type { WahaV2Client } from "./client.js";

// ---------------------------------------------------------------------------
// Per-account login lock — prevents concurrent pairing attempts
// ---------------------------------------------------------------------------

const LOCK_TTL_MS = 30_000;

const loginLocks = new Map<string, number>(); // accountId → expiry timestamp

export class WahaV2LoginBusyError extends Error {
  readonly statusCode = 409;
  constructor(accountId: string) {
    super(`waha-v2: login already in progress for account "${accountId}"`);
    this.name = "WahaV2LoginBusyError";
  }
}

export function acquireLoginLock(accountId: string): void {
  const expiry = loginLocks.get(accountId);
  if (expiry !== undefined && expiry > Date.now()) {
    throw new WahaV2LoginBusyError(accountId);
  }
  loginLocks.set(accountId, Date.now() + LOCK_TTL_MS);
}

export function releaseLoginLock(accountId: string): void {
  loginLocks.delete(accountId);
}

// ---------------------------------------------------------------------------
// Wait for session to become connected (polls every 2 s until timeout)
// ---------------------------------------------------------------------------

const POLL_INTERVAL_MS = 2_000;
const WAHA_CONNECTED_STATUSES = new Set(["WORKING", "CONNECTED", "AUTHENTICATED"]);

export async function waitForWahaV2Connected(
  client: WahaV2Client,
  session: string,
  timeoutMs: number,
): Promise<{ ok: boolean; status?: string }> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const sessions = await client.listSessions(true).catch(() => []);
    const target = session.trim().toLowerCase();
    const found = sessions.find(
      (s) =>
        String(s.name ?? "")
          .trim()
          .toLowerCase() === target,
    );
    const status = String(found?.status ?? "")
      .trim()
      .toUpperCase();
    if (WAHA_CONNECTED_STATUSES.has(status)) {
      return { ok: true, status: found?.status };
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    await new Promise<void>((r) => setTimeout(r, Math.min(POLL_INTERVAL_MS, remaining)));
  }
  return { ok: false };
}
