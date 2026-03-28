import type { PluginRuntime, RuntimeLogger } from "openclaw/plugin-sdk";
import type { WahaV2Client } from "./client.js";

// ---------------------------------------------------------------------------
// Plugin-level runtime + logger (set once at plugin registration)
// ---------------------------------------------------------------------------

let pluginRuntime: PluginRuntime | null = null;
let pluginLogger: RuntimeLogger | null = null;

export function setWahaV2Runtime(runtime: PluginRuntime, logger: RuntimeLogger): void {
  pluginRuntime = runtime;
  pluginLogger = logger;
}

export function getWahaV2Runtime(): PluginRuntime {
  if (!pluginRuntime) {
    throw new Error("waha-v2: runtime not initialized");
  }
  return pluginRuntime;
}

export function getWahaV2Logger(): RuntimeLogger {
  if (!pluginLogger) {
    throw new Error("waha-v2: logger not initialized");
  }
  return pluginLogger;
}

// ---------------------------------------------------------------------------
// Per-account client map (populated by gateway.startAccount)
// ---------------------------------------------------------------------------

const accountClients = new Map<string, WahaV2Client>();

export function setWahaV2Client(accountId: string, client: WahaV2Client): void {
  accountClients.set(accountId, client);
}

export function removeWahaV2Client(accountId: string): void {
  accountClients.delete(accountId);
}

export function getWahaV2Client(accountId: string): WahaV2Client | undefined {
  return accountClients.get(accountId);
}

export function requireWahaV2Client(accountId: string): WahaV2Client {
  const client = accountClients.get(accountId);
  if (!client) {
    throw new Error(
      `waha-v2: no active client for account "${accountId}" — gateway may not be running`,
    );
  }
  return client;
}
