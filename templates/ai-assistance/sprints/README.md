# Sprints

One directory per sprint, holding the sprint doc and all its nested phase/task/scenarios files. See [`../workflow/README.md`](../workflow/README.md) for the workflow itself and the per-level templates.

## Naming

Sprint directories use the pattern:

```
NNNN-sprint-slug/
```

- `NNNN` — zero-padded 4-digit number starting at `0001`.
- `sprint-slug` — kebab-case short descriptor.

Examples: `0001-bootstrap/`, `0002-core-feature/`, `0003-public-api/`.

Phases inside a sprint use `phase-NN-slug/`; tasks inside a phase use `task-NN-slug/`.

## Next sprint number

**Next**: `0001`

When you start a new sprint, use this number and then increment the value here. This keeps the sequence stable even if earlier sprint directories are removed. (The status script reconciles this counter upward from disk when it lags; the recorded value is a floor and is never regressed.)

## Creating a new sprint

1. Take the **Next sprint number** above.
2. Create `sprints/NNNN-slug/` and copy `../workflow/templates/sprint.md` into it as `sprint.md`.
3. Also copy `../workflow/templates/learnings.md` into it as `learnings.md` (starts empty; the reviewers and the developer append to it during the sprint — feeds the planning of the *next* sprint).
4. Before filling in the sprint doc, read the **previous** sprint's `learnings.md` (if one exists) — especially *Feed-forward* and any un-crossed *Promotion candidates*.
5. Fill in the sprint doc — high-level only. See the template for what belongs and what doesn't.
6. Increment **Next sprint number** in this file.
7. Update `../project/roadmap.md`: move the newly-opened sprint out of *Next* and promote the next entry into *Next* — a roadmap still listing an already-opened sprint under *Next* is a bug.
8. Regenerate the status file: `bun ~/.claude/scripts/status.ts <project-root>` (or your toolchain's equivalent).
9. Have the developer review `sprint.md` before moving on to phase planning.
