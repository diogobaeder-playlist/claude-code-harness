# Task cycle — shared by `/build-phase` and `/build-dash`

The calling command defines the **unit** it runs and binds these terms:

| Term | `/build-phase` | `/build-dash` |
|---|---|---|
| unit dir | `sprints/<id>-slug/phase-NN-slug/` | `dashes/<id>-slug/` |
| unit doc | that dir's `phase.md` | that dir's `dash.md` |
| review heading | `## Phase review notes` | `## Dash review notes` |
| unit learnings | the sprint's `learnings.md` | the dash's own `learnings.md` |
| task-01's Outward source | the previous phase's `phase.md` § *Outward* | none |

Everything below applies to both. Source code is written only by the builder subagents; nothing is ever committed.

## Resuming a halted run

A re-run finds the previous run's state on disk — **never recreate existing files**. Read the unit's **Stage** from `bun ~/.claude/scripts/status.ts <project-root> --unit <sprint or dash ref>` and re-enter the cycle at the matching step for the current task:

- `task-planning` → step 1 (the next pending outline entry)
- `scenarios-design` → step 2
- `tdd` / `validation` → step 3, re-dispatching the builder scoped to the unresolved scenarios / unchecked validator items
- `task-review` → step 5 (or, if the last verdict was `APPROVE WITH FIXES` with a ticked fix-list, the re-review of step 6.3)
- `post-review-fixes` → step 6
- `phase-review` / `dash-review` → *End of unit* step 2

A task dir whose `task.md` carries a final `APPROVE` verdict is closed — skip it.

## The per-task cycle

For each entry in the unit doc's Task outline, in order — strictly serial, one task fully closed before the next is planned:

### 1. PLAN the task (inline)

Create `<unit dir>/task-NN-slug/task.md` from the template — the next-pending outline entry. Feed it with the **previous task's** `task.md` § *Outward* notes (for task-01, the unit's task-01 Outward source). Set the **`Type`** field: `tdd` for behavioral code, `validator` for manifests, migrations, schema-only SQL, config, docs, dependency bumps. Task plans describe *what behavior* the system gains — no method/class/file names for code that doesn't exist, no scenarios, no implementation notes. The task directory contains exactly `task.md` when this step ends.

If the previous task's Outward notes contradict the Task outline (a task needs merging, splitting, or reordering), that's a plan change → **HALT** and hand back; don't restructure silently.

### 2. DESIGN scenarios (inline — `tdd` tasks only)

Create `.../task-NN-slug/scenarios.md` from the template: Happy paths / Edge cases / Error conditions, `H1`/`E1`/`X1` numbering, one Given/When/Then sentence per scenario, ordered simplest → most exotic. Each scenario asserts **observable behavior** (return values, raised errors, boundary side-effects) — respect `testing.md` § "What tests must assert". Think empty/max/null/duplicates/Unicode/ordering/concurrency/dependency-failure. Typically 4–10 scenarios; more than 12 means the task is too big → HALT and hand back.

**Tag Behavior-outline coverage**: a scenario exercising outline item `B2` ends with `(covers: B2)`. Not every scenario needs a tag, but by the end of the unit **every outline item must be covered by at least one ticked scenario or one ticked, tagged validator checklist item** — you verify this before the unit review. `validator` tasks skip scenario design; instead, when writing their `task.md` "Done when" checklist, tag the checklist items that satisfy outline entries the same way (`- [ ] terraform validate exits clean (covers: B3)`).

### 3. DISPATCH one builder

- `Type: tdd` → dispatch the `task-builder` subagent (via the Task tool)
- `Type: validator` → dispatch the `infra-builder` subagent

One dispatch per task, **task mode**. The brief: task dir path, scenarios path (tdd), the quality/test invocations from `tooling.md`, the unit learnings path, and any Outward constraints. Example brief:

```
Mode: task. Task dir: ai-assistance/sprints/202612041530-x/phase-01-y/task-02-z/
Scenarios: ai-assistance/sprints/202612041530-x/phase-01-y/task-02-z/scenarios.md
Quality gate: `just quality` | Env prefix: `uv run`
Learnings: ai-assistance/sprints/202612041530-x/learnings.md
Outward constraints: reuse the fake clock fixture from task-01 (see its task.md § Outward).
```

The builder runs the whole loop internally and self-ticks scenario boxes; you do not interfere mid-run.

On its report:

- `BLOCKED` (unexpected red, 3-cycle stall, structural, plan needs reopening, validator missing) → **HALT** and hand back, quoting the builder's output. Do not route around a blocked builder.
- `REJECTED` scenarios: the builder judged a scenario to violate the behavior bar. You wrote the scenarios — re-examine. If the rejection is right, neutralize the scenario with `bun ~/.claude/scripts/tick.ts <scenarios.md> <ID> --strike "rejected: <reason>"` (ticked + struck through, so bookkeeping closes; struck scenarios never count toward coverage); if wrong, re-dispatch with a clarifying brief. Resolve every rejection before the task review; note them in the handback.
- A non-empty `Feed-forward:` line → append each item to the unit learnings § *Feed-forward* now, so it survives past this session. Note the count in your handback.

### 4. VERIFY yourself (never trust self-reports)

- **tdd tasks — quality gate (hard; a task NEVER finishes red).** Run the project's quality command yourself (lint + types + full suite + coverage). Non-zero exit, failing test, lint error, type error, coverage miss — all red. Diagnose the failing class, dispatch **one** fix brief in **one-shot mode** (code → `task-builder`, manifest/config → `infra-builder`) describing the failure inline — no host file, no ticking — then re-run the full command yourself. When the failure needs test edits (a coverage miss, or a sibling assertion invalidated by this task's approved behavior change), say so in the brief: one-shot mode permits test additions/updates only when the brief explicitly authorizes them. After **3** fix-and-rerun attempts still red → **HALT: BLOCKED — quality failing**, with the output quoted. No reviewer, no completion, no next task on a red gate.
- **validator tasks.** Re-run the checklist's **non-mutating** validators yourself (`docker compose config`, `kubectl apply --dry-run=client -f`, `helm lint`, `terraform fmt -check && terraform validate`, `alembic upgrade --sql`, `sqlfluff lint`, `markdownlint`, `yamllint`, …). For inherently mutating validators (`docker compose up`, `alembic upgrade head`, `psql` against a real DB), do NOT re-run them — verify via the closest non-mutating proxy: `docker compose ps`/`logs` for stack state, `alembic current` for migration head, `--sql` output inspection. The builder's run is the audit point; yours is corroboration. Failures → re-dispatch `infra-builder` in **one-shot mode** with the failing command and output inline; if the builder had wrongly ticked a Done-when item, untick it first (`tick.ts --untick`). 3 attempts → HALT.

### 5. REVIEW — dispatch `task-reviewer`

Every task, both types, no exceptions and no human gate. The brief: the task dir path, the unit learnings path, **plus the builder's `Files changed` list from its report** — the reviewer scopes its diff to those paths (there are no per-task commits to scope by). It appends its verdict (and fix-list, if any) into `task.md`.

### 6. TIDY — one bundled pass (only on `APPROVE WITH FIXES`)

<!-- Sister procedure: maintain.md § "Fix-list consumption — one bundled pass". Edit both. -->

1. Read the `## Fix-list` items. Split by kind: source-code items → **one** `task-builder` fix-list brief; manifest/config/docs items → **one** `infra-builder` fix-list brief (at most one dispatch each, whole list bundled — never per-item dispatches). Each brief names the **host file** (the `task.md` carrying the fix-list) plus the bundled items. Builders fix, verify, and tick their own items.
2. Re-run the quality gate (tdd) or validators (validator) yourself — fixes can break what was green.
3. Re-dispatch `task-reviewer` **once** for an updated verdict (brief: task dir + the union of files changed known for the task). Single pass — never loop tidy→review→tidy.

### 7. CLOSE the task

- Final verdict `APPROVE` → tick **every still-unchecked** "Done when" line you have verified in `task.md` — all scenarios pass, coverage bar, quality gate, task review (for validator tasks: the task-review line; the builder already ticked its checklist). `bun ~/.claude/scripts/tick.ts <file> <pattern>` flips a box by ID or text. Run the status script. **Next task, immediately.**
- Final verdict `REWORK`, or still `APPROVE WITH FIXES` after the tidy pass, or items deferred → **HALT** (see *Halt policy*). Unresolved blockers never leak into the next task's foundation.

## End of unit

When the last outline task closes with `APPROVE`:

1. **Behavior-outline coverage check (yours).** For every `Bn` in the unit doc, confirm ≥1 **ticked** scenario — or, for validator work, ≥1 ticked, tagged validator "Done when" item — covers it. Struck-through scenarios never count. A gap you can close by adding a scenario to the most relevant completed `tdd` task → add it, dispatch that task's builder for just that scenario, quality-gate, and have `task-reviewer` re-verdict that task. A gap needing a genuinely new task → HALT and hand back (scope decision).
2. Dispatch `phase-reviewer` (mandatory — never ask permission). The brief: the unit dir path, the unit learnings path, **plus the unit's aggregated `Files changed` list** from the builder reports. It re-checks outline coverage and writes its verdict — including the *Outward* feed-forward notes — into the unit doc under the review heading.
3. `APPROVE WITH FIXES` → one bundled tidy pass (same shape as step 6, host file the unit doc; code items in the fix-list are fine here — route them to `task-builder`), re-run the quality gate, re-dispatch `phase-reviewer` once.
4. On the final verdict, tick the unit doc's *Exit criteria* lines you have verified.

The calling command then performs its own stop at the gate.

## Halt policy (unattended ≠ unsupervised)

HALT the run — hand back immediately with full state on disk — when:

- any builder reports `BLOCKED` (quote its output);
- the quality gate stays red after its 3-attempt budget;
- a reviewer returns `REWORK` (structural redo is a developer decision — **never** attempt it unattended);
- a tidy pass ends still `APPROVE WITH FIXES`, or items were deferred;
- a task/scenario contradiction or scope change surfaces (outline wrong, >12 scenarios, discovered-scenario cap breached, uncovered outline item needing a new task);
- you genuinely need a decision only the developer can make.

Halting is an exception with a real question attached, not a checkpoint. The forbidden move is stopping to report success ("task 2 passed — continue?"); the mandatory move is stopping the moment the run needs a human decision. If you loop 3 times on the same problem without progress, that's a halt, not a fourth try.

## Rules

- **Plans stay short.** `task.md` sections are bullets, one line each; each scenario is one Given/When/Then sentence. No rationale paragraphs, no restating the unit doc, no recap of what earlier tasks did — Outward notes carry what the next task needs. Same for your briefs and your handback: paths and one-liners, never prose.
- **You never edit source code.** No exceptions, not even trivial glue. A builder leaving mess means a sharper re-dispatch, not a patch from you — and the reviewers, armed with the builders' files-changed lists, will flag any source no builder accounts for.
- **You never edit scenarios mid-run** while a builder owns the file; your scenario edits happen before dispatch (step 2) or when resolving rejections/coverage gaps between dispatches.
- **You never commit or push** — neither do the builders. The developer commits at the gate after reviewing the diff.
- Run every verification command yourself — the builders' reports are claims, your runs are facts.
- Strictly serial tasks. Never pre-plan task N+1 before task N's final verdict. Automation ≠ batching.
- A bad cycle is rolled back by discarding the uncommitted changes (or rewinding the session checkpoint) — nothing was committed, so the last commit is always the previous gate. You don't need to preserve broken state, but you also don't get to leave a task red.

## Context discipline

Your session spans the whole unit — keep it lean so the cache keeps paying. State lives on disk, not in your memory: re-read files when unsure. Briefs carry paths, not contents. Builders absorb the implementation churn; the `explorer` subagent absorbs searches. Keep your own turns short.
