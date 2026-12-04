# Sprints

One directory per sprint, holding the sprint doc and all its nested phase/task/scenarios files. See [`../workflow/README.md`](../workflow/README.md) for the workflow itself and the per-level templates.

## Naming

Sprint directories use the pattern:

```
<id>-sprint-slug/
```

- `<id>` — UTC `YYYYMMDDHHmm`; `bun ~/.claude/scripts/unit-id.ts <sprint-slug>` prints the full dir name.
- `sprint-slug` — kebab-case short descriptor.
- Legacy `NNNN-slug/` dirs keep working; they sort before timestamped ones.

Example: `202612041530-core-feature/`.

Phases inside a sprint use `phase-NN-slug/`; tasks inside a phase use `task-NN-slug/`.

## Creating a new sprint

1. Create `sprints/<id>-slug/` (name from the unit-id script) and copy `../workflow/templates/sprint.md` into it as `sprint.md`.
2. Also copy `../workflow/templates/learnings.md` into it as `learnings.md` (starts empty; the reviewers and the developer append to it during the sprint — feeds the planning of later units).
3. Before filling in the sprint doc, read every `learnings.md` the status script lists under *Unread learnings* — especially *Feed-forward* and any un-crossed *Promotion candidates* — and record those units in *Learnings read*.
4. Fill in the sprint doc — high-level only, with *Owner* and *Roadmap entry* set (`—` for an off-roadmap sprint, planned from a description). See the template for what belongs and what doesn't.
5. Run `bun ~/.claude/scripts/status.ts <project-root>` — its *Warnings* flag a roadmap entry claimed by two sprints.
6. Have the developer review `sprint.md` before moving on to phase planning.
