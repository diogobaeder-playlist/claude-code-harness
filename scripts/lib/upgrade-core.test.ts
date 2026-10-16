import { describe, expect, test } from "bun:test";
import { classify } from "./upgrade-core";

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

  test("differing project-owned file → keep", () => {
    expect(classify("project/standards/tooling.md", "seed", "filled in")).toBe("keep");
    expect(classify("STATUS.md", "seed", "generated")).toBe("keep");
    expect(classify("sprints/README.md", "Next: 0001", "Next: 0007")).toBe("keep");
    expect(classify("dashes/README.md", "Next: 0001", "Next: 0003")).toBe("keep");
  });

  test("a path merely containing 'workflow/' is not harness-owned", () => {
    expect(classify("project/design/workflow/x.md", "seed", "mine")).toBe("keep");
  });
});
