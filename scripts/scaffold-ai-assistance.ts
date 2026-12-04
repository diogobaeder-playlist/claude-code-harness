#!/usr/bin/env bun
// Scaffold the canonical `ai-assistance/` convention tree into a target project,
// or upgrade an existing tree to the current seed.
//
// Usage:
//   bun ~/.claude/scripts/scaffold-ai-assistance.ts <target-project-dir>
//   bun ~/.claude/scripts/scaffold-ai-assistance.ts <target-project-dir> --upgrade [--dry-run]
//
// Scaffold copies templates/ai-assistance/ (a genericized, language-agnostic seed)
// into <target-project-dir>/ai-assistance/ and refuses to overwrite an existing tree.
// Upgrade adds every seed file the project lacks, refreshes the harness-owned files
// (workflow/, sprints/README.md, dashes/README.md), and removes the no-longer-generated
// STATUS.md; other project content is never overwritten. --dry-run reports the same
// plan without writing.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { classify, statusNotes, type Action } from "./lib/upgrade-core";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SEED = join(ROOT, "templates", "ai-assistance");
const USAGE = "usage: bun ~/.claude/scripts/scaffold-ai-assistance.ts <target-project-dir> [--upgrade [--dry-run]]";

function die(msg: string): never {
  console.error(`error: ${msg}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const targetArg = args.find((a) => !a.startsWith("--"));
const upgrade = args.includes("--upgrade");
const dryRun = args.includes("--dry-run");
const unknown = args.filter((a) => a.startsWith("--") && a !== "--upgrade" && a !== "--dry-run");

if (!targetArg || unknown.length > 0) die(USAGE);
if (dryRun && !upgrade) die("--dry-run only applies to --upgrade");

if (!existsSync(SEED)) {
  die(`seed tree not found at ${SEED}`);
}

const targetRoot = resolve(targetArg);
if (!existsSync(targetRoot)) {
  die(`target directory does not exist: ${targetRoot}`);
}
if (!statSync(targetRoot).isDirectory()) {
  die(`target is not a directory: ${targetRoot}`);
}

const dest = join(targetRoot, "ai-assistance");

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === ".DS_Store") return [];
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

if (upgrade) {
  if (!existsSync(dest)) die(`${dest} does not exist — nothing to upgrade; run without --upgrade to scaffold`);

  const plan: Record<Action, string[]> = { add: [], update: [], same: [], keep: [] };
  for (const seedFile of walk(SEED).sort()) {
    const rel = relative(SEED, seedFile).split(sep).join("/");
    const targetFile = join(dest, rel);
    const seedText = readFileSync(seedFile, "utf8");
    const targetText = existsSync(targetFile) ? readFileSync(targetFile, "utf8") : undefined;
    const action = classify(rel, seedText, targetText);
    plan[action].push(rel);
    if (!dryRun && (action === "add" || action === "update")) {
      mkdirSync(dirname(targetFile), { recursive: true });
      writeFileSync(targetFile, seedText);
    }
  }

  const statusFile = join(dest, "STATUS.md");
  const legacyStatus = existsSync(statusFile) ? readFileSync(statusFile, "utf8") : undefined;
  if (legacyStatus !== undefined && !dryRun) rmSync(statusFile);
  const notes = legacyStatus === undefined ? null : statusNotes(legacyStatus);

  const list = (label: string, items: string[]) =>
    items.length ? [`${label} (${items.length}):`, ...items.map((i) => `  ${i}`)] : [];
  console.log(
    [
      `${dryRun ? "Upgrade plan (dry run — nothing written)" : "Upgraded"}: ${dest}`,
      ...list(dryRun ? "Would add" : "Added", plan.add),
      ...list(dryRun ? "Would update" : "Updated", plan.update),
      ...list(dryRun ? "Would remove (no longer generated)" : "Removed (no longer generated)", legacyStatus === undefined ? [] : ["STATUS.md"]),
      ...list("Kept — project-owned, differs from the seed (compare by hand if you want its new wording)", plan.keep),
      `Unchanged: ${plan.same.length}`,
      ...(notes === null
        ? []
        : [
            "",
            "STATUS.md Notes — relocate these by hand (unit notes → that unit's sprint.md/dash.md; project-wide → project/roadmap.md or project/architecture.md):",
            notes,
          ]),
      "",
      plan.add.length + plan.update.length === 0 && legacyStatus === undefined
        ? "Already up to date — nothing to write."
        : dryRun
        ? "Re-run without --dry-run to apply."
        : `Next: run \`bun ~/.claude/scripts/status.ts ${targetRoot}\`, then review \`git diff -- ai-assistance/\` and commit.`,
    ].join("\n"),
  );
  process.exit(0);
}

if (existsSync(dest)) {
  die(
    `${dest} already exists — refusing to overwrite. ` +
      `To bring it up to the current seed, re-run with --upgrade (add --dry-run to preview).`,
  );
}

cpSync(SEED, dest, { recursive: true, filter: (s) => basename(s) !== ".DS_Store" });

console.log(`Scaffolded ai-assistance/ into ${targetRoot}`);
console.log("");
console.log("Next steps:");
console.log(
  "  1. Fill in ai-assistance/project/standards/tooling.md first " +
    "(the workflow references its quality-gate command).",
);
console.log(
  "  2. Then ai-assistance/project/purpose.md, architecture.md, roadmap.md, " +
    "and standards/{coding,testing}.md.",
);
console.log(
  "  3. Update the project name placeholders ([Project]) in every file " +
    "under project/ (including standards/).",
);
console.log(
  "  4. Plan your first sprint — the agents will pick up the convention automatically.",
);
