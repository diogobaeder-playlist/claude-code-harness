# Learnings: [Sprint or Dash Name]

**Sprint**: `sprints/<id>-slug/sprint.md` (or **Dash**: `dashes/<id>-slug/dash.md`)

> Append-only log of things the sprint (or dash) **taught us** that weren't known at planning time: wrong assumptions, library quirks, hardware constraints, tooling gotchas, fixtures worth keeping, scenarios that belong to a future sprint. Populated by the reviewers and by the developer during the run.
>
> This file exists to close the feed-forward loop across sprints. When a later sprint or dash is planned, every closed unit's `learnings.md` not yet recorded in some unit's *Learnings read* (the status script's *Unread learnings*) is read as input.

## Corrections

Assumptions from `sprint.md` or `architecture.md` that turned out to be wrong. Each entry says what we thought, what's actually true, and how we found out.

- ...

## Constraints & invariants discovered

Things that are now load-bearing but weren't written down — behaviors other code must respect, ordering rules, timing limits, resource caps.

- ...

## Reusables

Fixtures, test doubles, helpers, or patterns worth lifting out of the sprint so later sprints can reuse them. Note the file path.

- ...

## Feed-forward

Scenarios / tasks / phases that belong to a **later sprint**, discovered while working this one. Each entry is concrete enough that a future sprint plan can act on it.

- ...

## Promotion candidates

Items from the sections above that are structural enough to belong in `project/architecture.md` or `project/standards/*.md` rather than in a per-sprint log. Each entry points to the destination file and waits for developer sign-off before being moved. Once promoted, cross the entry off here with a pointer to the destination file/section — the developer's next commit carries the move (agents don't commit). Do **not** delete, so the provenance stays visible.

- [ ] → `project/architecture.md` §… : ...
- [ ] → `project/standards/coding.md` : ...
