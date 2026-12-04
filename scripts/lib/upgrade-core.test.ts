import { describe, expect, test } from "bun:test";
import { classify, statusNotes } from "./upgrade-core";

describe("classify", () => {
  test("missing file → add, wherever it lives", () => {
    expect(classify("dashes/README.md", "seed", undefined)).toBe("add");
    expect(classify("workflow/templates/dash.md", "seed", undefined)).toBe("add");
  });

  test("identical file → same", () => {
    expect(classify("workflow/README.md", "x", "x")).toBe("same");
    expect(classify("project/purpose.md", "x", "x")).toBe("same");
  });

  test("differing harness-owned file → update", () => {
    expect(classify("workflow/templates/task.md", "new", "old")).toBe("update");
  });

  test("sprints/ and dashes/ READMEs are harness-owned → update (strips old counters)", () => {
    expect(classify("sprints/README.md", "no counter", "**Next**: 0007")).toBe("update");
    expect(classify("dashes/README.md", "no counter", "**Next**: 0003")).toBe("update");
  });

  test("differing project-owned file → keep", () => {
    expect(classify("project/standards/tooling.md", "seed", "filled in")).toBe("keep");
    expect(classify("project/roadmap.md", "seed", "mine")).toBe("keep");
  });

  test("only the top-level READMEs are harness-owned, not unit content", () => {
    expect(classify("sprints/0001-foo/README.md", "seed", "mine")).toBe("keep");
    expect(classify("dashes/README.md.bak", "seed", "mine")).toBe("keep");
  });

  test("a path merely containing 'workflow/' is not harness-owned", () => {
    expect(classify("project/design/workflow/x.md", "seed", "mine")).toBe("keep");
  });
});

describe("statusNotes", () => {
  test("returns the trimmed Notes body", () => {
    const md = "# P — Status\n\n**Stage**: idle\n\n## Notes\n\n- keep this\n- and this\n\n";
    expect(statusNotes(md)).toBe("- keep this\n- and this");
  });

  test("stops at the next level-1 or level-2 heading, keeping subheadings", () => {
    const md = "## Notes\n\n### Sub\n- a\n\n## After\n- not notes\n";
    expect(statusNotes(md)).toBe("### Sub\n- a");
  });

  test("null when the section is absent", () => {
    expect(statusNotes("# P — Status\n\n## Completed\n- x\n")).toBeNull();
  });

  test("null when the section is empty or whitespace-only", () => {
    expect(statusNotes("## Notes\n\n   \n## Other\n- x\n")).toBeNull();
    expect(statusNotes("## Notes\n")).toBeNull();
  });

  test("a heading merely starting with 'Notes' is not the section", () => {
    expect(statusNotes("## Notes and more\n- x\n")).toBeNull();
  });
});
