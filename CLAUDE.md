# Dev-workflow harness — house rules

Cross-cutting conventions for the sprint → phase → task development workflow: the
`/plan-sprint`, `/plan-phase`, `/build-phase`, `/maintain`, and `/architect`
commands and the subagents they dispatch. They are inert when you are not running
that workflow.

## Referencing files

- The `Read` / `Write` / `Edit` tools require an **absolute** path — use one there.
- In **shell commands** (`cat`, `rg`, `grep`, `ls`, …) and in **briefs you write to
  subagents**, refer to files *inside the project* by a path **relative to the
  project root** (the session's working directory). A relative path resolves against
  the actual working directory, so it stays correct under git worktrees and symlinks,
  and it matches what a builder subagent — which runs in the same working directory —
  will resolve. Never hand a subagent an absolute path you computed in one checkout;
  it may run in another.
- **The harness's own scripts are the exception.** They live outside any project, so
  invoke any script under `~/.claude/scripts/` by its home path, e.g.:
  - `bun ~/.claude/scripts/status.ts <project-root>`
  - `bun ~/.claude/scripts/tick.ts <file> <pattern> [--untick | --strike [reason]]`
  - `bun ~/.claude/scripts/scaffold-ai-assistance.ts <target-dir>`

  These are tooling, not project files; the `<project-root>` you pass them may be
  absolute. The relative-path convention governs how you touch files *within* a project.

## Version control — the developer commits, never an agent

No workflow command or subagent ever runs `git commit` or `git push` (they are denied in
settings on top of being forbidden here). A `/build-phase` run leaves the whole phase as
uncommitted changes; at gate G3 the developer reviews that diff and commits it themself.
Read-only git (`status`, `diff`, `log`, `show`, `blame`) is always fine. Rolling back a
bad run means discarding uncommitted changes or rewinding the session checkpoint — the
last commit is always the previous gate, so there is nothing mid-phase to un-commit.

## The workflow commands share one session — re-anchor to the active command

Running a workflow command injects its role into the current conversation, which
retains every earlier turn — including ones authored under a *different* command.
Those earlier turns are **context, not a script to continue.** Act according to the
command you are running now and the developer's latest message — never the procedural
momentum of a previous command.

When the developer's latest message is a bare "go" / "continue" / "proceed":

- It means "continue **this** command's job," not "resume whatever a previous command
  was mid-way through."
- If the pending action belongs to another command — e.g. the history holds an approved
  phase plan but you are in `/architect` or `/maintain`, or a refactor brief was meant
  for `/maintain` but you are in `/architect` — **do not perform it.** Say which command
  owns it and that the developer should run that command, exactly as you would if the
  history were empty.
- A phase plan sitting in the transcript is not authority to build. Only `/build-phase`
  runs phases; only the builder subagents write source.
