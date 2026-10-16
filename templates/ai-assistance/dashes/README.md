# Dashes

A dash is one phase's worth of work (3–6 tasks) with no sprint around it: `/plan-dash` writes `dash.md` and stops for review, then `/build-dash` runs it unattended. See [`../workflow/README.md`](../workflow/README.md).

## Naming

`NNNN-dash-slug/` — zero-padded 4-digit number from its own sequence (independent of sprints). Tasks inside use `task-NN-slug/`.

## Next dash number

**Next**: `0001`

Take this number for a new dash, then increment it. The status script reconciles it upward from disk; the recorded value is a floor and is never regressed.
