import type { WahaV2Client } from "./client.js";
import type { WahaV2ProbeResult } from "./types.js";

const WAHA_CONNECTED_STATUSES = new Set(["WORKING", "CONNECTED", "AUTHENTICATED"]);

/**
 * Probe a WAHA session's live connectivity status.
 * Uses the sessions list endpoint and checks for the target session name.
 */
export async function probeWahaV2Session(
  client: WahaV2Client,
  session: string,
): Promise<WahaV2ProbeResult> {
  try {
    const sessions = await client.listSessions(true);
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
    return { ok: WAHA_CONNECTED_STATUSES.has(status), status: found?.status };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}
