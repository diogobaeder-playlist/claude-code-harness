# [Project] — Tooling Conventions

> **Fill this in first.** The workflow templates and standards reference "the project's
> quality gate" and "formatter" — those commands are defined here. Fill in each line with
> your project's actual tool and command; delete any that don't apply.

- **Environment / dependency manager:** <tool> — how to add/remove/run dependencies.
- **Task runner:** <tool, if any> (e.g. a `Makefile` / `Justfile` / npm scripts).
- **Build:** <command to build, if applicable>.
- **Tests:** <test runner> — <command to run the full suite>.
- **Linter:** <tool> — <command>.
- **Formatter:** <tool> — <command>.
- **Type / static checker:** <tool, if any> — <command>.
- **Other key tools:** <codegen, migrations, containers, etc.>.

## Key commands

- **Quality gate:** `<command>` — runs lint + static checks + tests with coverage. This is
  the single command the workflow calls "the project's quality gate".
- **Format:** `<command>` — applies formatting.
- **Tests (targeted):** `<command> <path>` — run a specific test file/case.

## Warnings

> List any "do NOT do X" tooling gotchas specific to this project (e.g. a command that
> must always be run through a wrapper, a tool that must never be invoked directly).
