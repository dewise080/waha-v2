import type { OpenClawPluginApi } from "openclaw/plugin-sdk";
import { emptyPluginConfigSchema } from "openclaw/plugin-sdk";
import { wahaV2Plugin } from "./src/channel.js";
import {
  handleWahaV2QrRoute,
  handleWahaV2RequestCodeRoute,
  handleWahaV2StartRoute,
  handleWahaV2StatusRoute,
  handleWahaV2WaitRoute,
  WAHA_V2_ROUTE_QR,
  WAHA_V2_ROUTE_REQUEST_CODE,
  WAHA_V2_ROUTE_START,
  WAHA_V2_ROUTE_STATUS,
  WAHA_V2_ROUTE_WAIT,
} from "./src/routes.js";
import { setWahaV2Runtime } from "./src/runtime.js";
import { WAHA_V2_WEBHOOK_BASE } from "./src/types.js";
import { handleWahaV2WebhookRequest } from "./src/webhook.js";

const plugin = {
  id: "waha-v2",
  name: "WAHA v2 (WhatsApp HTTP API)",
  configSchema: emptyPluginConfigSchema(),
  description:
    "Independent WAHA WhatsApp HTTP API channel plugin. " +
    "Uses waha-node for outbound; OpenClaw plugin-sdk for inbound, routing, and policies.",

  register(api: OpenClawPluginApi) {
    // Store the runtime and logger for use in the webhook handler, gateway, and routes.
    setWahaV2Runtime(api.runtime, api.logger);

    // Register the channel (config, gateway, outbound, status, etc.).
    api.registerChannel({ plugin: wahaV2Plugin });

    // Inbound webhook — matches both:
    //   /webhooks/waha-v2             (legacy, routes by session name in payload)
    //   /webhooks/waha-v2/{accountId} (preferred, unambiguous — accountId from path)
    // Newer OpenClaw plugin SDK requires explicit route auth and no longer supports
    // registerHttpHandler or dynamic path params in plugin routes.
    api.registerHttpRoute({
      path: WAHA_V2_WEBHOOK_BASE,
      auth: "plugin",
      match: "prefix",
      handler: async (req, res) => {
        const url = req.url ?? "";
        if (!url.startsWith(WAHA_V2_WEBHOOK_BASE)) {
          return false;
        }
        const suffix = url.slice(WAHA_V2_WEBHOOK_BASE.length).split("?")[0] ?? "";
        const accountId = suffix.startsWith("/") ? suffix.slice(1) || undefined : undefined;
        await handleWahaV2WebhookRequest(req, res, api.runtime.config.loadConfig(), accountId);
        return true;
      },
    });

    // Session management API routes — used by UI, CLI, and setup flows.
    api.registerHttpRoute({
      path: WAHA_V2_ROUTE_STATUS,
      auth: "gateway",
      match: "exact",
      handler: async (req, res) => {
        await handleWahaV2StatusRoute(req, res, api.runtime.config.loadConfig());
      },
    });

    api.registerHttpRoute({
      path: WAHA_V2_ROUTE_START,
      auth: "gateway",
      match: "exact",
      handler: async (req, res) => {
        await handleWahaV2StartRoute(req, res, api.runtime.config.loadConfig());
      },
    });

    api.registerHttpRoute({
      path: WAHA_V2_ROUTE_QR,
      auth: "gateway",
      match: "exact",
      handler: async (req, res) => {
        await handleWahaV2QrRoute(req, res, api.runtime.config.loadConfig());
      },
    });

    api.registerHttpRoute({
      path: WAHA_V2_ROUTE_REQUEST_CODE,
      auth: "gateway",
      match: "exact",
      handler: async (req, res) => {
        await handleWahaV2RequestCodeRoute(req, res, api.runtime.config.loadConfig());
      },
    });

    api.registerHttpRoute({
      path: WAHA_V2_ROUTE_WAIT,
      auth: "gateway",
      match: "exact",
      handler: async (req, res) => {
        await handleWahaV2WaitRoute(req, res, api.runtime.config.loadConfig());
      },
    });

    api.logger.info(
      `waha-v2: registered channel + webhook ${WAHA_V2_WEBHOOK_BASE}/{accountId} + ` +
        `session API routes (status, start, qr, request-code, wait)`,
    );
  },
};

export default plugin;
