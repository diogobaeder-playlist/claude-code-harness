#!/usr/bin/env bun
// Flip the first UNCHECKED checkbox matching a pattern from `[ ]` to `[x]`.
//
//   bun tick.ts <file> <pattern>
//
// Idempotent and ID-aware: `H1` matches `**H1**` but never `**H10**`, so
// re-running after the box is already ticked is a no-op. Progress is recorded
// by running this script, never by an agent hand-editing markdown.
import { readFileSync, writeFileSync } from "node:fs";

const UNCHECKED = /^(\s*[-*]\s+)\[ \](.*)$/;

/** Is the pattern an ID token like H1 / E2 / X3 / B1 / D4? */
function isId(pattern: string): boolean {
  return /^[A-Za-z]+\d+$/.test(pattern);
}

function lineMatches(text: string, pattern: string): boolean {
  if (isId(pattern)) {
    // Whole-token match so H1 can't tick H10 (no boundary between "1" and "0").
    const re = new RegExp(`\\b${pattern}\\b(?![0-9])`, "i");
    return re.test(text);
  }
  return text.toLowerCase().includes(pattern.toLowerCase());
}

export interface TickResult {
  content: string;
  changed: boolean;
  /** "ticked" | "already" (a checked match existed) | "nomatch" */
  outcome: "ticked" | "already" | "nomatch";
  line?: string;
}

export function tickCheckbox(content: string, pattern: string): TickResult {
  const lines = content.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(UNCHECKED);
    if (m && lineMatches(lines[i], pattern)) {
      lines[i] = `${m[1]}[x]${m[2]}`;
      return { content: lines.join("\n"), changed: true, outcome: "ticked", line: lines[i].trim() };
    }
  }
  // No unchecked match — was it already ticked? (keeps the run idempotent)
  const alreadyChecked = content
    .split("\n")
    .some((l) => /^\s*[-*]\s+\[[xX]\]/.test(l) && lineMatches(l, pattern));
  return {
    content,
    changed: false,
    outcome: alreadyChecked ? "already" : "nomatch",
  };
}

if (import.meta.main) {
  const [file, ...patternParts] = process.argv.slice(2);
  const pattern = patternParts.join(" ");
  if (!file || !pattern) {
    console.error("usage: bun tick.ts <file> <pattern>");
    process.exit(1);
  }
  const before = readFileSync(file, "utf8");
  const result = tickCheckbox(before, pattern);
  if (result.changed) writeFileSync(file, result.content);
  const report = {
    ticked: `ticked: ${result.line}`,
    already: `already ticked — no change (pattern "${pattern}")`,
    nomatch: `no unchecked checkbox matching "${pattern}" in ${file}`,
  }[result.outcome];
  console.log(report);
  if (result.outcome === "nomatch") process.exit(1);
}
