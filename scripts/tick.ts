#!/usr/bin/env bun
// Checkbox bookkeeping for the ai-assistance/ workflow docs. Progress is
// recorded by running this script, never by an agent hand-editing markdown.
//
//   bun ~/.claude/scripts/tick.ts <file> <pattern>                    flip [ ] → [x]
//   bun ~/.claude/scripts/tick.ts <file> <pattern> --untick           flip [x] → [ ]
//   bun ~/.claude/scripts/tick.ts <file> <pattern> --strike [reason]  tick + strike through
//
// Idempotent and ID-aware: `H1` matches `**H1**` but never `**H10**`, and
// re-running any mode after it already applied is a no-op. `--strike` records
// a neutralized scenario (dropped/rejected): the box is ticked so bookkeeping
// closes, the text is wrapped in `~~…~~`, and the reason is appended — struck
// scenarios never count toward Behavior-outline coverage.
import { readFileSync, writeFileSync } from "node:fs";

const UNCHECKED = /^(\s*[-*]\s*)\[ \](\s?)(.*)$/;
const CHECKED = /^(\s*[-*]\s*)\[[xX]\](\s?)(.*)$/;
const ANY_BOX = /^(\s*[-*]\s*)\[[ xX]\](\s?)(.*)$/;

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

export type TickMode = "tick" | "untick" | "strike";

export interface TickResult {
  content: string;
  changed: boolean;
  /** "ticked" | "unticked" | "struck" | "already" (already in the target state) | "nomatch" */
  outcome: "ticked" | "unticked" | "struck" | "already" | "nomatch";
  line?: string;
  /** How many candidate lines matched the pattern (ambiguity signal when > 1). */
  matches: number;
}

export function tickCheckbox(
  content: string,
  pattern: string,
  mode: TickMode = "tick",
  reason?: string,
): TickResult {
  const lines = content.split("\n");
  const candidateRe = mode === "untick" ? CHECKED : mode === "strike" ? ANY_BOX : UNCHECKED;

  const candidates: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(candidateRe);
    if (!m || !lineMatches(lines[i], pattern)) continue;
    if (mode === "strike" && m[3].includes("~~")) continue; // already struck
    candidates.push(i);
  }

  if (candidates.length > 0) {
    const i = candidates[0];
    const m = lines[i].match(candidateRe)!;
    if (mode === "tick") {
      lines[i] = `${m[1]}[x]${m[2]}${m[3]}`;
    } else if (mode === "untick") {
      lines[i] = `${m[1]}[ ]${m[2]}${m[3]}`;
    } else {
      const struck = `~~${m[3].trim()}~~${reason ? ` — ${reason}` : ""}`;
      lines[i] = `${m[1]}[x] ${struck}`;
    }
    const outcome = mode === "tick" ? "ticked" : mode === "untick" ? "unticked" : "struck";
    return {
      content: lines.join("\n"),
      changed: true,
      outcome,
      line: lines[i].trim(),
      matches: candidates.length,
    };
  }

  // No actionable match — is a matching line already in the target state?
  // (keeps every mode idempotent)
  const already = lines.some((l) => {
    const m = l.match(ANY_BOX);
    if (!m || !lineMatches(l, pattern)) return false;
    if (mode === "tick") return /\[[xX]\]/.test(l);
    if (mode === "untick") return UNCHECKED.test(l);
    return m[3].includes("~~"); // strike
  });
  return {
    content,
    changed: false,
    outcome: already ? "already" : "nomatch",
    matches: 0,
  };
}

export interface ParsedArgs {
  file?: string;
  pattern?: string;
  mode: TickMode;
  reason?: string;
  /** Set when the invocation is malformed; the CLI prints usage + this and exits 1. */
  error?: string;
}

export function parseArgs(argv: string[]): ParsedArgs {
  const flagIdx = argv.findIndex((a) => a === "--untick" || a === "--strike");
  let mode: TickMode = "tick";
  let reason: string | undefined;
  let positional = argv;
  let error: string | undefined;
  if (flagIdx !== -1) {
    mode = argv[flagIdx] === "--untick" ? "untick" : "strike";
    const trailing = argv.slice(flagIdx + 1);
    if (mode === "strike") {
      reason = trailing.join(" ") || undefined;
    } else if (trailing.length > 0) {
      error = `unexpected arguments after --untick: ${trailing.join(" ")}`;
    }
    positional = argv.slice(0, flagIdx);
  }
  const [file, ...patternParts] = positional;
  const pattern = patternParts.join(" ") || undefined;
  if (!error && (!file || !pattern)) error = "missing <file> or <pattern>";
  return { file, pattern, mode, reason, error };
}

if (import.meta.main) {
  const { file, pattern, mode, reason, error } = parseArgs(process.argv.slice(2));
  if (error || !file || !pattern) {
    console.error(
      "usage: bun ~/.claude/scripts/tick.ts <file> <pattern> [--untick | --strike [reason]]" +
        (error ? `\nerror: ${error}` : ""),
    );
    process.exit(1);
  }
  let before: string;
  try {
    before = readFileSync(file, "utf8");
  } catch (e) {
    console.error(`error: cannot read ${file}: ${(e as NodeJS.ErrnoException).code ?? e}`);
    process.exit(1);
  }
  const result = tickCheckbox(before, pattern, mode, reason);
  if (result.changed) writeFileSync(file, result.content);
  const report = {
    ticked: `ticked: ${result.line}`,
    unticked: `unticked: ${result.line}`,
    struck: `struck: ${result.line}`,
    already: `already ${mode === "untick" ? "unchecked" : mode === "strike" ? "struck" : "ticked"} — no change (pattern "${pattern}")`,
    nomatch: `no matching checkbox for "${pattern}" in ${file} (mode: ${mode})`,
  }[result.outcome];
  console.log(report);
  if (result.matches > 1) {
    console.log(`warning: ${result.matches} lines matched — changed only the first`);
  }
  if (result.outcome === "nomatch") process.exit(1);
}
