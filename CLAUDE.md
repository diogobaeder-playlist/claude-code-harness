# Dev-workflow harness — house rules

Cross-cutting conventions for the sprint → phase → task development workflow (and its
standalone, phase-sized "dash"): the `/plan-sprint`, `/plan-phase`, `/build-phase`,
`/plan-dash`, `/build-dash`, `/maintain`, and `/architect` commands and the subagents
they dispatch. They are inert when you are not running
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

## Shell commands must stay allowlistable

Every workflow command and subagent runs unattended for a whole phase. A shell command
that the permission engine cannot match against a prefix rule stops the run dead and
makes the developer approve it by hand — and because an unmatchable command is recorded
as a *literal* "always allow" entry, approving it does not prevent the next prompt. Keep
commands in the shape a rule can match:

- **One command per `Bash` call.** No `;`, no `&&`, no `|` chains built only to bundle
  steps. Two things to run means two tool calls.
- **No decorative framing.** Never prefix `echo "=== label ==="` or append
  `; echo "exit=$?"`. The tool already reports each command's exit status and you already
  know which command you ran — the labels buy nothing and cost an approval every time.
- **No `cd` prefix.** Commands already run in the project root; use a relative path.
- **Never point `git` at the project's own directory.** No `git -C <project>`, no
  `--git-dir` / `--work-tree`, no repo path tacked onto a subcommand. Git already runs in
  the project root, so the path argument buys nothing — and it pushes the command out of
  reach of the prefix rules (`Bash(git status:*)`, `Bash(git diff:*)`, …), turning an
  allowed command into a permission prompt. Write `git status`, not
  `git -C /Users/…/proj status`; `git diff -- src/foo.ts`, not `git -C … diff`. (A path
  that is *part of the query* — a pathspec, a file to inspect — is fine; it is the
  redundant "which repo" argument that is banned.)
- **No variable assignments, `set` lines, or multi-line scripts** as a way to shorten a
  sequence. Write the calls out.
- **Redirections and pipes only when the output genuinely needs them** — `2>&1 | tail -n`
  on a noisy test suite is legitimate; wrapping a one-line command is not.

Nothing here forbids a real pipeline. It forbids the habit of decorating simple commands
until they stop matching `Bash(just check:*)`.

## Prefer the file tools over shelling out

For **reading, searching, and editing files**, use `Read` / `Grep` / `Glob` / `Edit` /
`Write` rather than `cat`, `head`, `tail`, `sed -n`, `awk`, `rg`, or `find`. The file
tools are pre-approved, return structured output, and never trip the permission gate;
the shell equivalents prompt whenever they carry a path or flag no rule anticipated.
Reserve `Bash` for things that actually execute: test suites, linters, type checkers,
validators, the harness's own `~/.claude/scripts/*`, and read-only `git`.

## Documentation budget — summarize, never narrate

Over-documenting is this harness's main failure mode: prose walls in plans and comment
blocks in code both bury the change the developer has to review. Everything an agent
writes — code comments, planning docs, design notes, reviews, chat — is on a budget.

In **code and every other authored file** (Python, YAML, Helm templates, `Justfile`,
Dockerfiles, CI pipelines):

- **One line is the target for a comment; none is the default.** Three lines is the hard
  ceiling, and only for a real trap. No comment blocks, no file headers restating what the
  file obviously is, no per-field or per-parameter rationale. Docstrings are one line;
  a second short paragraph only when the *why* is genuinely opaque.
- Comment the non-obvious **why** — a load-bearing override, an external constraint, a
  manual step outside the repo. Never what the code plainly states.
- **No history, no decision narration.** "task-03 dropped this", "chose X over Y
  because…", "changed to fix the deploy" — git and `ai-assistance/` hold those. Name the
  external constraint (a policy name, a pipeline id) and let the reader search it.

In **plans, design notes, and reviews**:

- Bullets over prose, one line per bullet. A decision is a short phrase, not a paragraph.
- Historical context only when it changes what someone does next — then one line.
- Say it once: no intro restating the section, no pre-emptive rebuttals of changes nobody
  proposed, no closing summary of what you just wrote.
- Cite by path instead of quoting; link instead of restating.

Project standards (`ai-assistance/project/standards/*.md`) may tighten this; nothing
loosens it. When in doubt, cut — a developer who wants more can ask.

## Version control — the developer commits, never an agent

No workflow command or subagent ever runs `git commit` or `git push` (they are denied in
settings on top of being forbidden here). A `/build-phase` (or `/build-dash`) run leaves the whole
phase (or dash) as uncommitted changes; at the closing gate the developer reviews that diff
and commits it themself.
Read-only git — `status`, `diff`, `log`, `show`, `blame`, `rev-parse`, `ls-files`, `grep`,
`branch --list`, `remote -v`, and the rest of the inspection subcommands — is always fine
and is allowlisted in settings, **provided you invoke it bare from the project root** (see
"Never point `git` at the project's own directory" above). Rolling back a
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
- A phase or dash plan sitting in the transcript is not authority to build. Only
  `/build-phase` runs phases and only `/build-dash` runs dashes; only the builder
  subagents write source.
