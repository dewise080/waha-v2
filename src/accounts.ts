import type { OpenClawConfig } from "openclaw/plugin-sdk";
import {
  WAHA_V2_CHANNEL_ID,
  WAHA_V2_DEFAULT_ACCOUNT_ID,
  type ResolvedWahaV2Account,
  type WahaV2AccountConfig,
  type WahaV2RootConfig,
} from "./types.js";

// ---------------------------------------------------------------------------
// Config extraction
// ---------------------------------------------------------------------------

export function readWahaV2Root(cfg: OpenClawConfig): WahaV2RootConfig {
  const channels = (cfg as Record<string, unknown>).channels;
  if (!channels || typeof channels !== "object" || Array.isArray(channels)) {
    return {};
  }
  const root = (channels as Record<string, unknown>)[WAHA_V2_CHANNEL_ID];
  if (!root || typeof root !== "object" || Array.isArray(root)) {
    return {};
  }
  return root as WahaV2RootConfig;
}

// ---------------------------------------------------------------------------
// Account list
// ---------------------------------------------------------------------------

export function listWahaV2AccountIds(cfg: OpenClawConfig): string[] {
  const root = readWahaV2Root(cfg);
  const ids = Object.keys(root.accounts ?? {}).filter(Boolean);
  // If no named accounts are configured, expose a single implicit "default" account.
  return ids.length > 0 ? ids.toSorted((a, b) => a.localeCompare(b)) : [WAHA_V2_DEFAULT_ACCOUNT_ID];
}

// ---------------------------------------------------------------------------
// Account resolution — account-level fields override root-level
// ---------------------------------------------------------------------------

export function resolveWahaV2Account(
  cfg: OpenClawConfig,
  accountId?: string | null,
): ResolvedWahaV2Account {
  const resolvedId = accountId?.trim() || WAHA_V2_DEFAULT_ACCOUNT_ID;
  const root = readWahaV2Root(cfg);
  // Merge: root provides defaults; per-account config overrides.
  const account: WahaV2AccountConfig =
    resolvedId === WAHA_V2_DEFAULT_ACCOUNT_ID
      ? root
      : { ...root, ...(root.accounts?.[resolvedId] ?? {}) };

  return {
    accountId: resolvedId,
    name: account.name?.trim() || undefined,
    baseUrl: account.baseUrl?.trim() || "http://localhost:3000",
    apiKey: account.apiKey?.trim() || "",
    session: account.session?.trim() || "default",
    webhookUrl: account.webhookUrl?.trim() || undefined,
    enabled: account.enabled !== false,
    dmPolicy: account.dmPolicy,
    groupPolicy: account.groupPolicy,
    debounceMs: account.debounceMs,
    allowFrom: account.allowFrom,
    allowGroups: account.allowGroups,
    pauseOnOwnerMessage: account.pauseOnOwnerMessage === true,
    ownerPauseWords: account.ownerPauseWords?.map((entry) => String(entry).trim()).filter(Boolean),
    ownerResumeWords: account.ownerResumeWords
      ?.map((entry) => String(entry).trim())
      .filter(Boolean),
    typing: account.typing,
    labelRouting: account.labelRouting,
  };
}

/** Find the account whose session name matches the given WAHA session string. */
export function resolveWahaV2AccountBySession(
  cfg: OpenClawConfig,
  session: string,
): ResolvedWahaV2Account | undefined {
  for (const accountId of listWahaV2AccountIds(cfg)) {
    const account = resolveWahaV2Account(cfg, accountId);
    if (account.session === session.trim()) {
      return account;
    }
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Config mutation helpers (used by ChannelConfigAdapter)
// ---------------------------------------------------------------------------

export function setWahaV2ChannelConfig(
  cfg: OpenClawConfig,
  patch: Partial<WahaV2RootConfig>,
): OpenClawConfig {
  const base = cfg as Record<string, unknown>;
  const channels = { ...((base.channels as Record<string, unknown>) ?? {}) };
  const current = (channels[WAHA_V2_CHANNEL_ID] ?? {}) as Record<string, unknown>;
  channels[WAHA_V2_CHANNEL_ID] = { ...current, ...patch };
  return { ...base, channels } as OpenClawConfig;
}

export function setWahaV2AccountEnabled(
  cfg: OpenClawConfig,
  accountId: string,
  enabled: boolean,
): OpenClawConfig {
  const root = readWahaV2Root(cfg);
  if (accountId === WAHA_V2_DEFAULT_ACCOUNT_ID && !root.accounts?.[accountId]) {
    // Single-account mode — set enabled on root.
    return setWahaV2ChannelConfig(cfg, { ...root, enabled });
  }
  const accounts = {
    ...(root.accounts ?? {}),
    [accountId]: { ...(root.accounts?.[accountId] ?? {}), enabled },
  };
  return setWahaV2ChannelConfig(cfg, { ...root, accounts });
}

export function deleteWahaV2Account(cfg: OpenClawConfig, accountId: string): OpenClawConfig {
  const root = readWahaV2Root(cfg);
  if (!root.accounts?.[accountId]) {
    return cfg;
  }
  const accounts = { ...root.accounts };
  delete accounts[accountId];
  return setWahaV2ChannelConfig(cfg, {
    ...root,
    accounts: Object.keys(accounts).length > 0 ? accounts : undefined,
  });
}
