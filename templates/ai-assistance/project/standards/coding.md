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

## Coverage

> State this project's coverage bar and whether it is build-enforced. Example:
>
> - **Maintain <N>% test coverage** at all times; the build fails below the bar.
> - Any new code must be covered by tests before (or as) it is written.

## Settings / configuration validation

> If the project has runtime configuration, state the rules here (validate on startup,
> clear error messages for missing required values, fail fast on bad config). Remove this
> section if it doesn't apply.
