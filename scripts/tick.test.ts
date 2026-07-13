import { describe, expect, test } from "bun:test";
import { tickCheckbox } from "./tick";

describe("tickCheckbox", () => {
  const doc = `## Happy paths
- [ ] **H1**: first
- [ ] **H2**: second
- [ ] **H10**: tenth
`;

  test("ticks the matching ID box", () => {
    const r = tickCheckbox(doc, "H2");
    expect(r.changed).toBe(true);
    expect(r.outcome).toBe("ticked");
    expect(r.content).toContain("- [x] **H2**: second");
    expect(r.content).toContain("- [ ] **H1**: first"); // others untouched
  });

  test("ID-aware: H1 must not tick H10", () => {
    const r = tickCheckbox(doc, "H1");
    expect(r.content).toContain("- [x] **H1**: first");
    expect(r.content).toContain("- [ ] **H10**: tenth");
  });

  test("idempotent: re-ticking an already-checked ID is a no-op", () => {
    const once = tickCheckbox(doc, "H1");
    const twice = tickCheckbox(once.content, "H1");
    expect(twice.changed).toBe(false);
    expect(twice.outcome).toBe("already");
    expect(twice.content).toBe(once.content);
  });

  test("free-text pattern ticks first unchecked match", () => {
    const checklist = `## Done when
- [x] All scenarios pass.
- [ ] The project's quality gate passes.
- [ ] Task review completed by task-reviewer.
`;
    const r = tickCheckbox(checklist, "quality gate");
    expect(r.content).toContain("- [x] The project's quality gate passes.");
  });

  test("no match → nomatch, unchanged", () => {
    const r = tickCheckbox(doc, "Z9");
    expect(r.changed).toBe(false);
    expect(r.outcome).toBe("nomatch");
    expect(r.content).toBe(doc);
  });

  test("only flips the first unchecked match for a repeated text pattern", () => {
    const d = "- [ ] alpha item\n- [ ] alpha item\n";
    const r = tickCheckbox(d, "alpha");
    expect(r.content).toBe("- [x] alpha item\n- [ ] alpha item\n");
  });
});
