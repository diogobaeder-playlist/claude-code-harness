# Development Workflow

Work flows through two human-gated planning levels and one unattended execution run per phase. Each level produces one document that the next level consumes; a consumer reads only its parent doc plus the standards it needs — never the full sprint tree. This is what enforces evolutionary design: sprint planning never sees data models; task planning never sees the whole sprint.

In this toolchain the levels are driven by slash commands: `/plan-sprint` (G1), `/plan-phase` (G2), `/build-phase` (the unattended run to G3), plus `/plan-dash` / `/build-dash` (standalone phase-sized work — see *Dashes*), `/maintain` (fix-lists, drift, one-shots) and `/architect` (architecture docs and design notes) outside the run.

## The three human gates

The developer reviews exactly three artefacts; everything between them runs unattended:

- **G1 — sprint plan.** `/plan-sprint` writes `sprint.md`; the developer reviews goal, scope, acceptance criteria, and the Phase outline.
- **G2 — phase plan.** `/plan-phase` writes one `phase.md`; the developer reviews it and **edits the `## Behavior outline`** — the minimum set of observable behaviors the phase must deliver. This outline is the developer's steering wheel for the unattended run: every item is enforced downstream (coverage tags on scenarios or validator checklist items, phase-review blocker on uncovered items).
- **G3 — phase outcome.** After `/build-phase` has run every task and the phase review is written into `phase.md`, the developer reviews the outcome — **including the uncommitted working-tree diff** — commits it, then returns to G2 for the next phase.

Between G2 and G3, `/build-phase` is the **phase-runner**: for each task it plans `task.md`, designs `scenarios.md` (TDD tasks), dispatches a builder, runs the quality gate, gets an automated task review, runs one bundled tidy pass on any fix-list, and moves on. It halts early only for real exceptions — a `REWORK` verdict, a blocked builder, a red quality gate after its stall budget, residual fix-list items, or a genuine question. A halt is a question for the developer, never a routine checkpoint.

**Version control**: nothing in the run commits. Agents never run `git commit` or `git push`; the whole phase accumulates as uncommitted changes that the developer reviews and commits at G3. Rolling back a bad run means discarding those uncommitted changes (or rewinding the session's checkpoint history) — the last commit is always the previous gate.

## The stages (per phase, unattended)

1. **Task plan** — one cohesive unit of behavior; deliverable, dependencies, constraints, and a **Type** (`tdd` or `validator`). No scenarios, no signatures, no file paths for code that doesn't exist.
2. **Scenarios** (`tdd` tasks) — numbered Given/When/Then cases: happy paths (`H`), edge cases (`E`), error conditions (`X`). Each is a single behavior and gets one full Red-Green-Refactor cycle. Scenarios exercising a Behavior-outline item carry a coverage tag (`covers: B2`); `validator` tasks carry the same tags on their "Done when" checklist items instead.
3. **Build** — one builder dispatch per task. `tdd` → task-builder runs every scenario red→green→refactor and ticks the boxes; `validator` → infra-builder drives the "Done when" validator checklist green.
4. **Quality gate** — the orchestrator itself runs the project's quality command (named in [`project/standards/tooling.md`](../project/standards/tooling.md)) after every `tdd` task, and re-runs validators after every `validator` task (for validator tasks the validators *are* the gate). A task never finishes red.
5. **Task review** — `task-reviewer` runs automatically after **every** task: scope adherence, correctness, coverage, code quality, plus *Outward* feed-forward notes. An `APPROVE WITH FIXES` verdict triggers one bundled tidy pass and a single re-review; `REWORK` halts the phase.
6. **Phase review** — after the last task, `phase-reviewer` checks the whole phase — including **Behavior-outline coverage** (every `Bn` exercised by at least one ticked scenario or ticked, tagged validator item; uncovered = blocker). Its verdict is what the developer reads at G3.

### Strict one-at-a-time rule (unchanged)

Phases are never batch-planned: one `phase.md` exists beyond completed ones, planned only after the previous phase closes at G3 — so its plan can read the previous phase's *Outward* notes. Tasks are never batch-planned either: inside the run, `/build-phase` plans task N+1 only after task N's review closes, feeding on task N's *Outward* notes. **Automation removed the human pauses, not the serial discipline.**

## On-disk layout

```
sprints/
  <id>-slug/                    # id: UTC YYYYMMDDHHmm from `bun ~/.claude/scripts/unit-id.ts <slug>`
    sprint.md
    learnings.md
    phase-NN-slug/
      phase.md                  # incl. ## Behavior outline (B1, B2, …)
      task-NN-slug/
        task.md                 # incl. Type: tdd | validator
        scenarios.md            # tdd tasks only; scenarios may tag (covers: Bn)
```

Paths are the contract. At any point inside a phase, only one task directory beyond the completed ones exists — the current one.

## Dashes

A **dash** is one phase's worth of work (3–6 tasks) with no sprint around it — a fix needing new tests, a small feature, a behavior-changing refactor. Too small for a dash → `/maintain`; too big → a sprint.

- `/plan-dash` writes `dashes/<id>-slug/dash.md` (phase shape, incl. **Behavior outline**) + an empty `learnings.md`, then stops; the developer edits the outline.
- `/build-dash` runs the same per-task cycle as `/build-phase` (both read `~/.claude/procedures/task-cycle.md`), then `phase-reviewer` writes `## Dash review notes`; hard stop, the developer reviews and commits.
- **Working-tree gate**: planning and build commands refuse while `git status --porcelain` shows uncommitted changes under another unit's dir — two units' diffs never mix. Units in separate clones or worktrees run concurrently.
- Feed-forward: `/plan-sprint` and `/plan-dash` read every `learnings.md` under the status script's *Unread learnings* and record those units in the new doc's *Learnings read*.

```
dashes/
  README.md                   # naming convention
  <id>-slug/
    dash.md
    learnings.md
    task-NN-slug/{task.md,scenarios.md}
```

## Feed-forward loop

- **Inside a task** — the builder may append `## Discovered during TDD` scenarios (provenance-tagged, cap ~3; a discovery implying a contract change halts the run instead).
- **Between tasks** — `task.md` review notes split into *Inward* (gaps in this task) and *Outward* (feed-forward); the next task's plan reads the previous task's *Outward* notes. The builder's report also carries a *Feed-forward* line; the orchestrator appends those items to the sprint's `learnings.md`.
- **Between phases** — same split in `phase.md`, written by the `phase-reviewer`; the next phase's plan (G2) reads the previous phase's *Outward* notes.
- **Between sprints** — each sprint's `learnings.md` is appended to by both reviewers, the orchestrator (builder feed-forward), and the developer; the next sprint's plan (G1) reads it. Structural items get promoted into `project/architecture.md` or `project/standards/*.md` and crossed off with a pointer to the destination (the developer's commit at the next gate carries the move).

## Agent reading list

| Agent | Reads (project-specific) | Writes |
|---|---|---|
| `/plan-sprint` | [`project/roadmap.md`](../project/roadmap.md) entry or the developer's description for an off-roadmap sprint (what the sprint is), [`project/purpose.md`](../project/purpose.md), [`project/architecture.md`](../project/architecture.md), the *Unread learnings*, the templates | `sprint.md` + empty `learnings.md` (G1) |
| `/plan-phase` | the sprint's `sprint.md`, previous phase's *Outward* notes, [`project/architecture.md`](../project/architecture.md), the templates | one `phase.md` per run (G2) |
| `/build-phase` | the active `phase.md` (Behavior outline + Task outline), previous task's *Outward* notes, [`project/standards/{tooling,testing}.md`](../project/standards/), the templates | one `task.md` + `scenarios.md` at a time; bookkeeping ticks; `learnings.md` feed-forward appends; dispatches everything below |
| `/plan-dash` | the status script (gate check, *Unread learnings*), [`project/architecture.md`](../project/architecture.md), the templates | one `dashes/<id>-slug/dash.md` + empty `learnings.md` |
| `/build-dash` | the dash's `dash.md`, previous task's *Outward* notes, [`project/standards/{tooling,testing}.md`](../project/standards/), the templates | same as `/build-phase`, inside the dash dir; feed-forward to the dash's `learnings.md` |
| `/maintain` | the status script, open fix-lists | nothing directly (scripts do bookkeeping; builders do the work) |
| `/architect` | `project/*.md`, the codebase via scouts | [`project/architecture.md`](../project/architecture.md) + `project/design/*.md` |
| `task-builder` | its brief, the task's `task.md` + `scenarios.md`, [`standards/{coding,testing,tooling}.md`](../project/standards/) | tests + production code; scenario checkboxes; `## Discovered during TDD` appends; its own fix-list ticks |
| `infra-builder` | its brief, the task's `task.md`, [`standards/tooling.md`](../project/standards/tooling.md), [`project/architecture.md`](../project/architecture.md) | manifests / migrations / config / docs; "Done when" ticks; its own fix-list ticks |
| `task-reviewer` | the task dir, the phase's `phase.md`, [`standards/{coding,testing}.md`](../project/standards/), the diff scoped by its brief | review notes inline in `task.md`; structural items → sprint's `learnings.md` |
| `phase-reviewer` | the phase dir (all tasks + scenarios), the Behavior outline, [`project/architecture.md`](../project/architecture.md), standards, the diff scoped by its brief | review notes (incl. *Inward*/*Outward*) inline in `phase.md`; structural items → sprint's `learnings.md` |
| `explorer` / `seam-mapper` | [`project/architecture.md`](../project/architecture.md) as the code map | chat reports only (read-only scouts) |

## Status

`bun ~/.claude/scripts/status.ts <project-root>` answers "where did we stop?" — it **prints** (writes nothing) a report derived from the sprints and dashes trees: *Open units* (stage, owner, position, and a *Next action* naming the command that owns the next step), one block per open unit, *Sprint status*, *Dash status*, *Roadmap claims*, *Unread learnings*, *Warnings*. `--unit <ref>` prints just that unit's block. Stages: `sprint-planning | phase-planning | dash-planning | task-planning | scenarios-design | tdd | validation | task-review | post-review-fixes | rework | phase-review | dash-review | sprint-complete | dash-complete`. Agents run it whenever they need the state; the developer may run it anytime. To change what it reports, fix the underlying files.
