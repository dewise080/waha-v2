import type { ChannelGatewayAdapter } from "openclaw/plugin-sdk";
import { createWahaV2Client } from "./client.js";
import { probeWahaV2Session } from "./probe.js";
import { getWahaV2Logger } from "./runtime.js";
import { removeWahaV2Client, setWahaV2Client } from "./runtime.js";
import type { ResolvedWahaV2Account } from "./types.js";

const HEALTH_INTERVAL_MS = 60_000;

// Statuses that mean the session exists but is not running — we can start it.
const STARTABLE_STATUSES = new Set(["STOPPED", "FAILED"]);

// WAHA webhook events we care about.
const WEBHOOK_EVENTS = ["message", "message.any", "session.status"];

/** Build the webhook config block to embed in session create/update calls. */
function buildWebhookConfig(webhookBaseUrl: string, accountId: string): Record<string, unknown> {
  const url = `${webhookBaseUrl.replace(/\/+$/, "")}/${accountId}`;
  return {
    webhooks: [
      {
        url,
        events: WEBHOOK_EVENTS,
        retries: { policy: "exponential", delaySeconds: 2, attempts: 15 },
      },
    ],
    // Keep WhatsApp Status/Stories out of the agent pipeline.
    ignore: {
      status: true,
    },
  };
}

/** Resolves when the abort signal fires or the delay elapses, whichever is first. */
function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

export const wahaV2Gateway: ChannelGatewayAdapter<ResolvedWahaV2Account> = {
  startAccount: async ({ cfg: _cfg, account, abortSignal, setStatus, log }) => {
    const client = createWahaV2Client({
      baseUrl: account.baseUrl,
      apiKey: account.apiKey || undefined,
    });

    setWahaV2Client(account.accountId, client);

    // Build webhook config once — reused in create and update calls.
    const webhookConfig = account.webhookUrl
      ? buildWebhookConfig(account.webhookUrl, account.accountId)
      : undefined;

    // Initial probe — check the live session status.
    let probe = await probeWahaV2Session(client, account.session).catch(() => ({
      ok: false,
      status: undefined as string | undefined,
    }));

    if (!probe.ok && !abortSignal.aborted) {
      const sessionStatus = String(probe.status ?? "").toUpperCase();

      if (STARTABLE_STATUSES.has(sessionStatus)) {
        // Session exists but is stopped — start it, then update webhook config separately.
        log?.info(`waha-v2: session "${account.session}" is STOPPED — starting`);
        await client.startSession(account.session).catch((err) => {
          getWahaV2Logger().warn(
            `waha-v2: startSession failed for "${account.session}": ${String(err)}`,
          );
        });
        // Wait for WAHA to bring it up before attempting the webhook update.
        if (!abortSignal.aborted) await sleep(5_000, abortSignal);
        if (webhookConfig && !abortSignal.aborted) {
          await client.updateSession(account.session, webhookConfig).catch((err) => {
            getWahaV2Logger().warn(
              `waha-v2: webhook update failed for "${account.session}": ${String(err)}`,
            );
          });
        }
      } else if (!sessionStatus) {
        // Session doesn't exist — create it with webhook config baked in (one API call, no race).
        log?.info(`waha-v2: session "${account.session}" not found — creating`);
        await client.createSession(account.session, webhookConfig).catch((err) => {
          getWahaV2Logger().warn(
            `waha-v2: createSession failed for "${account.session}": ${String(err)}`,
          );
        });
        if (webhookConfig) {
          log?.info(`waha-v2: webhook embedded in session create for "${account.session}"`);
        }
      }

      // Re-probe after startup attempt.
      if (!abortSignal.aborted) {
        await sleep(3_000, abortSignal);
        if (!abortSignal.aborted) {
          probe = await probeWahaV2Session(client, account.session).catch(() => ({
            ok: false,
            status: undefined,
          }));
        }
      }
    } else if (probe.ok && webhookConfig && !abortSignal.aborted) {
      // Session already running — update webhook config to ensure it's current.
      await client.updateSession(account.session, webhookConfig).catch((err) => {
        getWahaV2Logger().warn(
          `waha-v2: webhook update failed for "${account.session}": ${String(err)}`,
        );
      });
      log?.info(`waha-v2: updated webhook URL for already-running session "${account.session}"`);
    }

    setStatus({
      accountId: account.accountId,
      running: true,
      connected: probe.ok,
      lastStartAt: Date.now(),
      ...(probe.ok ? {} : { lastError: `session "${account.session}" not WORKING yet` }),
    });

    log?.info(
      `waha-v2: account "${account.accountId}" started — ` +
        `baseUrl=${account.baseUrl} session=${account.session} connected=${probe.ok}`,
    );

    // Health monitoring — re-probe every 60 s and update connected state.
    let healthInterval: ReturnType<typeof setInterval> | null = setInterval(async () => {
      if (abortSignal.aborted) return;
      const health = await probeWahaV2Session(client, account.session).catch(() => ({ ok: false }));
      setStatus({ accountId: account.accountId, running: true, connected: health.ok });
    }, HEALTH_INTERVAL_MS);

    abortSignal.addEventListener(
      "abort",
      () => {
        if (healthInterval) {
          clearInterval(healthInterval);
          healthInterval = null;
        }
      },
      { once: true },
    );

    await new Promise<void>((resolve) => {
      abortSignal.addEventListener("abort", () => resolve(), { once: true });
    });

    removeWahaV2Client(account.accountId);
    log?.info(`waha-v2: account "${account.accountId}" stopped`);
  },

  stopAccount: async ({ account, setStatus }) => {
    removeWahaV2Client(account.accountId);
    setStatus({
      accountId: account.accountId,
      running: false,
      connected: false,
      lastStopAt: Date.now(),
    });
  },
};
