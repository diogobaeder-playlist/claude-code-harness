import { describe, expect, test } from "bun:test";
import { parseArgs, tickCheckbox } from "./tick";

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
    expect(r.matches).toBe(2); // ambiguity is surfaced, not hidden
  });

  test("--untick reverses a wrongly-ticked box", () => {
    const d = "- [x] **H1**: first\n- [x] **H2**: second\n";
    const r = tickCheckbox(d, "H2", "untick");
    expect(r.outcome).toBe("unticked");
    expect(r.content).toContain("- [ ] **H2**: second");
    expect(r.content).toContain("- [x] **H1**: first");
  });

  test("--untick on an already-unchecked box is a no-op", () => {
    const r = tickCheckbox(doc, "H1", "untick");
    expect(r.changed).toBe(false);
    expect(r.outcome).toBe("already");
  });

  test("--strike ticks, strikes through, and appends the reason", () => {
    const r = tickCheckbox(doc, "H2", "strike", "rejected: violates the behavior bar");
    expect(r.outcome).toBe("struck");
    expect(r.content).toContain(
      "- [x] ~~**H2**: second~~ — rejected: violates the behavior bar",
    );
  });

  test("--strike works on an already-ticked box and without a reason", () => {
    const d = "- [x] **H3**: third\n";
    const r = tickCheckbox(d, "H3", "strike");
    expect(r.content).toBe("- [x] ~~**H3**: third~~\n");
  });

  test("--strike is idempotent on an already-struck line", () => {
    const once = tickCheckbox(doc, "H1", "strike", "dropped: dup");
    const twice = tickCheckbox(once.content, "H1", "strike", "dropped: dup");
    expect(twice.changed).toBe(false);
    expect(twice.outcome).toBe("already");
    expect(twice.content).toBe(once.content);
  });

  test("--strike skips already-struck lines and hits the next unstruck match", () => {
    const d = "- [x] ~~alpha item~~ — dropped\n- [ ] alpha item again\n";
    const r = tickCheckbox(d, "alpha", "strike", "dup");
    expect(r.outcome).toBe("struck");
    expect(r.content).toBe("- [x] ~~alpha item~~ — dropped\n- [x] ~~alpha item again~~ — dup\n");
  });

  test("untick and strike surface ambiguity via the matches count", () => {
    const d = "- [x] beta one\n- [x] beta two\n";
    expect(tickCheckbox(d, "beta", "untick").matches).toBe(2);
    expect(tickCheckbox(d, "beta", "strike").matches).toBe(2);
  });
});

describe("parseArgs", () => {
  test("default tick mode", () => {
    expect(parseArgs(["f.md", "H1"])).toEqual({
      file: "f.md", pattern: "H1", mode: "tick", reason: undefined, error: undefined,
    });
  });

  test("multi-word pattern joins with spaces", () => {
    const p = parseArgs(["f.md", "quality", "gate"]);
    expect(p.pattern).toBe("quality gate");
    expect(p.error).toBeUndefined();
  });

  test("--strike collects a multi-word reason", () => {
    const p = parseArgs(["f.md", "H2", "--strike", "rejected:", "behavior", "bar"]);
    expect(p.mode).toBe("strike");
    expect(p.reason).toBe("rejected: behavior bar");
    expect(p.error).toBeUndefined();
  });

  test("--strike without a reason is fine", () => {
    const p = parseArgs(["f.md", "H2", "--strike"]);
    expect(p.mode).toBe("strike");
    expect(p.reason).toBeUndefined();
    expect(p.error).toBeUndefined();
  });

  test("--untick rejects trailing arguments", () => {
    const p = parseArgs(["f.md", "H2", "--untick", "oops"]);
    expect(p.error).toContain("unexpected arguments after --untick");
  });

  test("missing pattern is an error", () => {
    expect(parseArgs(["f.md"]).error).toBe("missing <file> or <pattern>");
    expect(parseArgs(["f.md", "--untick"]).error).toBe("missing <file> or <pattern>");
  });
});
