#!/usr/bin/env bun
// Regenerate the `sac` Claude Code plugin from this harness.
//
//   bun ~/.claude/scripts/export-plugin.ts <plugin-dir> [--allow-dirty]
//
// Rewrites harness paths and names into their plugin form (`sac-*` commands on PATH,
// `/sac:*` slash commands, `sac:*` agents), then replaces ONLY the generated paths in
// <plugin-dir>; plugin-only files (plugin.json, README, bin/, skills/setup) are never
// touched. Aborts on a dirty harness tree, red tests, a leftover harness path, or a leak.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const HARNESS_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPTS = join(HARNESS_ROOT, "scripts");
const PLUGIN_NAME = "sac";
const COMMANDS = ["plan-sprint", "plan-phase", "build-phase", "plan-dash", "build-dash", "maintain", "architect"];
const AGENTS = ["explorer", "seam-mapper", "task-builder", "infra-builder", "task-reviewer", "phase-reviewer"];
const SCRIPT_BINS: Record<string, string> = {
  "status.ts": "sac-status",
  "tick.ts": "sac-tick",
  "scaffold-ai-assistance.ts": "sac-scaffold",
};
// Paths in <plugin-dir> this script owns; everything else there is hand-maintained.
const GENERATED = [
  "commands",
  "agents",
  "procedures",
  "skills/scaffold-ai-assistance",
  "scripts",
  "templates",
  "house-rules.md",
  "settings-fragment.json",
  "SOURCE",
];
const HOUSE_RULES_LINE =
  "**House rules:** before anything else, read `${CLAUDE_PLUGIN_ROOT}/house-rules.md` and follow it throughout.";

function die(msg: string): never {
  throw new Error(msg);
}

function run(cmd: string, args: string[], cwd: string): string {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8" });
  if (r.error || r.status !== 0) die(`\`${cmd} ${args.join(" ")}\` failed in ${cwd}\n${r.stderr ?? r.error?.message}`);
  return r.stdout.trim();
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.name === ".DS_Store") return [];
    return e.isDirectory() ? walk(p) : [p];
  });
}

type Rule = [RegExp | string, string];

const EVERYWHERE: Rule[] = [
  ...Object.entries(SCRIPT_BINS).map(([file, bin]): Rule => [`bun ~/.claude/scripts/${file}`, bin]),
  ["~/.claude/templates/", "${CLAUDE_PLUGIN_ROOT}/templates/"],
  ["~/.claude/procedures/", "${CLAUDE_PLUGIN_ROOT}/procedures/"],
  [new RegExp(`(?<![\\w/.~-])/(${COMMANDS.join("|")})(?![\\w-]|\\.md)`, "g"), `/${PLUGIN_NAME}:$1`],
];

// Prompt text only: dispatch names and bare script mentions.
const PROMPTS: Rule[] = [
  [new RegExp("`(" + AGENTS.join("|") + ")`", "g"), "`" + PLUGIN_NAME + ":$1`"],
  [/`(tick|status)\.ts(?=[`\s])/g, "`sac-$1"],
];

const HOUSE_RULES: Rule[] = [
  [
    "invoke any script under `~/.claude/scripts/` by its home path, e.g.:",
    "invoke them by their command names (the `sac` plugin puts them on `PATH`), e.g.:",
  ],
  ["the harness's own `~/.claude/scripts/*`", "the harness's own `sac-*` commands"],
  ["git -C /Users/…/proj", "git -C /path/to/proj"],
];

function apply(text: string, rules: Rule[]): string {
  return rules.reduce((t, [from, to]) => (typeof from === "string" ? t.split(from).join(to) : t.replace(from, to)), text);
}

function injectHouseRules(text: string, file: string): string {
  const m = text.match(/^---\n[\s\S]*?\n---\n/);
  if (!m) die(`${file}: no frontmatter to inject the house-rules line after`);
  return `${m[0]}\n${HOUSE_RULES_LINE}\n${text.slice(m[0].length)}`;
}

function main(pluginDir: string, allowDirty: boolean, staging: string): void {
  const manifest = join(pluginDir, ".claude-plugin", "plugin.json");
  if (!existsSync(manifest) || JSON.parse(readFileSync(manifest, "utf8")).name !== PLUGIN_NAME) {
    die(`${pluginDir} is not the ${PLUGIN_NAME} plugin (no matching .claude-plugin/plugin.json)`);
  }

  // ── source gates ─────────────────────────────────────────────────────────
  const sourcePaths = ["CLAUDE.md", "commands", "agents", "procedures", "skills/scaffold-ai-assistance", "scripts", "templates"];
  const dirty = run("git", ["status", "--porcelain", "--", ...sourcePaths], HARNESS_ROOT);
  if (dirty && !allowDirty) die(`harness tree is dirty — commit first, or pass --allow-dirty:\n${dirty}`);
  const sha = run("git", ["rev-parse", "--short", "HEAD"], HARNESS_ROOT) + (dirty ? "-dirty" : "");

  const tests = spawnSync("bun", ["test"], { cwd: SCRIPTS, stdio: "inherit" });
  if (tests.error || tests.status !== 0) die("harness test suite failed — fix before exporting");

  // ── stage ────────────────────────────────────────────────────────────────
  const skipNoise = (s: string) => basename(s) !== ".DS_Store";
  for (const dir of ["commands", "agents", "procedures", "skills/scaffold-ai-assistance", "templates"]) {
    cpSync(join(HARNESS_ROOT, dir), join(staging, dir), { recursive: true, filter: skipNoise });
  }
  cpSync(SCRIPTS, join(staging, "scripts"), {
    recursive: true,
    filter: (src) => {
      const rel = relative(SCRIPTS, src);
      if (basename(src) === ".DS_Store" || rel.startsWith(".")) return false;
      if (rel === "export-bundle.ts" || rel === "export-plugin.ts") return false;
      return !(rel === "export" || rel.startsWith(`export${sep}`));
    },
  });
  cpSync(join(HARNESS_ROOT, "CLAUDE.md"), join(staging, "house-rules.md"));
  cpSync(join(SCRIPTS, "export", "settings.harness.json"), join(staging, "settings-fragment.json"));

  // ── rewrite ──────────────────────────────────────────────────────────────
  for (const file of walk(staging)) {
    const rel = relative(staging, file);
    const isPrompt = /^(commands|agents|procedures|skills)\//.test(rel) || rel === "house-rules.md";
    let text = apply(readFileSync(file, "utf8"), EVERYWHERE);
    if (isPrompt) text = apply(text, PROMPTS);
    if (rel === "house-rules.md") text = apply(text, HOUSE_RULES);
    if (/^(commands|agents)\/.*\.md$/.test(rel)) text = injectHouseRules(text, rel);
    writeFileSync(file, text);
  }
  writeFileSync(join(staging, "SOURCE"), `claude-code-harness@${sha}\n`);

  // ── output gates ─────────────────────────────────────────────────────────
  const CHECKS: Array<{ name: string; re: RegExp }> = [
    { name: "leftover harness path", re: /~\/\.claude\/(scripts|templates|procedures)|\$HOME\/\.claude/ },
    { name: "personal home path", re: /\/Users\/|\/home\// },
    { name: "OpenCode provenance", re: /opencode|agent\.cycle/i },
    { name: "temp/scratch path", re: /\/private\/tmp|scratchpad/ },
    {
      name: "possible secret",
      re: /sk-[A-Za-z0-9]{20,}|(?:api[_-]?key|password|secret|bearer|token)\s*[:=]\s*["']?[A-Za-z0-9_\-]{8,}/i,
    },
  ];
  const hits: string[] = [];
  for (const file of walk(staging)) {
    readFileSync(file, "utf8").split("\n").forEach((line, i) => {
      for (const { name, re } of CHECKS) {
        if (re.test(line)) hits.push(`  ${relative(staging, file)}:${i + 1}  [${name}]  ${line.trim().slice(0, 100)}`);
      }
    });
  }
  if (hits.length) die(`output audit found ${hits.length} issue(s):\n${hits.join("\n")}`);

  const staged = spawnSync("bun", ["test"], { cwd: join(staging, "scripts"), stdio: "inherit" });
  if (staged.error || staged.status !== 0) die("test suite fails after the rewrite — a rule broke the scripts");

  // ── swap the generated paths into place ──────────────────────────────────
  for (const rel of GENERATED) {
    const dest = join(pluginDir, rel);
    rmSync(dest, { recursive: true, force: true });
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(join(staging, rel), dest, { recursive: true });
  }

  console.log(`Exported claude-code-harness@${sha} → ${pluginDir}\nTests: green | Audit: clean`);
}

const args = process.argv.slice(2);
const target = args.find((a) => !a.startsWith("--"));
if (!target) {
  console.error("usage: bun ~/.claude/scripts/export-plugin.ts <plugin-dir> [--allow-dirty]");
  process.exit(2);
}
const staging = mkdtempSync(join(tmpdir(), "sac-export-"));
let failed: Error | null = null;
try {
  main(resolve(target), args.includes("--allow-dirty"), staging);
} catch (e) {
  failed = e as Error;
} finally {
  rmSync(staging, { recursive: true, force: true });
}
if (failed) {
  console.error(`export aborted: ${failed.message}`);
  process.exit(1);
}
