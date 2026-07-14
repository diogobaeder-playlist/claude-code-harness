# Task: [Task Name]

**Phase**: `sprints/NNNN-slug/phase-NN-slug/phase.md`
**Type**: tdd / validator
**Status**: ❌ Not Started / 🔄 In Progress / ✅ Completed

> This document describes **one cohesive unit of behavior**. `build` routes on the **Type**
> field: `tdd` tasks get scenarios + the task-builder's red/green/refactor loop; `validator`
> tasks (manifests, migrations, config, docs, dependency bumps) go to the infra-builder and
> their acceptance gate is the validator checklist under "Done when".
> Do not include test scenarios, signatures, or implementation details. For `tdd` tasks the scenarios are designed in a separate `scenarios.md` *after* this plan is written.
> The principle: plans describe *what behavior* the system needs; tests describe *how to observe it*; code emerges to make the tests pass. Pushing names and signatures into the plan is BDUF and we avoid it.

## Must NOT include

- Method/class/function names, signatures, return types, or parameters for code that does not yet exist. Names emerge from the test that calls them — not from the plan.
- Test scenarios, test counts, fixture names.
- File paths for new files, code bodies, queries, manifest content.
- Anything that tells the implementer *how* to write the code — only *what behavior* the system gains.

If you cite an existing class or file (already in the codebase), that's fine — it's a reference, not a design decision. New code shapes are decided at test-writing time.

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

For `validator` tasks, replace the first two items with the validator checklist — one line per validator command that must exit clean (e.g. `docker compose config`, `alembic upgrade --sql`, `markdownlint docs/`).

## Task review notes

(Filled by `task-reviewer` when the task's last scenario goes green. Split into two kinds of findings.)

### Inward — what shipped and what's missing

What got built, what's weaker than expected, follow-up cleanups that stay *inside this task's scope* (or fold into the next refactor pass).

- ...

### Outward — feed-forward to later tasks

Things discovered here that **the planning of the next task must read**: new constraints, invariants, shared fixtures, scenarios that belong to a later task, assumptions that turned out wrong. Each item names the target ("→ next task in this phase", a specific later task, or "→ any task touching X"). Cross-phase or structural learnings are promoted to the phase's outward notes or the sprint's `learnings.md`, not duplicated here.

- **→ next task**: ...
- **→ any task using X**: ...
