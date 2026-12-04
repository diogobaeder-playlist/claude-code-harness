# Dash: [Dash Name]

**Owner**: <`git config user.name` of whoever opened the dash>
**Learnings read**: <comma-separated refs whose `learnings.md` fed this plan, e.g. `sprints/<dir>, dashes/<dir>`; `—` if none>

> A **dash** is one phase's worth of work with no sprint around it — a standalone fix, small feature, or behavior-changing refactor. This document is the last thing the developer reviews before `/build-dash` runs every task unattended — the **Behavior outline** below is the developer's steering wheel for that run.
> Do not include specific test scenarios (→ `scenarios.md`), signatures, or names of code that does not yet exist. Tasks describe *what behavior*, not *what code shape*.
> **Keep it skimmable**: bullets, one line each. No rationale paragraphs, no history. A decision is a short phrase.

## Goal

What this dash delivers, in one or two sentences.

## In scope

Capabilities or behaviors the system gains — what it can do after the dash that it couldn't before. Reference existing code by name where useful; do **not** name new classes, modules, tables, or endpoints.

- Capability A — what becomes possible.

## Out of scope

- Item

## Dependencies

Existing code, external systems, or prior work this dash leans on.

## Behavior outline

The **minimum** set of observable behaviors this dash must deliver — the floor, not the ceiling. One line each, caller's point of view, no code shapes. The developer edits this section freely at review time; every item is then enforced: each `tdd` task's `scenarios.md` tags which items its scenarios cover (`covers: B2`), each `validator` task may tag items on its "Done when" checklist the same way, and the dash review treats an item covered by neither as a blocker. Struck-through scenarios never count as coverage.

- **B1**: [the system <observable behavior>]
- **B2**: ...

## Task outline

An ordered list of tasks, each with a one-line purpose, phrased as the *behavior the task delivers* from a caller's point of view — never scenario-shaped ("validates that…"). Append `(validator)` to entries that are validator-driven rather than TDD (manifests, migrations, config, docs, dependency bumps).

1. **task-01-slug** — one-line purpose.
2. **task-02-slug** — one-line purpose. (validator)

## Exit criteria

The dash-runner ticks each line it has verified when the dash closes.

- [ ] All `tdd` tasks' `scenarios.md` files checked off and all validator checklists green.
- [ ] The project's quality gate (the command named in `project/standards/tooling.md`) passes.
- [ ] Dash review completed by `phase-reviewer`.

## Dash review notes

(Reserved for `phase-reviewer`, which appends its full review here at the end of the dash — same structure as a phase review, plus a `## Fix-list` section when the verdict is APPROVE WITH FIXES. Do not pre-fill anything here; structural learnings go to this dash's `learnings.md`.)
