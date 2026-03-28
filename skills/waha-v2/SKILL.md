---
name: waha-v2
description: "Operate WhatsApp for OpenClaw using one local MCP CLI (advanced) for all WAHA API operations; use gateway only for inbound webhooks and outbound `message` sends."
metadata: { "openclaw": { "emoji": "💬", "requires": { "config": ["channels.waha-v2"] } } }
allowed-tools: ["exec", "message"]
---

# WAHA v2 — Advanced CLI Operation Mode

Use this skill to run WhatsApp actions through the local advanced binary, not through gateway routing actions.

## Routing Rule (strict)

- **Gateway remains only for:**
  1. **Receiving inbound WhatsApp events** via webhook.
  2. **Sending outbound chat replies** via OpenClaw `message` tool (`channel: "waha-v2"`).
- **Do not use gateway action routing for WAHA operations** (sessions, auth, chats, groups, contacts, channels, status, etc.).
- For WAHA operational tasks, use local CLI via `exec`.

## Single CLI (use this only)

- Wrapper (preferred): `/data/.openclaw/extensions/waha-v2/bin/waha-cli`
- Underlying binary: `/data/.openclaw/extensions/waha-v2/bin/waha-advanced-cli`

## Environment handling

- Environment file: `/data/.openclaw/extensions/waha-v2/bin/.env`
- Required vars:
  - `WAHA_URL`
  - `WAHA_API_KEY`
- Optional:
  - `WAHA_DEFAULT_SESSION`

The wrapper `waha-cli` auto-loads that `.env`, so agents should call `waha-cli` directly.

## Fast tutorial

### 1) Discover commands

```bash
/data/.openclaw/extensions/waha-v2/bin/waha-cli --help
```

### 2) Session/auth flow

```bash
/data/.openclaw/extensions/waha-v2/bin/waha-cli waha-list-sessions
/data/.openclaw/extensions/waha-v2/bin/waha-cli waha-create-session --name finalhope
/data/.openclaw/extensions/waha-v2/bin/waha-cli waha-get-qr-code --session finalhope
/data/.openclaw/extensions/waha-v2/bin/waha-cli waha-request-pairing-code --session finalhope --phone-number 31612345678
/data/.openclaw/extensions/waha-v2/bin/waha-cli waha-check-auth-status --session finalhope
/data/.openclaw/extensions/waha-v2/bin/waha-cli waha-logout-session --session finalhope
```

### 3) Chats/messages

```bash
/data/.openclaw/extensions/waha-v2/bin/waha-cli waha-get-chats --limit 20
/data/.openclaw/extensions/waha-v2/bin/waha-cli waha-get-messages --chat-id 15550001234@c.us --limit 30
/data/.openclaw/extensions/waha-v2/bin/waha-cli waha-send-text --chat-id 15550001234@c.us --text "Hello"
```

### 4) Outbound user-visible send (official OpenClaw path)

Use `message` tool for final user-facing sends:

```json
{ "action": "send", "channel": "waha-v2", "to": "15550001234@c.us", "message": "Hello!" }
```

## IDs and formatting

- Direct chat: `<digits>@c.us`
- Group: `<digits>@g.us`
- Strip non-digits before building `@c.us` IDs.

## Operational notes

- Keep replies complete (no streaming partials).
- Confirm destructive actions before execution when user intent is ambiguous.

---

## Exemplary Scenario: New User WhatsApp Onboarding

This is a real end-to-end flow completed successfully (2026-03-22).

### Flow

**Step 1 — Greet and collect number**
> "Welcome! To get you connected, I need your WhatsApp phone number (include country code, no spaces — e.g. `31612345678`)."

**Step 2 — Create and start session**
```bash
waha-cli waha-create-session --name user-<phonenumber>
waha-cli waha-start-session --session user-<phonenumber>
```
Wait ~5 seconds for session to initialize before requesting pairing code.

**Step 3 — Request pairing code**
```bash
waha-cli waha-request-pairing-code --session user-<phonenumber> --phone-number <phonenumber>
# → Code: VB4R-3LKL  (example)
```

**Step 4 — Share code with user**
> "Here's your code: `VB4R-3LKL`
> On your phone: WhatsApp → ⋮ → Linked Devices → Link a Device → Link with phone number instead → enter the code."

**Step 5 — Wait for user confirmation, then verify**
```bash
waha-cli waha-check-auth-status --session user-<phonenumber>
# → Status: WORKING | Account ID: <phonenumber>@c.us | Name: <display name>
```

**Step 6 — Confirm and offer next actions**
> "You're in! Want me to pull up recent conversations, browse contacts, or read a specific chat?"

---

### Fallback: if pairing code fails

If status is not `WORKING` after user enters the code:

```bash
waha-cli waha-start-session --session user-<phonenumber>   # restart for fresh QR state
# wait ~5s
waha-cli waha-request-pairing-code --session user-<phonenumber> --phone-number <phonenumber>
# share new code — second attempt typically succeeds
```

---

### Session naming convention
Use `user-<phonenumber>` (e.g. `user-905380546393`) to avoid collisions and keep sessions identifiable.
