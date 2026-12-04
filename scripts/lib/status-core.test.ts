import { describe, expect, test } from "bun:test";
import {
  countCheckboxes,
  deriveProject,
  doneWhenProgress,
  hasOpenFixList,
  headerField,
  parseOutline,
  renderStatus,
  resolveUnit,
  section,
  taskType,
  verdict,
  type DashInput,
  type ProjectInput,
  type SprintInput,
  type UnitStatus,
} from "./status-core";

// ── fixtures ───────────────────────────────────────────────────────────
const sprintMd = (phases: string[], header = "") => `# Sprint: Demo

**Status**: 🔄 In Progress
${header}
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

const dashMd = (tasks: string[], reviewVerdict?: string, header = "") =>
  phaseMd(tasks, reviewVerdict)
    .replace("## Phase review notes", "## Dash review notes")
    .replace("**Status**: 🔄 In Progress\n", `**Status**: 🔄 In Progress\n${header}`);

const project = (sprints: SprintInput[], dashes?: DashInput[], extra: Partial<ProjectInput> = {}): ProjectInput => ({
  name: "Demo",
  sprints,
  dashes,
  ...extra,
});

const unitOf = (s: SprintInput): UnitStatus => deriveProject(project([s])).units[0];
const dashUnitOf = (d: DashInput): UnitStatus => deriveProject(project([], [d])).units[0];

const approvedTask = { dir: "task-01-x", taskMd: taskMd("tdd", "APPROVE"), scenariosMd: scenariosMd(3, 3) };

const completeSprint = (dir: string, header = ""): SprintInput => ({ dir, sprintMd: sprintMd(["phase-01-a"], header),
  phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x"], "APPROVE"), tasks: [approvedTask] }] });

const midBuildSprint = (dir: string, header = ""): SprintInput => ({ dir, sprintMd: sprintMd(["phase-01-a"], header),
  phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y"]),
    tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd"), scenariosMd: scenariosMd(1, 3) }] }] });

const plannedSprint = (dir: string, header = ""): SprintInput =>
  ({ dir, sprintMd: sprintMd(["phase-01-a"], header), phases: [] });

const approvedDash = (dir: string, header = ""): DashInput =>
  ({ dir, dashMd: dashMd(["task-01-x"], "APPROVE", header), tasks: [approvedTask] });

const plannedDash = (dir: string, header = ""): DashInput =>
  ({ dir, dashMd: dashMd(["task-01-x"], undefined, header), tasks: [] });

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
  test("headerField reads a set value", () => {
    expect(headerField("**Owner**: Diogo Baeder\n", "Owner")).toBe("Diogo Baeder");
  });
  test.each(["—", "-", "", "<name>", "[git user]"])("headerField treats %p as unset", (v) => {
    expect(headerField(`**Owner**: ${v}\n`, "Owner")).toBeUndefined();
  });
  test("headerField: an empty field does not swallow the next line", () => {
    expect(headerField("**Owner**:\n**Roadmap entry**: Billing", "Owner")).toBeUndefined();
  });
});

// ── per-unit stage derivation (sprints) ──────────────────────────────────
describe("sprint stages", () => {
  test("sprint with no phases → sprint-planning", () => {
    const u = unitOf({ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]), phases: [] });
    expect(u.stage).toBe("sprint-planning");
    expect(u.closed).toBe(false);
    expect(u.upcoming.length).toBe(1);
  });

  test("phase with no tasks → phase-planning", () => {
    const u = unitOf({ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x"]), tasks: [] }] });
    expect(u.stage).toBe("phase-planning");
  });

  test("tdd task, no scenarios.md → scenarios-design", () => {
    const u = unitOf({ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd") }] }] });
    expect(u.stage).toBe("scenarios-design");
  });

  test("tdd task, scenarios partially green → tdd", () => {
    const u = unitOf(midBuildSprint("0001-demo"));
    expect(u.stage).toBe("tdd");
    expect(u.phase).toBe("phase-01-a");
    expect(u.task).toBe("task-01-x");
    expect(u.nextAction).toContain("1/3");
  });

  test("tdd task, all scenarios green, no verdict → task-review", () => {
    const u = unitOf({ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd"), scenariosMd: scenariosMd(3, 3) }] }] });
    expect(u.stage).toBe("task-review");
  });

  test("validator task, checklist not green → validation", () => {
    const u = unitOf({ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("validator", undefined, "- [ ] docker compose config") }] }] });
    expect(u.stage).toBe("validation");
  });

  test("validator task, checklist green → task-review", () => {
    const u = unitOf({ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("validator", undefined, "- [x] docker compose config") }] }] });
    expect(u.stage).toBe("task-review");
  });

  test("validator task, checklist green but review line unticked → task-review", () => {
    const doneWhen = "- [x] docker compose config\n- [ ] Task review completed by `task-reviewer`.";
    const u = unitOf({ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("validator", undefined, doneWhen) }] }] });
    expect(u.stage).toBe("task-review");
  });

  test("task REWORK → rework", () => {
    const u = unitOf({ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd", "REWORK"), scenariosMd: scenariosMd(3, 3) }] }] });
    expect(u.stage).toBe("rework");
  });

  test("task APPROVE WITH FIXES + open fix-list → post-review-fixes", () => {
    const md = taskMd("tdd", "APPROVE WITH FIXES") +
      "\n## Fix-list (verdict: APPROVE WITH FIXES)\n- [ ] a.ts:1 — fix\n";
    const u = unitOf({ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x"]),
        tasks: [{ dir: "task-01-x", taskMd: md, scenariosMd: scenariosMd(3, 3) }] }] });
    expect(u.stage).toBe("post-review-fixes");
  });

  test("task APPROVE WITH FIXES without any fix-list section → task-review, bookkeeping warning", () => {
    const u = unitOf({ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y"]),
        tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd", "APPROVE WITH FIXES"), scenariosMd: scenariosMd(3, 3) }] }] });
    expect(u.stage).toBe("task-review");
    expect(u.nextAction).toContain("without a fix-list");
  });

  test("task APPROVE WITH FIXES + fully ticked fix-list → task-review (re-review pending)", () => {
    const md = taskMd("tdd", "APPROVE WITH FIXES") +
      "\n## Fix-list (verdict: APPROVE WITH FIXES)\n- [x] a.ts:1 — fix\n";
    const u = unitOf({ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y"]),
        tasks: [{ dir: "task-01-x", taskMd: md, scenariosMd: scenariosMd(3, 3) }] }] });
    expect(u.stage).toBe("task-review");
    expect(u.nextAction).toContain("re-review");
  });

  test("phase APPROVE WITH FIXES + fully ticked fix-list → phase-review (re-review pending)", () => {
    const pMd = phaseMd(["task-01-x"], "APPROVE WITH FIXES") +
      "\n## Fix-list (verdict: APPROVE WITH FIXES)\n- [x] a.ts:1 — fix\n";
    const u = unitOf({ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: pMd, tasks: [approvedTask] }] });
    expect(u.stage).toBe("phase-review");
    expect(u.nextAction).toContain("re-review");
  });

  test("task APPROVE with more outline tasks → task-planning (next)", () => {
    const u = unitOf({ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x", "task-02-y", "task-03-z"]),
        tasks: [approvedTask] }] });
    expect(u.stage).toBe("task-planning");
    expect(u.upcoming.length).toBe(2);
    expect(u.completed.length).toBe(1);
  });

  test("all tasks done, no phase verdict → phase-review", () => {
    const u = unitOf({ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x"]), tasks: [approvedTask] }] });
    expect(u.stage).toBe("phase-review");
    expect(u.closed).toBe(false);
  });

  test("phase APPROVE, more phases remain → phase-review (→ G3), still open", () => {
    const u = unitOf({ dir: "0001-demo", sprintMd: sprintMd(["phase-01-a", "phase-02-b"]),
      phases: [{ dir: "phase-01-a", phaseMd: phaseMd(["task-01-x"], "APPROVE"), tasks: [approvedTask] }] });
    expect(u.stage).toBe("phase-review");
    expect(u.closed).toBe(false);
    expect(u.nextAction).toContain("next phase");
    expect(u.upcoming.length).toBe(1);
  });

  test("phase APPROVE, all phases done → sprint-complete, closed", () => {
    const u = unitOf(completeSprint("0001-demo"));
    expect(u.stage).toBe("sprint-complete");
    expect(u.closed).toBe(true);
  });
});

// ── per-unit stage derivation (dashes) ───────────────────────────────────
describe("dash stages", () => {
  test("dash planned, no tasks → dash-planning", () => {
    const u = dashUnitOf({ dir: "0001-fix", dashMd: dashMd(["task-01-x", "task-02-y"]), tasks: [] });
    expect(u.stage).toBe("dash-planning");
    expect(u.nextAction).toContain("/build-dash");
    expect(u.upcoming.length).toBe(2);
  });

  test("dash mid-TDD → tdd", () => {
    const u = dashUnitOf({ dir: "0001-fix", dashMd: dashMd(["task-01-x"]),
      tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd"), scenariosMd: scenariosMd(2, 4) }] });
    expect(u.stage).toBe("tdd");
    expect(u.task).toBe("task-01-x");
    expect(u.phase).toBe("—");
    expect(u.nextAction).toContain("2/4");
  });

  test("dash task REWORK → rework with dash-scoped paths and commands", () => {
    const u = dashUnitOf({ dir: "0001-fix", dashMd: dashMd(["task-01-x", "task-02-y"]),
      tasks: [{ dir: "task-01-x", taskMd: taskMd("tdd", "REWORK"), scenariosMd: scenariosMd(3, 3) }] });
    expect(u.stage).toBe("rework");
    expect(u.nextAction).toContain("/build-dash");
    expect(u.inProgress[0]).toBe("dashes/0001-fix/task-01-x — rework");
  });

  test("dash tasks all closed, no verdict → dash-review", () => {
    const u = dashUnitOf({ dir: "0001-fix", dashMd: dashMd(["task-01-x"]), tasks: [approvedTask] });
    expect(u.stage).toBe("dash-review");
    expect(u.nextAction).toContain("dash review");
    expect(u.completed).toEqual(["dashes/0001-fix/task-01-x — ✅"]);
  });

  test("dash fix-list open → post-review-fixes via /build-dash", () => {
    const dMd = dashMd(["task-01-x"], "APPROVE WITH FIXES") +
      "\n## Fix-list (verdict: APPROVE WITH FIXES)\n- [ ] a.ts:1 — fix\n";
    const u = dashUnitOf({ dir: "0001-fix", dashMd: dMd, tasks: [approvedTask] });
    expect(u.stage).toBe("post-review-fixes");
    expect(u.nextAction).toContain("dash fix-list");
  });

  test("approved dash → dash-complete, closed", () => {
    const u = dashUnitOf(approvedDash("0001-fix"));
    expect(u.stage).toBe("dash-complete");
    expect(u.closed).toBe(true);
  });
});

// ── project model ────────────────────────────────────────────────────────
describe("deriveProject", () => {
  test("derives every sprint and dash independently, refs by kind", () => {
    const m = deriveProject(project(
      [midBuildSprint("0001-old"), plannedSprint("202612041530-new")],
      [plannedDash("202612011200-fix")],
    ));
    expect(m.units.map((u) => [u.ref, u.stage])).toEqual([
      ["sprints/0001-old", "tdd"],
      ["dashes/202612011200-fix", "dash-planning"],
      ["sprints/202612041530-new", "sprint-planning"],
    ]);
  });

  test("open lists only non-closed units, ascending by dir name across kinds", () => {
    const m = deriveProject(project(
      [completeSprint("0001-done"), plannedSprint("202612041530-b")],
      [approvedDash("0001-fix"), plannedDash("202612041200-a")],
    ));
    expect(m.open.map((u) => u.ref)).toEqual(["dashes/202612041200-a", "sprints/202612041530-b"]);
  });

  test("parses Owner, Roadmap entry and Learnings read from the unit headers", () => {
    const header = "**Owner**: Diogo\n**Roadmap entry**: Billing export\n" +
      "**Learnings read**: sprints/0001-a, ai-assistance/dashes/0002-b/\n";
    const m = deriveProject(project([plannedSprint("202612041530-s", header)],
      [plannedDash("202612041531-d", "**Owner**: Ana\n")]));
    const [s, d] = m.units;
    expect(s.owner).toBe("Diogo");
    expect(s.roadmapEntry).toBe("Billing export");
    expect(s.learningsRead).toEqual(["sprints/0001-a", "dashes/0002-b"]);
    expect(d.owner).toBe("Ana");
  });

  test("nothing open → project next action is to plan a sprint or a dash", () => {
    const m = deriveProject(project([completeSprint("0001-done")]));
    expect(m.open).toEqual([]);
    expect(m.nextAction).toBe("Plan a sprint (/plan-sprint <roadmap entry>) or a dash (/plan-dash <goal>)");
  });

  test("tooling placeholder → warning, and it takes precedence as the project next action", () => {
    const toolingMd = "## Key commands\n\n- **Quality gate:** `<command>` — runs lint.\n";
    const m = deriveProject(project([], [], { toolingMd }));
    const message = "fill in project/standards/tooling.md — the quality gate is still a placeholder";
    expect(m.warnings).toContain(message);
    expect(m.nextAction).toBe(message);
  });

  test("filled-in tooling → no warning", () => {
    const toolingMd = "- **Quality gate:** `just check` — runs lint.\n";
    expect(deriveProject(project([], [], { toolingMd })).warnings).toEqual([]);
  });

  test("a leftover STATUS.md → warning", () => {
    const m = deriveProject(project([], [], { statusMdExists: true }));
    expect(m.warnings).toEqual(["STATUS.md is no longer generated — remove it (scaffold --upgrade does)"]);
  });

  test("keeps the sprint and dash one-liners", () => {
    const m = deriveProject(project([completeSprint("0001-done")], [plannedDash("0001-fix")]));
    expect(m.sprintStatus).toEqual(["0001-done — ✅ (1/1 phases planned, 1 approved)"]);
    expect(m.dashStatus).toEqual(["0001-fix — ❌ (0/1 tasks planned)"]);
  });
});

describe("roadmap claims", () => {
  test("groups sprints by entry (trimmed, case-insensitive) with open/closed state", () => {
    const m = deriveProject(project([
      completeSprint("0001-a", "**Roadmap entry**: Billing export \n"),
      plannedSprint("202612041530-b", "**Roadmap entry**: billing EXPORT\n"),
      plannedSprint("202612041531-c", "**Roadmap entry**: Search\n"),
      plannedSprint("202612041532-d", "**Roadmap entry**: —\n"),
    ]));
    expect(m.roadmapClaims).toEqual([
      { entry: "Billing export", sprints: [
        { ref: "sprints/0001-a", closed: true },
        { ref: "sprints/202612041530-b", closed: false },
      ] },
      { entry: "Search", sprints: [{ ref: "sprints/202612041531-c", closed: false }] },
    ]);
  });

  test("the same entry on two sprints → a warning naming both", () => {
    const m = deriveProject(project([
      plannedSprint("202612041530-a", "**Roadmap entry**: Search\n"),
      plannedSprint("202612041531-b", "**Roadmap entry**: search\n"),
    ]));
    expect(m.warnings).toEqual([
      'roadmap entry "Search" is claimed by 2 sprints: sprints/202612041530-a, sprints/202612041531-b',
    ]);
  });
});

describe("unread learnings", () => {
  test("lists closed units no unit has recorded as read; open units never count", () => {
    const m = deriveProject(project(
      [completeSprint("202612011200-a"), midBuildSprint("202612021200-b", "**Learnings read**: dashes/202612011300-d\n")],
      [approvedDash("202612011300-d"), approvedDash("202612011400-e")],
    ));
    expect(m.unreadLearnings).toEqual([
      "ai-assistance/sprints/202612011200-a/learnings.md",
      "ai-assistance/dashes/202612011400-e/learnings.md",
    ]);
  });

  test("legacy: a legacy sprint followed by a later legacy sprint counts as read", () => {
    const m = deriveProject(project([completeSprint("0001-a"), completeSprint("0002-b")]));
    expect(m.unreadLearnings).toEqual(["ai-assistance/sprints/0002-b/learnings.md"]);
  });

  test("legacy: a timestamped sprint does not mark the last legacy sprint as read", () => {
    const m = deriveProject(project([completeSprint("0001-a"), plannedSprint("202612041530-b")]));
    expect(m.unreadLearnings).toEqual(["ai-assistance/sprints/0001-a/learnings.md"]);
  });

  test("legacy: 'Dash learnings read through' covers legacy dashes up to its number", () => {
    const m = deriveProject(project(
      [plannedSprint("0003-s", "**Dash learnings read through**: 0002\n")],
      [approvedDash("0001-a"), approvedDash("0002-b"), approvedDash("0003-c")],
    ));
    expect(m.unreadLearnings).toEqual(["ai-assistance/dashes/0003-c/learnings.md"]);
  });
});

// ── rendering ──────────────────────────────────────────────────────────
describe("renderStatus", () => {
  const input = project(
    [completeSprint("0001-done"), midBuildSprint("202612041530-foo", "**Owner**: Diogo\n**Roadmap entry**: Search\n")],
    [plannedDash("202612041600-fix")],
  );
  const model = deriveProject(input);
  const out = renderStatus(input, model);

  test("lists each open unit on one line with stage, owner, position and next action", () => {
    expect(out).toContain(
      "## Open units\n\n" +
      "- sprints/202612041530-foo — tdd — owner: Diogo — phase-01-a/task-01-x — next: Run the TDD loop (1/3 scenarios green)\n" +
      "- dashes/202612041600-fix — dash-planning — next: Review the dash plan and Behavior outline, then run /build-dash\n",
    );
  });

  test("renders a block per open unit and none for closed ones", () => {
    expect(out).toContain(
      "## sprints/202612041530-foo\n\n**Stage**: tdd\n**Phase**: phase-01-a\n**Task**: task-01-x\n" +
      "**Owner**: Diogo\n**Roadmap entry**: Search\n**Next action**: Run the TDD loop (1/3 scenarios green)\n\n" +
      "### Completed\n\n- (nothing yet)\n\n### In progress\n\n- 202612041530-foo/phase-01-a/task-01-x — tdd",
    );
    expect(out).toContain("## dashes/202612041600-fix\n\n**Stage**: dash-planning\n**Task**: —\n**Owner**: —\n");
    expect(out).not.toContain("## sprints/0001-done");
  });

  test("renders the project-wide sections", () => {
    expect(out.startsWith("# Demo — Status\n\n## Open units")).toBe(true);
    expect(out).toContain("## Sprint status\n\n- 0001-done — ✅");
    expect(out).toContain("## Dash status\n\n- 202612041600-fix — ❌ (0/1 tasks planned)");
    expect(out).toContain("## Roadmap claims\n\n- Search — sprints/202612041530-foo (open)");
    expect(out).toContain("## Unread learnings\n\n- ai-assistance/sprints/0001-done/learnings.md");
    expect(out).toContain("## Warnings\n\n- (none)\n");
  });

  test("nothing open → a (none) line carrying the project next action", () => {
    const empty = project([]);
    expect(renderStatus(empty, deriveProject(empty))).toContain(
      "## Open units\n\n- (none) — next: Plan a sprint (/plan-sprint <roadmap entry>) or a dash (/plan-dash <goal>)",
    );
  });

  test("with a unit ref → only that unit's block, closed units included", () => {
    const block = renderStatus(input, model, "sprints/0001-done");
    expect(block.startsWith("## sprints/0001-done\n\n**Stage**: sprint-complete")).toBe(true);
    expect(block).not.toContain("## Open units");
    expect(block).not.toContain("202612041530-foo");
  });

  test("an unknown unit ref throws", () => {
    expect(() => renderStatus(input, model, "sprints/9999-nope")).toThrow('unknown unit "sprints/9999-nope"');
  });
});

describe("resolveUnit", () => {
  const { units } = deriveProject(project([plannedSprint("202612041530-foo"), plannedSprint("0001-same")],
    [plannedDash("0001-same")]));

  test.each([
    "sprints/202612041530-foo",
    "ai-assistance/sprints/202612041530-foo",
    "sprints/202612041530-foo/",
    "202612041530-foo",
  ])("accepts %p", (ref) => {
    expect(resolveUnit(units, ref).ref).toBe("sprints/202612041530-foo");
  });

  test("a bare dir shared by a sprint and a dash is ambiguous", () => {
    expect(() => resolveUnit(units, "0001-same")).toThrow("ambiguous");
  });

  test("the kind-qualified ref disambiguates", () => {
    expect(resolveUnit(units, "dashes/0001-same").kind).toBe("dash");
  });
});
