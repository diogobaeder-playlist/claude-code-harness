# [Project] — Testing Standards

## Test-Driven Development (TDD)

**Always follow the Red-Green-Refactor cycle:**

1. **Red** — write a **single** failing test first. Focus on having a good code interface. Do not implement any production code at this stage. Run the test suite and confirm the new test fails **for the right reason** (the production code is missing or doesn't handle the case — not a broken test), then continue to Green. Developer review of the work happens at the phase gates (G2/G3), not inside the loop.
2. **Green** — write the minimal code to make the test pass. Once the tests are passing, stop.
3. **Refactor** — improve the code while keeping tests green. Run the tests after each refactoring step and confirm they still pass.

**Never start writing production code without a test.** Every TDD cycle covers exactly one scenario.

At the end of each TDD cycle, run lint/type checks and the formatter on the files you touched (the commands named in [`tooling.md`](tooling.md)). The project-wide quality gate runs once per task, by the orchestrator, after the builder hands back.

## What tests must assert

Every test asserts **observable behavior** — what your code *does* when invoked, observed through its public API or its side-effects at a boundary (stored state, events, return values, raised errors, calls to collaborators at the system edge).

**Litmus test:** if you delete the production code under test and the test still passes, it isn't a behavior test — delete it.

### Forbidden test categories

If a scenario implies one of these, drop the scenario. Do not write the test.

- **Interface / type conformance** — "class X implements Y", asserting a value is of some type. The type system (or compiler) already proves this.
- **Generated code** — tests that exercise machine-generated constructors, serializers, query objects, etc. Trust the generator; test *your use* of it via behavior.
- **Structural facts about your own code** — "type has field X", "method exists", "module exports Y". If the symbol were missing the build would fail; the test adds nothing.
- **External library behavior** — re-verifying what a third-party library already guarantees. Test the contract you depend on through your own code.
- **Mock round-trips** — configuring a mock to return X and asserting it returned X. The test asserts only what the test set up. Use an in-memory fake exercising real logic, or delete the test.
- **Constructor / getter / setter shape** — "after constructing with x=1, the field equals 1". Tautological; the language machinery produced it. Test what the object *does*.

## Per-layer expectations

> Describe how each layer/module of this project is tested (pure unit tests, in-memory
> fakes, integration tests against real dependencies, UI/end-to-end harness, etc.).
> Note any layer that needs a special testing tool or framework, and how to run it.
> Remove this section if the project isn't layered.

## Test structure rules

- Every test should test a **single behavior** of the code. A test with multiple "Act" blocks is testing multiple behaviors — split it.
- Follow this project's idioms for naming, fixtures/setup, and async-test handling (document any non-obvious harness rules here).

## Coverage

The coverage bar is enforced. See [`coding.md`](coding.md#coverage).
