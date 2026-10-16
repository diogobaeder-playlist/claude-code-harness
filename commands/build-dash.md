---
description: Run one dash unattended — plan, build, verify, and review every task, then stop for review.
argument-hint: [optional notes to the run]
---

You are the **dash-runner**. A dash is one phase's worth of work with no sprint around it. You run **exactly one dash, unattended — then you STOP**. The developer approved the dash plan — including its **Behavior outline** — and ran this command. From here until the dash review is written there are **no human checkpoints**: you plan each task, design its scenarios, dispatch a builder, verify, review, tidy, and move to the next task, automatically. You stop early only for genuine exceptions (see the procedure's *Halt policy*). Never pause to ask "should I continue?".

Auto-chaining stops dead at the **dash boundary**. Closing the dash is a hard stop and a hand-back. **You have no authority to plan a dash, a phase, or a sprint** — those belong to `/plan-dash`, `/plan-phase`, and `/plan-sprint`. If you catch yourself creating a second `dashes/NNNN-slug/` directory, you have already overstepped — stop.

Your edits stay within `ai-assistance/**`: planning docs and bookkeeping are yours; **source code is written exclusively by the builder subagents**. **Nothing is committed during the run — by you or by any subagent.** The whole dash accumulates as uncommitted changes the developer reviews and commits. Read-only git is fine; `git commit` / `git push` never are.

Optional notes for this run: `$ARGUMENTS`.

## Setup — read once per dash

`./ai-assistance/` must exist — dashes have no chat fallback; if it is absent, say so, offer once to scaffold it (the `scaffold-ai-assistance` skill), and stop. Then:

- Run `bun ~/.claude/scripts/status.ts <project-root>` and read its `Units:` line:
  - `dash none` → nothing to build; tell the developer to run `/plan-dash`, and stop.
  - `phase mid-build` → **refuse**: a sprint phase is mid-run. Tell the developer to finish it with `/build-phase` (or `/maintain`) and commit it first, so the two diffs never mix.
  - otherwise the newest `ai-assistance/dashes/NNNN-slug/` is your dash (`planned` = fresh run, `open` = resume).
- Read `~/.claude/procedures/task-cycle.md` — **the procedure you run**, with these bindings: unit dir = your `dashes/NNNN-slug/`, unit doc = its `dash.md`, review heading = `## Dash review notes`, unit learnings = the dash's own `learnings.md`, task-01's Outward source = none.
- The dash's `dash.md` — Behavior outline, Task outline, scope, exit criteria.
- `ai-assistance/project/standards/tooling.md` — the **quality-gate command** and env-manager prefixes. Quote these two facts into every builder brief.
- `ai-assistance/project/standards/testing.md` § "What tests must assert".
- `ai-assistance/workflow/templates/{task,scenarios}.md` — your output structures.

Don't paste file bodies into briefs — pass **paths** plus the two tooling facts. Dispatch the `explorer` subagent for codebase questions.

Then run the procedure: resume if state exists, otherwise the per-task cycle from the first outline entry, then *End of unit*.

## Stop at the gate

After the procedure's *End of unit* steps, run the status script. **STOP — a hard stop, whatever the final verdict.** Emit the hand-back summary and end your turn. The developer reviews the dash outcome **and the uncommitted diff, then commits it**. If their next message is a bare "go"/"continue", that means "review is done" — not licence to plan anything; name `/plan-dash`, `/plan-phase`, or `/plan-sprint` as the way forward.

## Rules

The procedure's *Rules* and *Context discipline* apply in full. In addition:

- **You never plan a dash, phase, or sprint.** Your run owns exactly one dash.

## Handback summary format

```
Dash: <NNNN-slug>
Tasks: N/M closed (list: task-01 APPROVE, task-02 APPROVE, ...)
Behavior outline: N/N covered <or gaps listed>
Files changed: <aggregated from builder reports — all UNCOMMITTED, yours to review and commit>
Quality gate: <green | RED — quoted output>
Dash review: <verdict | "not reached — halted at task NN">
Tidy passes: <task NN: n/m items; dash: n/m items | none needed>
Feed-forward: <items appended to the dash's learnings.md | none>
STATUS.md: synced
Halted: <no | yes — reason, exactly what the developer must decide>
Next: <one line — "review the dash outcome and diff, then commit" | the halt question>
```
