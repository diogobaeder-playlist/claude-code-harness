# Phase: [Phase Name]

**Sprint**: `sprints/NNNN-slug/sprint.md`

> This document describes **one application layer's contribution to the sprint**. It is the
> last thing the developer reviews (gate G2) before the phase-runner runs every task
> unattended — the **Behavior outline** below is the developer's steering wheel for that run.
> Do not include specific test scenarios (→ `scenarios.md`), signatures, or names of code that does not yet exist. Tasks describe *what behavior*, not *what code shape*.
> **Keep it skimmable**: bullets, one line each. No rationale paragraphs, no history, no restating `sprint.md`. A decision is a short phrase.

## Layer focus

Pick one: infrastructure / domain / service / repository / API / UI.

## Goal

What this phase contributes to the sprint, in one or two sentences.

## In scope

Capabilities or behaviors this phase contributes — what the system can do after the phase that it couldn't do before. Reference existing code by name where useful; do **not** name new classes, modules, tables, or endpoints. Those decisions belong to test-writing time.

- Capability A — what becomes possible.
- Capability B — what becomes possible.

## Out of scope

What this phase explicitly does not do — often things deferred to a later phase.

- Item
- Item

## Dependencies

Which prior phases must be complete, or which external systems must be available, before this phase can start.

## Behavior outline

The **minimum** set of observable behaviors this phase must deliver — the floor, not the ceiling. One line each, caller's point of view, no code shapes. The developer edits this section freely at review time; every item is then enforced: each `tdd` task's `scenarios.md` tags which items its scenarios cover (`covers: B2`), each `validator` task may tag items on its "Done when" checklist the same way, and the phase review treats an item covered by neither as a blocker. Struck-through scenarios never count as coverage.

- **B1**: [the system <observable behavior>]
- **B2**: ...

## Task outline

An ordered list of tasks, each with a one-line purpose. Details live in each task's own document.

Phrase each entry as the *behavior the task delivers*, from a caller's point of view. Do **not** phrase tasks as scenario-shaped validations ("validates that…", "confirms that…", "verifies X under Y") — scenario design happens later, per task, during the build run. Keep entries to a single line; if you need a paragraph, you're drifting into task-level detail that belongs in `task.md`. Append `(validator)` to entries that are validator-driven rather than TDD (manifests, migrations, config, docs, dependency bumps).

1. **task-01-slug** — one-line purpose (what the system can do after this task that it couldn't before).
2. **task-02-slug** — one-line purpose. (validator)

## Exit criteria

Observable conditions for considering the phase done. The phase-runner ticks each line it has verified when the phase closes at G3.

- [ ] All `tdd` tasks' `scenarios.md` files checked off and all validator checklists green.
- [ ] The project's quality gate (the command named in `project/standards/tooling.md`) passes.
- [ ] Phase review completed by `phase-reviewer`.

## Phase review notes

(Reserved for `phase-reviewer`, which appends its full review here at the end of the phase: Scope adherence, Architecture, Correctness, Test coverage, Behavior outline coverage, Code quality, **Inward** — what shipped and what's missing inside this phase's scope, **Outward** — feed-forward the next phase's planning must read, Blockers, Recommendations, Verdict — plus a `## Fix-list` section when the verdict is APPROVE WITH FIXES. Do not pre-fill anything here; the next phase's plan (G2) reads this section's *Outward* items, and cross-sprint or structural learnings go to the sprint's `learnings.md`.)
