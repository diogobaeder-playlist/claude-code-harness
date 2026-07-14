# Importing the development-workflow harness

This bundle installs a Claude Code development-workflow harness into `~/.claude/`. The
workflow is a sprint → phase → task planning chain with three human review gates (G1/G2/G3)
and an unattended build run between the last two; all state lives on disk under a project's
`ai-assistance/` tree.

**You are the installing agent.** Work through the steps below in order. **Recon first and
STOP on any blocker** — do not install past a policy or runtime problem. Install
**non-destructively** (back up before overwriting, merge settings rather than replace).
Finish by **reporting** what you did and found.

## Bundle layout

```
IMPORT.md               ← this file
MANIFEST                ← sha256 of every installed file (verify with: shasum -a 256 -c MANIFEST)
settings.harness.json   ← permission rules to MERGE into ~/.claude/settings.json
claude/                 ← mirrors ~/.claude/ ; its contents are what gets installed
  CLAUDE.md
  commands/*.md         ← /plan-sprint /plan-phase /build-phase /maintain /architect
  agents/*.md           ← explorer seam-mapper task-builder infra-builder task-reviewer phase-reviewer
  skills/scaffold-ai-assistance/SKILL.md
  scripts/*.ts + scripts/lib/*   ← status.ts, tick.ts, scaffold-ai-assistance.ts (+ tests)
  templates/ai-assistance/**     ← the language-agnostic project seed
```

---

## Step 1 — RECON (stop and report on a blocker)

1. **Managed-settings policy.** Read `/Library/Application Support/ClaudeCode/managed-settings.json`
   if it exists (macOS; on Linux check `/etc/claude-code/managed-settings.json`). Confirm it does
   **not** forbid user-level **custom agents**, **slash commands**, **skills**, a user
   `~/.claude/CLAUDE.md`, or adding `permissions.allow` rules. This harness uses **no hooks**, so
   hook policy is irrelevant. If policy blocks any of the above → **STOP and report**; the harness
   can't function without them.

2. **JS runtime for the scripts.** Run `command -v bun`. The three scripts
   (`status.ts`, `tick.ts`, `scaffold-ai-assistance.ts`) run on Bun.
   - Present → good.
   - Absent → the commands/agents/skill/templates still work, but deterministic bookkeeping
     (STATUS.md regeneration, checkbox ticking, scaffolding) won't. Report it and ask whether to
     install Bun (`brew install bun`) or hold. (A Python rewrite of the two bookkeeping scripts is
     the documented fallback but is **not** included in this bundle.)

3. **Available models — map the role pins.** The agents and `/architect` pin models in
   frontmatter; confirm each resolves on this install (direct Anthropic vs Bedrock/Vertex differ):
   - scouts `explorer`, `seam-mapper` → `haiku`
   - builders/reviewers `task-builder`, `infra-builder`, `task-reviewer`, `phase-reviewer` → `sonnet`
   - `commands/architect.md` → `fable`
   If a pin doesn't resolve (e.g. Fable isn't offered), edit that one `model:` frontmatter line to
   the closest available tier (e.g. `fable` → `opus`) and note the change in your report. The
   `/plan-*`, `/build-phase`, `/maintain` commands have **no** model pin — they inherit the session
   model — so they need no mapping.

Report the recon findings (policy, runtime, model mapping) before installing.

---

## Step 2 — INSTALL (non-destructive)

1. **Back up collisions.** For every file in `claude/` whose target already exists under `~/.claude/`,
   copy the existing one to `~/.claude/<path>.bak-<date>` first. Pay special attention to
   **`~/.claude/CLAUDE.md`**: if one already exists, do **not** overwrite it — append the contents of
   `claude/CLAUDE.md` (or tell the developer to merge) so their existing global instructions survive.

2. **Copy the tree.** Merge `claude/*` into `~/.claude/` (creating `commands/`, `agents/`, `skills/`,
   `scripts/`, `templates/` as needed). The harness filenames are specific, so this is additive apart
   from the collisions handled above.

3. **Merge permissions.** Add the entries in `settings.harness.json` → `permissions.allow` into
   `~/.claude/settings.json` `permissions.allow` (create the file/keys if absent; **dedupe**; never
   overwrite the whole file — the developer has their own theme/plugins/etc. there).

Do not install anything not listed in `MANIFEST`.

---

## Step 3 — SMOKE TEST

Run these and confirm each; report failures rather than papering over them.

1. **Unit tests** (if Bun present): `cd ~/.claude/scripts && bun test` → expect all green.
2. **Scripts against a throwaway project:**
   ```
   TMP=$(mktemp -d)
   bun ~/.claude/scripts/scaffold-ai-assistance.ts "$TMP"      # scaffolds ai-assistance/
   bun ~/.claude/scripts/status.ts "$TMP"                      # expect Stage: idle
   printf -- '- [ ] **H1**: x\n' > "$TMP/box.md"
   bun ~/.claude/scripts/tick.ts "$TMP/box.md" H1              # expect: ticked
   rm -rf "$TMP"
   ```
3. **Fresh session visibility.** In a new Claude Code session, confirm the five commands
   (`/plan-sprint`, `/plan-phase`, `/build-phase`, `/maintain`, `/architect`) and the six agents are
   listed. Note: newly-added custom agents may take a session refresh to register — if they don't
   appear immediately, restart the session.

There is **no source-edit hook** to test — this harness relies on prompt discipline plus the
task/phase reviewers to keep the orchestrator out of source files.

---

## Step 4 — REPORT

Summarize: files installed, files backed up (with paths), the settings keys merged, the recon
findings (managed-settings policy, Bun presence, model mapping incl. any `model:` edits you made),
and smoke-test results. Flag anything skipped and why.

---

## Re-importing later

On a subsequent import, run `shasum -a 256 -c MANIFEST` (from the bundle root, after a trial copy) or
compare against the installed files to find any the developer **locally modified** since last time —
back those up before overwriting so local edits are never silently lost. Files present under
`~/.claude/` but absent from `MANIFEST` are the developer's own additions; leave them untouched.

## Using the harness (once installed)

1. In a project without one, scaffold the convention: run the `scaffold-ai-assistance` skill (or
   `bun ~/.claude/scripts/scaffold-ai-assistance.ts <project-dir>`), then fill
   `ai-assistance/project/standards/tooling.md` first, then the rest of `project/`.
2. `/plan-sprint` → review the sprint plan (**G1**).
3. `/plan-phase` → review the phase plan and edit its **Behavior outline** (**G2**).
4. `/build-phase` → runs every task unattended, then stops for your review of the outcome (**G3**);
   return to `/plan-phase` for the next phase.

The full workflow is documented tool-neutrally in each scaffolded project at
`ai-assistance/workflow/README.md`.
