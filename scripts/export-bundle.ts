#!/usr/bin/env bun
// Regenerate the shippable harness bundle from ~/.claude, on demand.
//
//   bun ~/.claude/scripts/export-bundle.ts [output.zip]
//     (default output: ./dev-workflow-harness.zip)
//
// Produces a zip containing IMPORT.md, a sha256 MANIFEST, the settings fragment
// to merge, and a `claude/` tree mirroring the installed harness. Gates first:
// the scripts' own test suite must be green, and a leakage audit ABORTS
// (non-zero exit) if anything looks like a personal path, OpenCode provenance,
// a temp path, or a secret — so a broken or leaky bundle never ships. Staging
// happens in the OS temp dir (never next to the output) and is always cleaned
// up, even on failure.
import { createHash } from "node:crypto";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const HARNESS_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ASSETS = join(HARNESS_ROOT, "scripts", "export");
const SCRIPTS = join(HARNESS_ROOT, "scripts");

function die(msg: string): never {
  throw new Error(msg);
}

const outZip = resolve(process.argv[2] ?? join(process.cwd(), "dev-workflow-harness.zip"));
const staging = mkdtempSync(join(tmpdir(), "harness-export-"));
const claude = join(staging, "claude");

function main(): void {
  // ── test gate: never ship a bundle whose own scripts are broken ──────────
  const tests = spawnSync("bun", ["test"], { cwd: SCRIPTS, stdio: "inherit" });
  if (tests.error || tests.status !== 0) {
    die(`script test suite failed (${tests.error?.message ?? `exit ${tests.status}`}) — fix before exporting`);
  }

  // ── stage the bundle ─────────────────────────────────────────────────────
  mkdirSync(claude, { recursive: true });

  const skipNoise = (s: string) => basename(s) !== ".DS_Store";

  // Whole-tree parts of the harness (as they land under ~/.claude/).
  for (const dir of ["commands", "agents", "procedures", "skills", "templates"]) {
    const src = join(HARNESS_ROOT, dir);
    if (existsSync(src)) cpSync(src, join(claude, dir), { recursive: true, filter: skipNoise });
  }
  cpSync(join(HARNESS_ROOT, "CLAUDE.md"), join(claude, "CLAUDE.md"));

  // scripts/ — but never ship the export tooling itself (export-bundle.ts +
  // scripts/export/) or local dot-dirs (e.g. the .claude/ session state Claude
  // Code creates when run inside scripts/).
  cpSync(SCRIPTS, join(claude, "scripts"), {
    recursive: true,
    filter: (src) => {
      if (basename(src) === ".DS_Store") return false;
      const rel = relative(SCRIPTS, src);
      if (rel.startsWith(".")) return false;
      if (rel === "export-bundle.ts") return false;
      if (rel === "export" || rel.startsWith(`export${sep}`)) return false;
      return true;
    },
  });

  // Bundle-root assets.
  cpSync(join(ASSETS, "IMPORT.md"), join(staging, "IMPORT.md"));
  cpSync(join(ASSETS, "settings.harness.json"), join(staging, "settings.harness.json"));

  // ── collect the staged file list ──────────────────────────────────────────
  function walk(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = join(dir, e.name);
      if (e.name === ".DS_Store") return [];
      return e.isDirectory() ? walk(p) : [p];
    });
  }
  const staged = walk(staging).sort();

  // ── leakage audit (abort on any hit) ───────────────────────────────────────
  const CHECKS: Array<{ name: string; re: RegExp }> = [
    { name: "personal home path", re: /\/Users\/|\/home\// },
    { name: "OpenCode provenance", re: /opencode|agent\.cycle/i },
    { name: "temp/scratch path", re: /\/private\/tmp|scratchpad/ },
    {
      name: "possible secret",
      re: /sk-[A-Za-z0-9]{20,}|(?:api[_-]?key|password|secret|bearer|token)\s*[:=]\s*["']?[A-Za-z0-9_\-]{8,}/i,
    },
  ];
  const hits: string[] = [];
  for (const file of staged) {
    const rel = relative(staging, file);
    const lines = readFileSync(file, "utf8").split("\n");
    lines.forEach((line, i) => {
      for (const { name, re } of CHECKS) {
        if (re.test(line)) hits.push(`  ${rel}:${i + 1}  [${name}]  ${line.trim().slice(0, 100)}`);
      }
    });
  }
  if (hits.length) {
    die(`leakage audit found ${hits.length} issue(s):\n${hits.join("\n")}`);
  }

  // ── MANIFEST (sha256, verifiable with `shasum -a 256 -c MANIFEST`) ──────────
  const manifest = walk(claude)
    .sort()
    .map((f) => {
      const hash = createHash("sha256").update(readFileSync(f)).digest("hex");
      return `${hash}  ${relative(staging, f)}`;
    })
    .join("\n");
  writeFileSync(join(staging, "MANIFEST"), manifest + "\n");

  // ── zip ─────────────────────────────────────────────────────────────────
  rmSync(outZip, { force: true });
  const zip = spawnSync(
    "zip",
    ["-qr", outZip, "IMPORT.md", "MANIFEST", "settings.harness.json", "claude"],
    { cwd: staging, stdio: "inherit" },
  );
  if (zip.error || zip.status !== 0) {
    die(`zip failed (${zip.error?.message ?? `exit ${zip.status}`}) — is the \`zip\` tool installed?`);
  }

  const installedCount = walk(claude).length;
  const sizeKb = Math.round(statSync(outZip).size / 1024);

  console.log(
    [
      `Bundle exported: ${outZip}`,
      `Installed files: ${installedCount} (under claude/), + IMPORT.md, MANIFEST, settings.harness.json`,
      `Size: ${sizeKb}K`,
      `Tests: green | Leakage audit: clean`,
      `Give a teammate the zip and: "extract this, read IMPORT.md, follow it."`,
    ].join("\n"),
  );
}

let failed: Error | null = null;
try {
  main();
} catch (e) {
  failed = e as Error;
} finally {
  rmSync(staging, { recursive: true, force: true });
}
if (failed) {
  console.error(`export aborted: ${failed.message}`);
  process.exit(1);
}
