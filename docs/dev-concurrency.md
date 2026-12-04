# Developer Concurrency

This document is about transforming the harness towards developer concurrency.

## Motivation

Right now, only one computer can be developing a project at any one time, due to the way that we serialize sprints and dashes. They're serially numbered, and two developers can't start a new sprint while work on different things - for example, if last sprint was 0004, two devs might start a new and conflicting sprint 0005 (with the same number). This concurrency issue (which is a race condition of sorts) is also reflected on status updates.

## Solution

The solution to this issue is to, obviously, change it structurally such that we can have multiple developers working on different things for the same project at the same time. This conflicts with the idea of having sequential sprints and dashes, so we need to break up from this idea. It's fine to have sequential phases or tasks though, since these are naturally and necessarily sequential, and there won't be more than a dev working on the same sprint or dash at the same time.

The main implementation change I want to do is to have sprints and dashes represented not by sequential numbers, but by date-times. Which means, instead of a pattern like XXXX-slug, we would use YYYYMMDDHHmm-slug (starting the pattern with year, month, day, hour and minute). Inside of each sprint or dash, however, we should keep using the XX-slug pattern (numerical sequence), since it's much easier to read, and they're still going to be sequential.

## Impact

### Unit IDs

- A script generates the `YYYYMMDDHHmm` prefix, in **UTC** (the model doesn't reliably know the time; UTC keeps ordering independent of each developer's time zone).
- Same-minute collisions are harmless: the slugs differ.
- Legacy `NNNN-slug` dirs stay as they are (renaming breaks references in learnings and reviews). They sort before timestamped dirs lexically, so ordering holds.
- `sprintNumber` in `scripts/lib/status-core.ts` must accept both `\d{4}` and `\d{12}`.
- Drop the `**Next**` counters in `sprints/README.md` / `dashes/README.md`, plus `reconcileCounter` and `nextSprintNumber`. The READMEs become pure convention docs, refreshable by upgrade.

### Status

- `STATUS.md` is already derived from the sprints/dashes trees; only the Notes section is hand-written. Per-unit state lives in per-unit files, which don't conflict across developers.
- Decision: `STATUS.md` is not written at all, so no `.gitignore` entry. `status.ts` prints to stdout; commands read that. No status folder, no GC: closed units are just approved dirs.
- `sprints/README.md` / `dashes/README.md` are harness-owned (upgrade overwrites them).
- Plan/build gates check the working tree (`git status --porcelain` under another unit's dir), not project-wide unit state.
- Drop the Notes section and its preservation logic:
  - unit-scoped notes go in that unit's `sprint.md` / `dash.md`;
  - project-wide notes go in `project/roadmap.md` (direction, blockers) or `project/architecture.md` (constraints);
  - the seed's setup reminder becomes a `status.ts` check (e.g. `tooling.md` still has its placeholder, so *Next action* says to fill it in).

### Current-unit resolution

- Today "current" means "newest": `deriveSprints` takes the last sprint, the newest dash takes focus, and `/build-dash` treats the newest dash as its own. With concurrent units, newest means whoever started most recently, not mine.
- Multiple open units will sit on `main` whenever developers merge per phase.
- Proposal:
  - `status.ts` lists every open unit with its stage;
  - `status.ts <root> --unit <dir>` gives one unit's stage;
  - `/build-phase`, `/build-dash` and `task-cycle.md` take the unit as an argument; with none given, they use the only open unit if there is exactly one, and ask otherwise;
  - an optional `**Owner**:` field in `sprint.md` / `dash.md` for team visibility, display only, never for resolution.

### Roadmap

- `/plan-sprint` claims and rotates the roadmap's *Next* entry. Two developers would claim the same entry: a semantic race, not just a merge conflict.
- Proposal:
  - `/plan-sprint` takes the roadmap entry as an argument and records it in `sprint.md` as `**Roadmap entry**:`;
  - `status.ts` derives which entries are taken;
  - `/plan-sprint` stops editing `roadmap.md`, so it is purely developer-authored;
  - a duplicate claim shows up as two sprints naming the same entry.
- Sprints may be off-roadmap (`**Roadmap entry**: —`, no claim); dashes never claim entries.

### Learnings tracking

- `/plan-sprint` reads "the previous sprint's" learnings plus approved dashes "numbered above *Dash learnings read through*". With parallel units, "previous" is ambiguous, and a creation-time cutoff silently skips a unit created earlier but approved later.
- Proposal: replace the cutoff with an explicit list of units whose learnings were read (*Learnings read*). The planner reads every approved unit not yet in any prior list.

### Upgrade path

- `scripts/lib/upgrade-core.ts` / the scaffold need a step for existing projects: refresh the counter-free READMEs and remove the committed `STATUS.md`.
- Update the `templates/ai-assistance/` seed, the `commands/*` and `procedures/task-cycle.md` references to `NNNN`, and the `status-core` tests.

### Team dynamics

- `architecture.md`, `standards/*.md` and learnings promotions will still conflict occasionally. Those are real content conflicts, to be resolved by hand.
- The harness can't stop two units from touching the same code. An optional "touches" field on a unit would make overlap visible early. Low priority.
