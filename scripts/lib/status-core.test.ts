import { describe, expect, test } from "bun:test";
import {
  countCheckboxes,
  deriveProject,
  doneWhenProgress,
  hasOpenFixList,
  parseOutline,
  reconcileCounter,
  renderStatus,
  section,
  taskType,
  verdict,
  type DashInput,
  type ProjectInput,
  type SprintInput,
} from "./status-core";

// ── fixtures ───────────────────────────────────────────────────────────
const sprintMd = (phases: string[]) => `# Sprint: Demo

**Status**: 🔄 In Progress

## Phase outline

${phases.map((p, i) => `${i + 1}. **${p}** — does a thing.`).join("\n")}
`;

const phaseMd = (tasks: string[], reviewVerdict?: string) => `# Phase: Demo

**Status**: 🔄 In Progress

## Behavior outline

- **B1**: the system does X

## Task outline

${tasks.map((t, i) => `${i + 1}. **${t}** — delivers a behavior.`).join("\n")}

## Phase review notes

${reviewVerdict ? `Verdict\n${reviewVerdict}` : "(Filled by phase-reviewer.)"}
`;

const taskMd = (type: string, reviewVerdict?: string, doneWhen?: string) => `# Task: Demo

**Type**: ${type}
**Status**: 🔄 In Progress

## Done when

${doneWhen ?? "- [ ] All scenarios pass.\n- [ ] Task review completed."}

## Task review notes

${reviewVerdict ? `Verdict\n${reviewVerdict}` : "(Filled by task-reviewer.)"}
`;

const scenariosMd = (checked: number, total: number) => {
  const lines = [];
  for (let i = 1; i <= total; i++) {
    lines.push(`- [${i <= checked ? "x" : " "}] **H${i}**: does thing ${i} (covers: B1)`);
  }
  return `# Scenarios\n\n## Happy paths\n\n${lines.join("\n")}\n`;
};

const project = (sprints: SprintInput[], existingStatusMd?: string, dashes?: DashInput[]): ProjectInput => ({
  name: "Demo",
  sprints,
  dashes,
  existingStatusMd,
  today: "2026-07-13",
});

const dashMd = (tasks: string[], reviewVerdict?: string) =>
  phaseMd(tasks, reviewVerdict).replace("## Phase review notes", "## Dash review notes");

// A sprint parked at G3 (phase approved, more phases to go) — a dash may run.
const sprintAtG3: SprintInput = { dir: "0001-demo", sprintMd: sprintMd(["phase-01-a", "phase-02-b"]),
  phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x"], "APPROVE"),
    tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd", "APPROVE"), scenariosMd: scenariosMd(3, 3) }] }] };

// A sprint whose phase is mid-build.
const sprintMidBuild: SprintInput = { dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
  phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y"]),
    tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd"), scenariosMd: scenariosMd(1, 3) }] }] };

// ── parse helpers ──────────────────────────────────────────────────────
describe("parse helpers", () => {
  test("section extracts body up to next heading", () => {
    expect(section("## A\nfoo\n## B\nbar", "A").trim()).toBe("foo");
  });
  test("taskType disambiguates template placeholder", () => {
    expect(taskType("**Type**: tdd / validator")).toBe("unset");
    expect(taskType("**Type**: tdd")).toBe("tdd");
    expect(taskType("**Type**: validator")).toBe("validator");
  });
  test("verdict is order-sensitive", () => {
    expect(verdict("## R\nVerdict\nAPPROVE WITH FIXES", "R")).toBe("APPROVE WITH FIXES");
    expect(verdict("## R\nVerdict\nREWORK", "R")).toBe("REWORK");
    expect(verdict("## R\nVerdict\nAPPROVE", "R")).toBe("APPROVE");
    expect(verdict("## R\n(Filled by reviewer.)", "R")).toBeNull();
  });
  test("verdict takes the LAST token across a re-review after tidy", () => {
    // Original APPROVE WITH FIXES + a `## Fix-list` heading, then a re-review APPROVE
    // that lands after the fix-list heading. Effective verdict is the final APPROVE.
    const md = [
      "## Phase review notes",
      "### Verdict",
      "APPROVE WITH FIXES",
      "## Fix-list (verdict: APPROVE WITH FIXES)",
      "- [x] a.ts:1 — fix",
      "### Re-review after tidy",
      "### Verdict (re-review)",
      "APPROVE",
    ].join("\n");
    expect(verdict(md, "Phase review notes")).toBe("APPROVE");
  });
  test("verdict ignores tokens before the heading", () => {
    const md = "## Behavior outline\nsystem should APPROVE transfers\n## Task review notes\nVerdict\nREWORK";
    expect(verdict(md, "Task review notes")).toBe("REWORK");
  });
  test("verdict ignores tokens buried in prose or fix-list items", () => {
    const md = [
      "## Task review notes",
      "Verdict",
      "APPROVE WITH FIXES",
      "## Fix-list (verdict: APPROVE WITH FIXES)",
      "- [ ] a.ts:1 — REWORK the naming of approveFlow()",
      "- [ ] b.ts:2 — this should APPROVE faster",
    ].join("\n");
    expect(verdict(md, "Task review notes")).toBe("APPROVE WITH FIXES");
  });
  test("verdict accepts a labelled 'Verdict: <token>' line", () => {
    expect(verdict("## R\nVerdict: APPROVE", "R")).toBe("APPROVE");
  });
  test("verdict tolerates trailing punctuation", () => {
    expect(verdict("## R\nVerdict\nAPPROVE.", "R")).toBe("APPROVE");
  });
  test("verdict treats template placeholders (all options listed) as null", () => {
    expect(verdict("## R\nVerdict\n<APPROVE / APPROVE WITH FIXES / REWORK>", "R")).toBeNull();
    expect(verdict("## R\nVerdict: <APPROVE / APPROVE WITH FIXES / REWORK>", "R")).toBeNull();
  });
  test("verdict treats the shipped template's reserved paragraph as null", () => {
    const md = "## Task review notes\n\n(Reserved for `task-reviewer`, which appends its full review here: Scope adherence, Correctness, Test coverage, Code quality, Inward, Outward, Blockers, Recommendations, Verdict — plus a `## Fix-list` section when the verdict is APPROVE WITH FIXES.)";
    expect(verdict(md, "Task review notes")).toBeNull();
  });
  test("hasOpenFixList detects unchecked items only", () => {
    expect(hasOpenFixList("## Fix-list (verdict: APPROVE WITH FIXES)\n- [ ] a.ts:1 — fix")).toBe(true);
    expect(hasOpenFixList("## Fix-list (verdict: APPROVE WITH FIXES)\n- [x] a.ts:1 — fix")).toBe(false);
    expect(hasOpenFixList("no fixlist here")).toBe(false);
  });
  test("hasOpenFixList sees open items in a SECOND fix-list section", () => {
    const md = [
      "## Fix-list (verdict: APPROVE WITH FIXES)",
      "- [x] a.ts:1 — fixed in round 1",
      "## Fix-list (verdict: APPROVE WITH FIXES)",
      "- [ ] b.ts:2 — new item from the re-review",
    ].join("\n");
    expect(hasOpenFixList(md)).toBe(true);
  });
  test("doneWhenProgress excludes the task-review bookkeeping line", () => {
    const md = [
      "## Done when",
      "- [x] docker compose config exits clean",
      "- [ ] Task review completed by `task-reviewer`.",
    ].join("\n");
    expect(doneWhenProgress(md)).toEqual({ total: 1, checked: 1 });
  });
  test("countCheckboxes", () => {
    expect(countCheckboxes("- [x] a\n- [ ] b\n- [X] c")).toEqual({ total: 3, checked: 2 });
  });
  test("parseOutline skips placeholder-parenthetical lines", () => {
    expect(parseOutline("## Phase outline\n1. **p1** — x\n2. **p2** — y", "Phase outline")).toEqual([
      "**p1** — x",
      "**p2** — y",
    ]);
  });
});

// ── stage derivation ─────────────────────────────────────────────────────
describe("deriveProject stages", () => {
  test("no sprints → idle", () => {
    const m = deriveProject(project([]));
    expect(m.stage).toBe("idle");
    expect(m.nextSprintNumber).toBe(1);
    expect(m.sprint).toBe("—");
  });

  test("sprint with no phases → sprint-planning", () => {
    const m = deriveProject(project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]), phases: [] }]));
    expect(m.stage).toBe("sprint-planning");
    expect(m.nextSprintNumber).toBe(2);
    expect(m.upcoming.length).toBe(1);
  });

  test("phase with no tasks → phase-planning", () => {
    const m = deriveProject(
      project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
        phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x"]), tasks: [] }] }]),
    );
    expect(m.stage).toBe("phase-planning");
  });

  test("tdd task, no scenarios.md → scenarios-design", () => {
    const m = deriveProject(project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd") }] }] }]));
    expect(m.stage).toBe("scenarios-design");
  });

  test("tdd task, scenarios partially green → tdd", () => {
    const m = deriveProject(project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd"), scenariosMd: scenariosMd(1, 3) }] }] }]));
    expect(m.stage).toBe("tdd");
    expect(m.nextAction).toContain("1/3");
  });

  test("tdd task, all scenarios green, no verdict → task-review", () => {
    const m = deriveProject(project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd"), scenariosMd: scenariosMd(3, 3) }] }] }]));
    expect(m.stage).toBe("task-review");
  });

  test("validator task, checklist not green → validation", () => {
    const m = deriveProject(project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("validator", undefined, "- [ ] docker compose config") }] }] }]));
    expect(m.stage).toBe("validation");
  });

  test("validator task, checklist green → task-review", () => {
    const m = deriveProject(project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("validator", undefined, "- [x] docker compose config") }] }] }]));
    expect(m.stage).toBe("task-review");
  });

  test("task REWORK → rework", () => {
    const m = deriveProject(project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd", "REWORK"), scenariosMd: scenariosMd(3, 3) }] }] }]));
    expect(m.stage).toBe("rework");
  });

  test("task APPROVE WITH FIXES + open fix-list → post-review-fixes", () => {
    const md = taskMd("tdd", "APPROVE WITH FIXES") +
      "\n## Fix-list (verdict: APPROVE WITH FIXES)\n- [ ] a.ts:1 — fix\n";
    const m = deriveProject(project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x"]),
        tasks: [{ dir: "task-01-x", taskMd: md, scenariosMd: scenariosMd(3, 3) }] }] }]));
    expect(m.stage).toBe("post-review-fixes");
  });

  test("task APPROVE WITH FIXES without any fix-list section → task-review, bookkeeping warning", () => {
    const m = deriveProject(project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd", "APPROVE WITH FIXES"), scenariosMd: scenariosMd(3, 3) }] }] }]));
    expect(m.stage).toBe("task-review");
    expect(m.nextAction).toContain("without a fix-list");
  });

  test("task APPROVE WITH FIXES + fully ticked fix-list → task-review (re-review pending)", () => {
    const md = taskMd("tdd", "APPROVE WITH FIXES") +
      "\n## Fix-list (verdict: APPROVE WITH FIXES)\n- [x] a.ts:1 — fix\n";
    const m = deriveProject(project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y"]),
        tasks: [{ dir: "task-01-x", taskMd: md, scenariosMd: scenariosMd(3, 3) }] }] }]));
    expect(m.stage).toBe("task-review");
    expect(m.nextAction).toContain("re-review");
  });

  test("validator task, checklist green but review line unticked → task-review", () => {
    const doneWhen = "- [x] docker compose config\n- [ ] Task review completed by `task-reviewer`.";
    const m = deriveProject(project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("validator", undefined, doneWhen) }] }] }]));
    expect(m.stage).toBe("task-review");
  });

  test("phase APPROVE WITH FIXES + fully ticked fix-list → phase-review (re-review pending)", () => {
    const pMd = phaseMd(["task-01-x"], "APPROVE WITH FIXES") +
      "\n## Fix-list (verdict: APPROVE WITH FIXES)\n- [x] a.ts:1 — fix\n";
    const m = deriveProject(project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: pMd,
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd", "APPROVE"), scenariosMd: scenariosMd(3, 3) }] }] }]));
    expect(m.stage).toBe("phase-review");
    expect(m.nextAction).toContain("re-review");
  });

  test("task APPROVE with more outline tasks → task-planning (next)", () => {
    const m = deriveProject(project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y", "task-03-z"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd", "APPROVE"), scenariosMd: scenariosMd(3, 3) }] }] }]));
    expect(m.stage).toBe("task-planning");
    expect(m.upcoming.length).toBe(2);
    expect(m.completed.length).toBe(1);
  });

  test("all tasks done, no phase verdict → phase-review", () => {
    const m = deriveProject(project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd", "APPROVE"), scenariosMd: scenariosMd(3, 3) }] }] }]));
    expect(m.stage).toBe("phase-review");
  });

  test("phase APPROVE, more phases remain → phase-review (→ G3)", () => {
    const m = deriveProject(project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a", "phase-02-b"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x"], "APPROVE"),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd", "APPROVE"), scenariosMd: scenariosMd(3, 3) }] }] }]));
    expect(m.stage).toBe("phase-review");
    expect(m.nextAction).toContain("next phase");
    expect(m.upcoming.length).toBe(1);
  });

  test("phase APPROVE, all phases done → sprint-complete", () => {
    const m = deriveProject(project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x"], "APPROVE"),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd", "APPROVE"), scenariosMd: scenariosMd(3, 3) }] }] }]));
    expect(m.stage).toBe("sprint-complete");
    expect(m.nextAction).toContain("0002");
  });
});

// ── dashes ─────────────────────────────────────────────────────────────
describe("deriveProject dashes", () => {
  test("no dashes → sprint view, dash state none", () => {
    const m = deriveProject(project([sprintAtG3]));
    expect(m.stage).toBe("phase-review");
    expect(m.dash).toBe("—");
    expect(m.dashState).toBe("none");
    expect(m.sprintAtGate).toBe(true);
    expect(m.nextDashNumber).toBe(1);
  });

  test("phase mid-build → sprint not at gate", () => {
    expect(deriveProject(project([sprintMidBuild])).sprintAtGate).toBe(false);
  });

  test("phase planned but unbuilt (G2) → sprint at gate", () => {
    const m = deriveProject(project([{ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x"]), tasks: [] }] }]));
    expect(m.sprintAtGate).toBe(true);
  });

  test("dash planned, sprint at gate → dash-planning focus", () => {
    const m = deriveProject(project([sprintAtG3], undefined,
      [{ dir: "0001-fix", dashMd: dashMd(["task-01-x", "task-02-y"]), tasks: [] }]));
    expect(m.stage).toBe("dash-planning");
    expect(m.dash).toBe("0001-fix");
    expect(m.dashState).toBe("planned");
    expect(m.nextAction).toContain("/build-dash");
    expect(m.upcoming.length).toBe(2);
    expect(m.nextDashNumber).toBe(2);
  });

  test("dash planned with no sprints at all → dash-planning focus", () => {
    const m = deriveProject(project([], undefined,
      [{ dir: "0001-fix", dashMd: dashMd(["task-01-x"]), tasks: [] }]));
    expect(m.stage).toBe("dash-planning");
  });

  test("dash planned while a phase is mid-build → sprint keeps the focus", () => {
    const m = deriveProject(project([sprintMidBuild], undefined,
      [{ dir: "0001-fix", dashMd: dashMd(["task-01-x"]), tasks: [] }]));
    expect(m.stage).toBe("tdd");
    expect(m.dashState).toBe("planned");
    expect(m.inProgress[0]).toContain("phase-01-a");
  });

  test("dash mid-TDD → tdd", () => {
    const m = deriveProject(project([sprintAtG3], undefined,
      [{ dir: "0001-fix", dashMd: dashMd(["task-01-x"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd"), scenariosMd: scenariosMd(2, 4) }] }]));
    expect(m.stage).toBe("tdd");
    expect(m.task).toBe("task-01-x");
    expect(m.nextAction).toContain("2/4");
  });

  test("dash task REWORK → rework with dash-scoped paths and commands", () => {
    const m = deriveProject(project([sprintAtG3], undefined,
      [{ dir: "0001-fix", dashMd: dashMd(["task-01-x", "task-02-y"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd", "REWORK"), scenariosMd: scenariosMd(3, 3) }] }]));
    expect(m.stage).toBe("rework");
    expect(m.dashState).toBe("open");
    expect(m.nextAction).toContain("/build-dash");
    expect(m.inProgress[0]).toBe("dashes/0001-fix/task-01-x — rework");
    expect(m.phase).toBe("phase-01-a");
  });

  test("dash tasks all closed, no verdict → dash-review", () => {
    const m = deriveProject(project([sprintAtG3], undefined,
      [{ dir: "0001-fix", dashMd: dashMd(["task-01-x"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd", "APPROVE"), scenariosMd: scenariosMd(3, 3) }] }]));
    expect(m.stage).toBe("dash-review");
    expect(m.nextAction).toContain("dash review");
    expect(m.completed).toEqual(["dashes/0001-fix/task-01-x — ✅"]);
  });

  test("dash fix-list open → post-review-fixes via /build-dash", () => {
    const dMd = dashMd(["task-01-x"], "APPROVE WITH FIXES") +
      "\n## Fix-list (verdict: APPROVE WITH FIXES)\n- [ ] a.ts:1 — fix\n";
    const m = deriveProject(project([sprintAtG3], undefined,
      [{ dir: "0001-fix", dashMd: dMd,
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd", "APPROVE"), scenariosMd: scenariosMd(3, 3) }] }]));
    expect(m.stage).toBe("post-review-fixes");
    expect(m.nextAction).toContain("dash fix-list");
  });

  test("approved dash → falls back to the sprint view, listed as done", () => {
    const m = deriveProject(project([sprintAtG3], undefined,
      [{ dir: "0001-fix", dashMd: dashMd(["task-01-x"], "APPROVE"),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd", "APPROVE"), scenariosMd: scenariosMd(3, 3) }] }]));
    expect(m.stage).toBe("phase-review");
    expect(m.dash).toBe("—");
    expect(m.dashState).toBe("none");
    expect(m.dashStatus).toEqual(["0001-fix — ✅ (1/1 tasks planned, approved)"]);
  });

  test("renders the Dash line and section", () => {
    const input = project([sprintAtG3], undefined,
      [{ dir: "0001-fix", dashMd: dashMd(["task-01-x"]), tasks: [] }]);
    const out = renderStatus(input, deriveProject(input));
    expect(out).toContain("**Dash**: 0001-fix");
    expect(out).toContain("## Dash status\n\n- 0001-fix — ❌ (0/1 tasks planned)");
  });
});

// ── rendering ──────────────────────────────────────────────────────────
describe("renderStatus", () => {
  test("preserves the Notes section verbatim", () => {
    const existing = `# Demo — Status\n\n**Stage**: idle\n\n## Notes\n\n- keep me exactly\n- and me`;
    const m = deriveProject(project([], existing));
    const out = renderStatus(project([], existing), m);
    expect(out).toContain("- keep me exactly\n- and me");
    expect(out).toContain("# Demo — Status");
    expect(out).toContain("**Stage**: idle");
  });

  test("uses default Notes when none exist", () => {
    const m = deriveProject(project([]));
    const out = renderStatus(project([]), m);
    expect(out).toContain("## Notes");
    expect(out).toContain("preserved verbatim");
  });
});

// ── counter ────────────────────────────────────────────────────────────
describe("reconcileCounter", () => {
  const readme = "# Sprints\n\n## Next sprint number\n\n**Next**: `0001`\n";
  test("updates when behind", () => {
    const r = reconcileCounter(readme, 2);
    expect(r.changed).toBe(true);
    expect(r.content).toContain("**Next**: `0002`");
    expect(r.from).toBe("0001");
    expect(r.to).toBe("0002");
  });
  test("idempotent when already correct", () => {
    expect(reconcileCounter(readme, 1).changed).toBe(false);
  });
  test("monotonic: never regresses a counter ahead of disk", () => {
    const ahead = "# Sprints\n\n## Next sprint number\n\n**Next**: `0005`\n";
    const r = reconcileCounter(ahead, 2);
    expect(r.changed).toBe(false);
    expect(r.content).toContain("**Next**: `0005`");
  });
  test("no counter line → no change", () => {
    expect(reconcileCounter("# Sprints\nno counter", 3).changed).toBe(false);
  });
});
