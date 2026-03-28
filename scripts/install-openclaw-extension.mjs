#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";

const packageRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

function parseArgs(argv) {
  const out = {
    stateDir: process.env.OPENCLAW_STATE_DIR || path.join(process.env.HOME || "", ".openclaw"),
    force: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--state-dir") {
      out.stateDir = argv[i + 1];
      i += 1;
    } else if (arg === "--force") {
      out.force = true;
    } else if (arg === "--help" || arg === "-h") {
      out.help = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return out;
}

async function exists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function ensureDir(target) {
  await fs.mkdir(target, { recursive: true });
}

async function copyFile(relPath, destinationRoot) {
  const source = path.join(packageRoot, relPath);
  const destination = path.join(destinationRoot, relPath);
  await ensureDir(path.dirname(destination));
  await fs.copyFile(source, destination);
  const stat = await fs.stat(source);
  await fs.chmod(destination, stat.mode);
}

async function copyDirectory(relPath, destinationRoot) {
  const source = path.join(packageRoot, relPath);
  const destination = path.join(destinationRoot, relPath);
  await ensureDir(path.dirname(destination));
  await fs.cp(source, destination, { recursive: true, force: true });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log("Usage: node scripts/install-openclaw-extension.mjs [--state-dir PATH] [--force]");
    process.exit(0);
  }

  if (!args.stateDir) {
    throw new Error("Missing OpenClaw state dir. Pass --state-dir or set OPENCLAW_STATE_DIR.");
  }

  const extensionRoot = path.join(args.stateDir, "extensions", "waha-v2");
  if (await exists(extensionRoot)) {
    if (!args.force) {
      throw new Error(`Target already exists: ${extensionRoot}. Re-run with --force to replace it.`);
    }
    await fs.rm(extensionRoot, { recursive: true, force: true });
  }

  await ensureDir(extensionRoot);

  const directories = ["src", "skills", "scripts"];
  const files = [
    "index.ts",
    "openclaw.plugin.json",
    "package.json",
    "README.md",
    "bin/waha-cli",
    "bin/wa",
    "bin/wa-adv",
    "bin/waha-advanced-entrypoint",
    "bin/waha_cli.py",
  ];

  for (const relPath of directories) {
    await copyDirectory(relPath, extensionRoot);
  }
  for (const relPath of files) {
    await copyFile(relPath, extensionRoot);
  }

  console.log(`Installed waha-v2 into ${extensionRoot}`);
}

main().catch((error) => {
  console.error(`[waha-v2 install] ${error.message}`);
  process.exit(1);
});
