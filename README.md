# Dev-workflow harness for Claude Code

A sprint → phase → task development workflow for Claude Code: two human-gated planning
levels (`/plan-sprint` → G1, `/plan-phase` → G2), one unattended build run per phase
(`/build-phase` → G3), plus the **dash** — a standalone, phase-sized unit outside any
sprint (`/plan-dash` → review, `/build-dash` → review) — `/maintain` (fix-lists, drift,
one-shots) and `/architect` (architecture docs and design notes). Six subagents do the work: `explorer` and
`seam-mapper` scout read-only, `task-builder` and `infra-builder` write source/artefacts,
`task-reviewer` and `phase-reviewer` review. All project state lives on disk in each
project's `ai-assistance/` tree; deterministic bookkeeping runs on Bun scripts.

**Agents never commit.** A phase or dash run leaves its changes uncommitted; the developer
reviews the diff at the closing gate and commits.

## What's tracked here

- `CLAUDE.md` — cross-cutting house rules for the workflow
- `commands/` — the seven slash commands
- `agents/` — the six subagents
- `procedures/task-cycle.md` — the per-task cycle shared by `/build-phase` and `/build-dash`
- `skills/scaffold-ai-assistance/` — seeds (or `--upgrade`s) a project's `ai-assistance/` tree
- `scripts/` — `status.ts` (print derived project status), `unit-id.ts` (timestamped
  sprint/dash dir name), `tick.ts` (checkbox bookkeeping:
  tick / `--untick` / `--strike`), `scaffold-ai-assistance.ts`, `export-bundle.ts`,
  `export-plugin.ts` (regenerate the `sac` plugin) (+ `bun test` suites under `scripts/`)
- `templates/ai-assistance/` — the language-agnostic seed the scaffold copies
- `settings.json` — permissions (harness scripts, tests/lint/build, read-only git;
  `git commit`/`git push` denied by design)

Everything else under `~/.claude/` (transcripts, caches, plugins, credentials) is
untracked via the allowlist `.gitignore`.

## Installing

**Via git clone** (this repo as your `~/.claude`): clone, then check `settings.json` —
it already carries the permission set that the export bundle ships separately.

**Via export bundle** (for teammates): run
`bun ~/.claude/scripts/export-bundle.ts` and hand over the zip — it contains
`IMPORT.md` (an executable brief for the installing agent), a sha256 `MANIFEST`, and
`settings.harness.json` to merge. The bundle refuses to build if the script tests fail
or the leakage audit finds personal paths/secrets.

## Using it

1. In a project: run the `scaffold-ai-assistance` skill, then fill in
   `ai-assistance/project/standards/tooling.md` first (quality-gate command), then the
   rest of `project/`.
2. `/plan-sprint <roadmap entry or description>` (a description makes an off-roadmap
   sprint) → review `sprint.md` (G1).
3. `/plan-phase` → review `phase.md`, edit its **Behavior outline** (G2).
4. `/build-phase` → unattended run; at G3 review the outcome **and the uncommitted
   diff**, commit it yourself, back to step 3.
5. Outside a sprint, for phase-sized work (3–6 tasks): `/plan-dash <what>` → edit the
   dash's Behavior outline → `/build-dash` → review the uncommitted diff and commit.
   Smaller → `/maintain`; bigger → a sprint.
6. `/maintain` for leftovers; `/architect` for design work.

Sprints and dashes are named `<UTC YYYYMMDDHHmm>-slug`, so developers can open units
concurrently; phase/dash planning and builds refuse while another unit's changes sit
uncommitted in the same working tree.

After a harness update, bring an existing project up to the current seed (e.g. the
`dashes/` tree) with `bun ~/.claude/scripts/scaffold-ai-assistance.ts <project-dir> --upgrade`.

`bun ~/.claude/scripts/status.ts <project-root> [--unit <ref>]` prints (writes nothing)
where every open unit stopped and which command is next.
