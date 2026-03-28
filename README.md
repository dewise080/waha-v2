# `@lofa199419/waha-v2`

OpenClaw WAHA v2 channel plugin with a packaged local CLI wrapper for WAHA session and messaging operations.

## What ships

- OpenClaw plugin files: `index.ts`, `src/`, `openclaw.plugin.json`
- Skill docs: `skills/waha-v2/SKILL.md`
- Local CLI wrappers:
  - `bin/waha-cli`
  - `bin/wa`
  - `bin/wa-adv`
  - `bin/waha-advanced-entrypoint`
  - `bin/waha_cli.py`

## Install into an OpenClaw state dir

```bash
npm install @lofa199419/waha-v2
node node_modules/@lofa199419/waha-v2/scripts/install-openclaw-extension.mjs --state-dir /data/.openclaw --force
```

Or with `OPENCLAW_STATE_DIR`:

```bash
OPENCLAW_STATE_DIR=/data/.openclaw node node_modules/@lofa199419/waha-v2/scripts/install-openclaw-extension.mjs --force
```

## Runtime configuration

The plugin package does not ship secrets. Provide WAHA configuration through your container or startup flow and render:

```bash
/data/.openclaw/extensions/waha-v2/bin/.env
```

Expected values:

```dotenv
WAHA_URL=https://your-waha-host
WAHA_API_KEY=your-api-key
WAHA_SESSION_DEFAULT=power
```

## Publish checklist

```bash
npm pack --dry-run
npm publish --access public
```
