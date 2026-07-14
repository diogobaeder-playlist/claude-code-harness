# [Project] — Architecture

> Fill in the "Key rules" section for your project. The "Reading these docs" tag
> convention below is a reusable discipline — keep it.

For larger systems, split the detail into focused documents under an optional
[`design/`](design/) subdirectory (one concern per file) and link them from here, so each
agent reads only what's relevant. For small projects, keeping everything inline in this
file is fine.

## Reading these docs

Architecture statements mix durable rules with current working choices. To make the
distinction visible, tag statements inline:

- **HARD** — a constraint or principle. Derived from the problem, the environment, or a
  deliberate principle in [`purpose.md`](purpose.md). Do not change without explicit user
  request.
- **SKETCH** — the current working choice. Captures a real bet so agents have something
  concrete to work against, but expected to evolve. Each SKETCH includes a *Revisit when*
  trigger (dataset size crosses N, performance regresses, the next sprint touches this
  surface, etc.).
- **OPEN** — knowingly undecided. Name the question; agents must not silently invent an
  answer.

When working from these docs, treat HARD as binding, SKETCH as "implement against this for
now and flag a Revisit if the trigger fires", and OPEN as "stop and ask the user".

## Key rules

> Describe your layering / dependency rules, module boundaries, and any
> "do not edit by hand" / generated-code zones here. Tag each statement HARD / SKETCH /
> OPEN as above. Example shape:
>
> - **HARD** — <a binding structural rule, e.g. a dependency direction between layers>.
> - **SKETCH** — <a current organizational choice + its *Revisit when* trigger>.
> - **OPEN** — <a structural question not yet decided>.
