import type { IncomingMessage, ServerResponse } from "node:http";
import { readJsonBodyWithLimit } from "openclaw/plugin-sdk";
import type { OpenClawConfig } from "openclaw/plugin-sdk";
import { resolveWahaV2Account } from "./accounts.js";
import { acquireLoginLock, releaseLoginLock, waitForWahaV2Connected } from "./login.js";
import { probeWahaV2Session } from "./probe.js";
import { getWahaV2Client, getWahaV2Logger } from "./runtime.js";
import { WAHA_V2_DEFAULT_ACCOUNT_ID, type WahaV2ProbeResult } from "./types.js";

// ---------------------------------------------------------------------------
// Route path constants — imported by index.ts when registering routes
// ---------------------------------------------------------------------------

export const WAHA_V2_API_BASE = "/plugins/waha-v2/api" as const;
export const WAHA_V2_ROUTE_STATUS = `${WAHA_V2_API_BASE}/status` as const;
export const WAHA_V2_ROUTE_START = `${WAHA_V2_API_BASE}/start` as const;
export const WAHA_V2_ROUTE_QR = `${WAHA_V2_API_BASE}/qr` as const;
export const WAHA_V2_ROUTE_REQUEST_CODE = `${WAHA_V2_API_BASE}/request-code` as const;
export const WAHA_V2_ROUTE_WAIT = `${WAHA_V2_API_BASE}/wait` as const;

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function parseUrl(req: IncomingMessage): URL {
  return new URL(req.url ?? "/", "http://localhost");
}

function jsonOk(res: ServerResponse, data: unknown): void {
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(data));
}

function jsonError(res: ServerResponse, code: number, message: string): void {
  res.statusCode = code;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify({ ok: false, error: message }));
}

function resolveAccountIdFromRequest(url: URL, body?: Record<string, unknown>): string {
  return String(url.searchParams.get("accountId") ?? body?.accountId ?? WAHA_V2_DEFAULT_ACCOUNT_ID);
}

// ---------------------------------------------------------------------------
// GET /plugins/waha-v2/api/status
// Returns the live session status for an account.
// ---------------------------------------------------------------------------

export async function handleWahaV2StatusRoute(
  req: IncomingMessage,
  res: ServerResponse,
  cfg: OpenClawConfig,
): Promise<void> {
  const url = parseUrl(req);
  const accountId = resolveAccountIdFromRequest(url);
  const account = resolveWahaV2Account(cfg, accountId);
  const client = getWahaV2Client(account.accountId);
  if (!client) {
    return jsonError(res, 503, `gateway not running for account "${accountId}"`);
  }
  const probe = await probeWahaV2Session(client, account.session).catch(
    (err): WahaV2ProbeResult => ({
      ok: false,
      error: String(err),
    }),
  );
  jsonOk(res, {
    ok: true,
    accountId,
    session: account.session,
    connected: probe.ok,
    status: probe.status ?? null,
    error: probe.error ?? null,
  });
}

// ---------------------------------------------------------------------------
// POST /plugins/waha-v2/api/start
// Creates (if needed) and starts the WAHA session for an account.
// ---------------------------------------------------------------------------

export async function handleWahaV2StartRoute(
  req: IncomingMessage,
  res: ServerResponse,
  cfg: OpenClawConfig,
): Promise<void> {
  if (req.method !== "POST") {
    return jsonError(res, 405, "Method Not Allowed");
  }

  const body = await readJsonBodyWithLimit(req, {
    maxBytes: 64 * 1024,
    timeoutMs: 5_000,
    emptyObjectOnEmpty: true,
  });
  if (!body.ok) {
    return jsonError(res, 400, body.error ?? "Bad Request");
  }

  const url = parseUrl(req);
  const payload = body.value as Record<string, unknown>;
  const accountId = resolveAccountIdFromRequest(url, payload);
  const account = resolveWahaV2Account(cfg, accountId);
  const client = getWahaV2Client(account.accountId);
  if (!client) {
    return jsonError(res, 503, `gateway not running for account "${accountId}"`);
  }

  try {
    acquireLoginLock(accountId);
  } catch (err) {
    return jsonError(res, 409, String(err));
  }

  try {
    // Try starting the existing session; if that fails, create it first (auto-starts).
    await client.startSession(account.session).catch(async () => {
      await client.createSession(account.session);
    });
    const probe = await probeWahaV2Session(client, account.session).catch(() => ({ ok: false }));
    jsonOk(res, {
      ok: true,
      accountId,
      session: account.session,
      started: true,
      connected: probe.ok,
    });
  } catch (err) {
    getWahaV2Logger().warn(`waha-v2 start error for "${accountId}": ${String(err)}`);
    jsonError(res, 500, String(err));
  } finally {
    releaseLoginLock(accountId);
  }
}

// ---------------------------------------------------------------------------
// GET /plugins/waha-v2/api/qr
// Returns the QR code (base64) for scanning in WhatsApp.
// ---------------------------------------------------------------------------

export async function handleWahaV2QrRoute(
  req: IncomingMessage,
  res: ServerResponse,
  cfg: OpenClawConfig,
): Promise<void> {
  const url = parseUrl(req);
  const accountId = resolveAccountIdFromRequest(url);
  const account = resolveWahaV2Account(cfg, accountId);
  const client = getWahaV2Client(account.accountId);
  if (!client) {
    return jsonError(res, 503, `gateway not running for account "${accountId}"`);
  }

  try {
    const qr = await client.getQr(account.session);
    if (!qr?.data) {
      return jsonError(
        res,
        404,
        "QR not available — session may already be connected, not started, or not in QR pairing mode",
      );
    }
    jsonOk(res, { ok: true, accountId, session: account.session, data: qr.data });
  } catch (err) {
    getWahaV2Logger().warn(`waha-v2 qr error for "${accountId}": ${String(err)}`);
    jsonError(res, 500, String(err));
  }
}

// ---------------------------------------------------------------------------
// POST /plugins/waha-v2/api/request-code
// Requests a pairing code (auth code) for the given phone number.
// Body: { accountId?: string, phoneNumber: string }
// ---------------------------------------------------------------------------

export async function handleWahaV2RequestCodeRoute(
  req: IncomingMessage,
  res: ServerResponse,
  cfg: OpenClawConfig,
): Promise<void> {
  if (req.method !== "POST") {
    return jsonError(res, 405, "Method Not Allowed");
  }

  const body = await readJsonBodyWithLimit(req, {
    maxBytes: 64 * 1024,
    timeoutMs: 5_000,
    emptyObjectOnEmpty: true,
  });
  if (!body.ok) {
    return jsonError(res, 400, body.error ?? "Bad Request");
  }

  const url = parseUrl(req);
  const payload = body.value as Record<string, unknown>;
  const accountId = resolveAccountIdFromRequest(url, payload);
  const phoneNumber = String(payload.phoneNumber ?? "").trim();
  if (!phoneNumber) {
    return jsonError(res, 400, "phoneNumber is required");
  }

  const account = resolveWahaV2Account(cfg, accountId);
  const client = getWahaV2Client(account.accountId);
  if (!client) {
    return jsonError(res, 503, `gateway not running for account "${accountId}"`);
  }

  try {
    acquireLoginLock(accountId);
  } catch (err) {
    return jsonError(res, 409, String(err));
  }

  try {
    const result = await client.requestCode(account.session, phoneNumber);
    jsonOk(res, {
      ok: true,
      accountId,
      session: account.session,
      code: result?.code ?? null,
    });
  } catch (err) {
    getWahaV2Logger().warn(`waha-v2 request-code error for "${accountId}": ${String(err)}`);
    jsonError(res, 500, String(err));
  } finally {
    releaseLoginLock(accountId);
  }
}

// ---------------------------------------------------------------------------
// GET /plugins/waha-v2/api/wait
// Long-polls until the session is connected (or timeout). Max 120 s.
// Query params: accountId?, timeout? (ms, default 60000, max 120000)
// ---------------------------------------------------------------------------

export async function handleWahaV2WaitRoute(
  req: IncomingMessage,
  res: ServerResponse,
  cfg: OpenClawConfig,
): Promise<void> {
  const url = parseUrl(req);
  const accountId = resolveAccountIdFromRequest(url);
  const timeoutMs = Math.min(Number(url.searchParams.get("timeout") ?? 60_000), 120_000);

  const account = resolveWahaV2Account(cfg, accountId);
  const client = getWahaV2Client(account.accountId);
  if (!client) {
    return jsonError(res, 503, `gateway not running for account "${accountId}"`);
  }

  const result = await waitForWahaV2Connected(client, account.session, timeoutMs);
  jsonOk(res, {
    ok: result.ok,
    accountId,
    session: account.session,
    connected: result.ok,
    status: result.status ?? null,
  });
}
