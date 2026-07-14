# Development Workflow

Work flows through two human-gated planning levels and one unattended execution run per phase. Each level produces one document that the next level consumes; a consumer reads only its parent doc plus the standards it needs — never the full sprint tree. This is what enforces evolutionary design: sprint planning never sees data models; task planning never sees the whole sprint.

## The three human gates

The developer reviews exactly three artefacts; everything between them runs unattended:

- **G1 — sprint plan.** `planner` mode writes `sprint.md`; the developer reviews goal, scope, acceptance criteria, and the Phase outline.
- **G2 — phase plan.** `planner` mode writes one `phase.md`; the developer reviews it and **edits the `## Behavior outline`** — the minimum set of observable behaviors the phase must deliver. This outline is the developer's steering wheel for the unattended run: every item is enforced downstream (scenario coverage tags, phase-review blocker on uncovered items).
- **G3 — phase outcome.** After `build` has run every task and the phase review is written into `phase.md`, the developer reviews the outcome, then returns to G2 for the next phase.

Between G2 and G3, `build` mode is the **phase-runner**: for each task it plans `task.md`, designs `scenarios.md` (TDD tasks), dispatches a builder, runs the quality gate, gets an automated task review, runs one bundled tidy pass on any fix-list, and moves on. It halts early only for real exceptions — a `REWORK` verdict, a blocked builder, a red quality gate after its stall budget, residual fix-list items, or a genuine question. A halt is a question for the developer, never a routine checkpoint.

## The stages (per phase, unattended)

1. **Task plan** — one cohesive unit of behavior; deliverable, dependencies, constraints, and a **Type** (`tdd` or `validator`). No scenarios, no signatures, no file paths for code that doesn't exist.
2. **Scenarios** (`tdd` tasks) — numbered Given/When/Then cases: happy paths (`H`), edge cases (`E`), error conditions (`X`). Each is a single behavior and gets one full Red-Green-Refactor cycle. Scenarios exercising a Behavior-outline item carry a coverage tag (`covers: B2`).
3. **Build** — one builder dispatch per task. `tdd` → task-builder runs every scenario red→green→refactor and ticks the boxes; `validator` → infra-builder drives the "Done when" validator checklist green.
4. **Quality gate** — the orchestrator itself runs the project's quality command (named in [`project/standards/tooling.md`](../project/standards/tooling.md)) after every `tdd` task, and re-runs validators after every `validator` task. A task never finishes red.
5. **Task review** — `task-reviewer` runs automatically after **every** task: scope adherence, correctness, coverage, code quality, plus *Outward* feed-forward notes. An `APPROVE WITH FIXES` verdict triggers one bundled tidy pass and a single re-review; `REWORK` halts the phase.
6. **Phase review** — after the last task, `phase-reviewer` checks the whole phase — including **Behavior-outline coverage** (every `Bn` exercised by at least one ticked scenario; uncovered = blocker). Its verdict is what the developer reads at G3.

### Strict one-at-a-time rule (unchanged)

Phases are never batch-planned: one `phase.md` exists beyond completed ones, planned only after the previous phase closes at G3 — so its plan can read the previous phase's *Outward* notes. Tasks are never batch-planned either: inside the run, `build` plans task N+1 only after task N's review closes, feeding on task N's *Outward* notes. **Automation removed the human pauses, not the serial discipline.**

## On-disk layout

```
sprints/
  NNNN-slug/
    sprint.md
    learnings.md
    phase-NN-slug/
      phase.md                  # incl. ## Behavior outline (B1, B2, …)
      task-NN-slug/
        task.md                 # incl. Type: tdd | validator
        scenarios.md            # tdd tasks only; scenarios may tag (covers: Bn)
```

Paths are the contract. At any point inside a phase, only one task directory beyond the completed ones exists — the current one.

## Feed-forward loop

- **Inside a task** — the builder may append `## Discovered during TDD` scenarios (provenance-tagged, cap ~3; a discovery implying a contract change halts the run instead).
- **Between tasks** — `task.md` review notes split into *Inward* (gaps in this task) and *Outward* (feed-forward); the next task's plan reads the previous task's *Outward* notes.
- **Between phases** — same split in `phase.md`; the next phase's plan (G2) reads the previous phase's *Outward* notes.
- **Between sprints** — each sprint's `learnings.md` is appended to by the reviewers and the developer; the next sprint's plan (G1) reads it. Structural items get promoted into `project/architecture.md` or `project/standards/*.md` and crossed off with a commit reference.

## Agent reading list

| Agent | Reads (project-specific) | Writes |
|---|---|---|
| `planner` (mode) | [`project/purpose.md`](../project/purpose.md), [`project/architecture.md`](../project/architecture.md), previous sprint's `learnings.md`, previous phase's *Outward* notes, the templates | `sprint.md` + empty `learnings.md` + sprint counter (G1); one `phase.md` per run (G2) |
| `build` (mode) | the active `phase.md` (Behavior outline + Task outline), previous task's *Outward* notes, [`project/standards/tooling.md`](../project/standards/tooling.md), the templates | one `task.md` + `scenarios.md` at a time; bookkeeping ticks; dispatches everything below |
| `task-builder` | its brief, the task's `task.md` + `scenarios.md`, [`standards/{coding,testing,tooling}.md`](../project/standards/) | tests + production code; scenario checkboxes; `## Discovered during TDD` appends |
| `infra-builder` | its brief, the task's `task.md`, [`standards/tooling.md`](../project/standards/tooling.md), [`project/architecture.md`](../project/architecture.md) | manifests / migrations / config / docs; "Done when" ticks |
| `task-reviewer` | the task dir, the phase's `phase.md`, [`standards/{coding,testing}.md`](../project/standards/), the git diff | review notes inline in `task.md`; structural items → sprint's `learnings.md` |
| `phase-reviewer` | the phase dir (all tasks + scenarios), the Behavior outline, [`project/architecture.md`](../project/architecture.md), standards, the git diff | review notes inline in `phase.md`; entries → `learnings.md` |
| `explorer` / `seam-mapper` | [`project/architecture.md`](../project/architecture.md) as the code map | chat reports only (read-only scouts) |

## Status file

[`STATUS.md`](../STATUS.md) answers "where did we stop?" at a glance. It is **generated**: `bun ~/.claude/scripts/status.ts <project-root>` derives everything above the Notes section from the sprints tree (stages: `sprint-planning | phase-planning | task-planning | scenarios-design | tdd | validation | task-review | post-review-fixes | rework | phase-review | sprint-complete | idle`). The agents run the script at planning writes and task boundaries; the developer may run it anytime. Only the `## Notes` section is preserved verbatim — that's the developer's space. Never hand-edit the generated part; fix the underlying files instead.
