# Task: [Task Name]

**Parent**: `sprints/NNNN-slug/phase-NN-slug/phase.md` (or `dashes/NNNN-slug/dash.md`)
**Type**: tdd / validator

> This document describes **one cohesive unit of behavior**. The runner (`/build-phase` or `/build-dash`) routes on the
> **Type** field: `tdd` tasks get scenarios + the task-builder's red/green/refactor loop;
> `validator` tasks (manifests, migrations, config, docs, dependency bumps) go to the
> infra-builder and their acceptance gate is the validator checklist under "Done when".
> Do not include test scenarios, signatures, or implementation details. For `tdd` tasks the scenarios are designed in a separate `scenarios.md` *after* this plan is written.
> The principle: plans describe *what behavior* the system needs; tests describe *how to observe it*; code emerges to make the tests pass. Pushing names and signatures into the plan is BDUF and we avoid it.
>
> **Length**: every section below is bullets, one line each. No rationale paragraphs, no history, no restating the parent `phase.md` / `dash.md`.
>
> **Must NOT include**: method/class/function names, signatures, return types, or parameters
> for code that does not yet exist (names emerge from the test that calls them — not from the
> plan); test scenarios, test counts, fixture names; file paths for new files, code bodies,
> queries, manifest content; anything that tells the implementer *how* to write the code —
> only *what behavior* the system gains. Citing an existing class or file (already in the
> codebase) is fine — it's a reference, not a design decision.

## Behavior delivered

What capability or observable behavior the system gains when this task is done. Plain language, from a caller's point of view. **No signatures.**

Example phrasing:
- ✅ "The system can retrieve a user record by their ID, returning the record or signaling that no such user exists."
- ❌ "Implement `UserRepository.find_by_id(user_id) -> User | None`."

## Dependencies

Existing code, data, or external systems this task leans on. Reference by what they *do*, not by signatures of code that hasn't been written yet.

## Constraints & invariants

Non-obvious *what*-level facts the implementer must respect (consistency requirements, ordering rules, performance bounds, security boundaries). Not *how* to satisfy them.

## Done when

For `tdd` tasks:

- [ ] All scenarios in `scenarios.md` pass.
- [ ] Coverage for the new code meets the project's coverage bar (see `project/standards/coding.md`).
- [ ] The project's quality gate (the command named in `project/standards/tooling.md`) passes.
- [ ] Task review completed by `task-reviewer`.

For `validator` tasks, replace the first **three** items with the validator checklist — one line per validator command that must exit clean (e.g. `docker compose config`, `alembic upgrade --sql`, `markdownlint docs/`); the validators *are* the quality gate, so there is no separate quality-gate line. A checklist item that satisfies an item from the parent phase's or dash's Behavior outline ends with a coverage tag, exactly like a scenario would: `- [ ] terraform validate exits clean (covers: B3)`. Keep the task-review line — it is ticked at task close, after the verdict.

## Task review notes

(Reserved for `task-reviewer`, which appends its full review here when the task's scenarios or validator checklist go green: Scope adherence, Correctness, Test coverage, Code quality, **Inward** — what shipped and what's missing inside this task's scope, **Outward** — feed-forward the next task's planning must read, Blockers, Recommendations, Verdict — plus a `## Fix-list` section when the verdict is APPROVE WITH FIXES. Do not pre-fill anything here; the next task's plan reads this section's *Outward* items.)
