# Scenarios: [Task Name]

**Task**: `sprints/NNNN-slug/phase-NN-slug/task-NN-slug/task.md` (or `dashes/NNNN-slug/task-NN-slug/task.md`)

> Each scenario describes **a single behavior**. Each scenario gets one full Red-Green-Refactor cycle. If a scenario has two "Act" steps, split it.
>
> **Coverage tags**: a scenario that exercises an item from the parent phase's or dash's Behavior outline ends with `(covers: B2)` (multiple: `(covers: B2, B3)`). Not every scenario needs a tag, but before the phase/dash review every outline item must be covered by at least one **ticked** scenario or one ticked validator "Done when" item carrying the same tag — an item covered by neither is a blocker. Struck-through scenarios never count as coverage.

## Happy paths

- [ ] **H1**: [describe the expected behavior in one sentence — input → observable outcome] (covers: B1)
- [ ] **H2**: ...

## Edge cases

- [ ] **E1**: [boundary condition — empty input, max value, duplicate, etc.]
- [ ] **E2**: ...

## Error conditions

- [ ] **X1**: [invalid input / upstream failure / violated precondition — and what should happen]
- [ ] **X2**: ...

## Notes

Anything that applies to all scenarios (fixtures to reuse, fakes to share, ordering constraints).

## Discovered during TDD

> Scenarios found mid-loop (while writing a test, implementing, or refactoring) are appended here rather than merged into the sections above. Each is tagged with provenance so the origin is auditable. They still get a full Red-Green-Refactor cycle and do **not** need a new developer review — the task plan is unchanged.
>
> **Cap**: if more than ~3 discovered scenarios accumulate, or any of them implies a change to the task's public contract as described in `task.md`'s *Behavior delivered*, stop and reopen task planning instead of continuing to append. Belongs-elsewhere scenarios (new task, later phase) go on the builder report's *Feed-forward* line — the orchestrator appends them to the sprint's (or dash's) `learnings.md` § Feed-forward — not here.

- [ ] **D1** (discovered during [H2 | X1 | refactor of …]): [behavior]
- [ ] **D2** ...
