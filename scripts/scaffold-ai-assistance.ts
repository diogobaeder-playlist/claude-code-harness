#!/usr/bin/env bun
// Scaffold the canonical `ai-assistance/` convention tree into a target project.
//
// Usage:
//   bun ~/.claude/scripts/scaffold-ai-assistance.ts <target-project-dir>
//
// Copies templates/ai-assistance/ (a genericized, language-agnostic seed) into
// <target-project-dir>/ai-assistance/. Refuses to overwrite an existing tree.
// After scaffolding, fill in project/standards/tooling.md first (the workflow
// references its quality-gate command), then the rest of project/.
import { cpSync, existsSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SEED = join(ROOT, "templates", "ai-assistance");

function die(msg: string): never {
  console.error(`error: ${msg}`);
  process.exit(1);
}

const targetArg = process.argv[2];
if (!targetArg) {
  die("usage: bun ~/.claude/scripts/scaffold-ai-assistance.ts <target-project-dir>");
}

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
if (existsSync(dest)) {
  die(
    `${dest} already exists — refusing to overwrite. ` +
      `Remove it first if you really mean to re-scaffold.`,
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
  "  3. Update the project name placeholders ([Project]) in STATUS.md and every file " +
    "under project/ (including standards/).",
);
console.log(
  "  4. Plan your first sprint — the agents will pick up the convention automatically.",
);
