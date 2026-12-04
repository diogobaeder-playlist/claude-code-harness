# Dashes

A dash is one phase's worth of work (3–6 tasks) with no sprint around it: `/plan-dash` writes `dash.md` and stops for review, then `/build-dash` runs it unattended. See [`../workflow/README.md`](../workflow/README.md).

## Naming

`<id>-dash-slug/` — same scheme as sprints: UTC `YYYYMMDDHHmm` id; `bun ~/.claude/scripts/unit-id.ts <dash-slug>` prints the full dir name. Legacy `NNNN-slug/` dirs keep working. Tasks inside use `task-NN-slug/`.
