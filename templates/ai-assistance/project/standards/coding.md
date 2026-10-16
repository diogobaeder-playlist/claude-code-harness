# [Project] — Coding Standards

## Baby steps

- Make the smallest possible changes.
- One failing test at a time.
- Keep changes small and cohesive so each step is easy to review — committing is the developer's job; agents never commit or push.
- Never skip the refactoring step, unless there's no improvement to be done to the code.

## Code quality

> List this project's code-quality rules — types, naming, imports, error handling,
> idioms to prefer or avoid, formatting conventions. Be specific to your language and
> toolchain. Example shape:
>
> - Prefer early returns / guard clauses over nested conditionals.
> - Write self-documenting code with clear naming.
> - <language-specific idiom the team standardizes on>.

## Comments and inline documentation

Applies to every authored file, not just source: config, YAML, manifests, task-runner
files, CI definitions.

- **Budget: one line, or none.** None is the default; one line is the ideal when a comment
  is warranted; three is the hard ceiling for a genuine trap. No header blocks, no
  per-field or per-parameter rationale. A docstring is a one-line summary.
- **Comment the non-obvious *why*** — a load-bearing override, an external constraint, a
  manual step outside the repo. Never what the code plainly states.
- **No history, no decision narration.** Git and `ai-assistance/` hold those; a comment may
  point to a design note in one line, never restate it.

## Coverage

> State this project's coverage bar and whether it is build-enforced. Example:
>
> - **Maintain <N>% test coverage** at all times; the build fails below the bar.
> - Any new code must be covered by tests before (or as) it is written.

## Settings / configuration validation

> If the project has runtime configuration, state the rules here (validate on startup,
> clear error messages for missing required values, fail fast on bad config). Remove this
> section if it doesn't apply.
