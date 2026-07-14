// Pure, deterministic logic behind `status.ts` — no filesystem access here, so
// it is trivially testable: feed it in-memory documents, assert on the model.
//
// `status.ts` walks the `ai-assistance/sprints/` tree and hands us the raw
// markdown of every sprint/phase/task doc as `ProjectInput`. We derive *where
// the project stopped* (current sprint/phase/task + one workflow stage) and
// render `STATUS.md`. Disk is the single source of truth; the only thing we
// preserve verbatim from an existing STATUS.md is its `## Notes` section.
//
// ─────────────────────────────────────────────────────────────────────────
// Stage derivation is a reconstruction (the original logic was not in the
// bundle). It keys off STRUCTURAL signals — which dirs/files exist, which
// checkboxes are ticked, which review verdicts are present — rather than the
// human-maintained `**Status**:` markers, because structure can't drift.
// The mapping, current unit → stage:
//
//   no sprints                                        → idle
//   sprint dir, no phase dirs                         → sprint-planning
//   phase dir, no task dirs                           → phase-planning
//   task (tdd)  no scenarios.md                       → scenarios-design
//   task (unset type) only task.md                    → task-planning
//   task (tdd)  scenarios not all ticked              → tdd
//   task (tdd)  scenarios all ticked, no verdict      → task-review
//   task (validator) "Done when" not all ticked       → validation
//   task (validator) "Done when" all ticked, no verdict → task-review
//   task verdict REWORK                               → rework
//   task verdict APPROVE WITH FIXES (open fix-list)   → post-review-fixes
//   task verdict APPROVE, more outline tasks remain   → task-planning (next task)
//   all tasks done, no phase verdict                  → phase-review
//   phase verdict REWORK                              → rework
//   phase verdict APPROVE WITH FIXES (open fix-list)  → post-review-fixes
//   phase verdict APPROVE, more outline phases remain → phase-review (→ G3, next phase)
//   phase verdict APPROVE, all outline phases done    → sprint-complete
// ─────────────────────────────────────────────────────────────────────────

export type Stage =
  | "sprint-planning"
  | "phase-planning"
  | "task-planning"
  | "scenarios-design"
  | "tdd"
  | "validation"
  | "task-review"
  | "post-review-fixes"
  | "rework"
  | "phase-review"
  | "sprint-complete"
  | "idle";

export interface TaskInput {
  dir: string; // e.g. "task-01-slug"
  taskMd: string;
  scenariosMd?: string;
}
export interface PhaseInput {
  dir: string; // e.g. "phase-01-slug"
  phaseMd: string;
  tasks: TaskInput[];
}
export interface SprintInput {
  dir: string; // e.g. "0001-slug"
  sprintMd: string;
  phases: PhaseInput[];
}
export interface ProjectInput {
  name: string;
  sprints: SprintInput[]; // sorted ascending by dir name
  existingStatusMd?: string;
  today: string; // YYYY-MM-DD
}

export interface StatusModel {
  nextSprintNumber: number; // the number the NEXT new sprint should take
  stage: Stage;
  sprint: string; // display string or "—"
  phase: string;
  task: string;
  nextAction: string;
  completed: string[];
  inProgress: string[];
  upcoming: string[];
  sprintStatus: string[];
}

// ── small markdown parse helpers ─────────────────────────────────────────

/** Extract the body of a `## <heading>` section, up to the next `## ` (or EOF). */
export function section(md: string, heading: string): string {
  const lines = md.split("\n");
  const start = lines.findIndex(
    (l) => l.trim().toLowerCase() === `## ${heading}`.toLowerCase(),
  );
  if (start === -1) return "";
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^##\s/.test(l));
  return (end === -1 ? rest : rest.slice(0, end)).join("\n");
}

type DocStatus = "done" | "in-progress" | "not-started" | "unset";

/**
 * Read the `**Status**:` marker. A freshly-copied template still carries all
 * three markers on that line — we treat "more than one marker present" as
 * `unset` and fall back to structural signals.
 */
export function docStatus(md: string): DocStatus {
  const m = md.match(/^\*\*Status\*\*:\s*(.+)$/m);
  if (!m) return "unset";
  const line = m[1];
  const markers = [
    line.includes("✅") ? "done" : null,
    line.includes("🔄") ? "in-progress" : null,
    line.includes("❌") ? "not-started" : null,
  ].filter(Boolean) as DocStatus[];
  if (markers.length !== 1) return "unset";
  return markers[0];
}

export type Verdict = "APPROVE" | "APPROVE WITH FIXES" | "REWORK" | null;

/**
 * Find the *effective* review verdict at/after a named heading. Scans from the
 * heading to end-of-file (not just the bounded section) and returns the LAST
 * verdict token in document order — so a re-review verdict appended after a tidy
 * pass wins over the original, even when an intervening `## Fix-list` heading (or
 * the words inside it) would otherwise shadow it. Returns null if none present
 * (e.g. a blank template section).
 */
export function verdict(md: string, heading: string): Verdict {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const start = md.search(new RegExp(`^##\\s+${escaped}\\s*$`, "mi"));
  if (start === -1) return null;
  const region = md.slice(start);
  // Order in the alternation matters: the multi-word verdict must precede the
  // bare word so "APPROVE WITH FIXES" is never classified as "APPROVE".
  const re = /\b(REWORK|APPROVE WITH FIXES|APPROVE)\b/g;
  let last: string | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(region)) !== null) last = m[1];
  return (last as Verdict) ?? null;
}

/** True when a `## Fix-list (verdict: APPROVE WITH FIXES)` has ≥1 unchecked item. */
export function hasOpenFixList(md: string): boolean {
  const idx = md.toLowerCase().indexOf("## fix-list");
  if (idx === -1) return false;
  const rest = md.slice(idx).split("\n").slice(1);
  const end = rest.findIndex((l) => /^##\s/.test(l));
  const body = (end === -1 ? rest : rest.slice(0, end)).join("\n");
  return /^\s*[-*]\s*\[ \]/m.test(body);
}

/** Count `- [ ]` / `- [x]` checkboxes within a slice of markdown. */
export function countCheckboxes(md: string): { total: number; checked: number } {
  const boxes = md.match(/^\s*[-*]\s*\[[ xX]\]/gm) ?? [];
  const checked = boxes.filter((b) => /\[[xX]\]/.test(b)).length;
  return { total: boxes.length, checked };
}

export type TaskType = "tdd" | "validator" | "unset";

export function taskType(md: string): TaskType {
  const m = md.match(/^\*\*Type\*\*:\s*(.+)$/m);
  if (!m) return "unset";
  const line = m[1].toLowerCase();
  const hasTdd = /\btdd\b/.test(line);
  const hasVal = /\bvalidator\b/.test(line);
  if (hasTdd && !hasVal) return "tdd";
  if (hasVal && !hasTdd) return "validator";
  return "unset"; // template placeholder "tdd / validator"
}

/** Parse ordered/bulleted list items under a `## <heading>` into their text. */
export function parseOutline(md: string, heading: string): string[] {
  return section(md, heading)
    .split("\n")
    .map((l) => l.match(/^\s*(?:\d+\.|[-*])\s+(.*\S)\s*$/))
    .filter((m): m is RegExpMatchArray => m !== null)
    .map((m) => m[1].trim())
    .filter((t) => !/^\(/.test(t)); // skip placeholder "(nothing yet)" style lines
}

function sprintNumber(dir: string): number {
  const m = dir.match(/^(\d{4})-/);
  return m ? parseInt(m[1], 10) : NaN;
}

function pad4(n: number): string {
  return String(n).padStart(4, "0");
}

// ── the derivation ───────────────────────────────────────────────────────

export function deriveProject(input: ProjectInput): StatusModel {
  const sprints = input.sprints;

  if (sprints.length === 0) {
    return {
      nextSprintNumber: 1,
      stage: "idle",
      sprint: "—",
      phase: "—",
      task: "—",
      nextAction: "Plan Sprint 0001 (see project/roadmap.md)",
      completed: [],
      inProgress: [],
      upcoming: [],
      sprintStatus: [],
    };
  }

  const nums = sprints.map((s) => sprintNumber(s.dir)).filter((n) => !isNaN(n));
  const maxNum = nums.length ? Math.max(...nums) : sprints.length;
  const nextSprintNumber = maxNum + 1;

  const cur = sprints[sprints.length - 1];
  const phaseOutline = parseOutline(cur.sprintMd, "Phase outline");

  // Per-sprint one-liners for the Sprint status section.
  const sprintStatus = sprints.map((s) => {
    const outline = parseOutline(s.sprintMd, "Phase outline");
    const built = s.phases.length;
    const approved = s.phases.filter(
      (p) => verdict(p.phaseMd, "Phase review notes") === "APPROVE",
    ).length;
    const marker =
      outline.length > 0 && approved >= outline.length && built >= outline.length
        ? "✅"
        : built > 0
          ? "🔄"
          : "❌";
    const denom = outline.length || built;
    return `${s.dir} — ${marker} (${built}/${denom || "?"} phases planned, ${approved} approved)`;
  });

  const base = {
    nextSprintNumber,
    sprint: cur.dir,
    sprintStatus,
  };

  // Sprint planned, no phases yet → awaiting G1 review / first phase plan.
  if (cur.phases.length === 0) {
    return {
      ...base,
      stage: "sprint-planning",
      phase: "—",
      task: "—",
      nextAction: "Review the sprint plan (G1), then plan the first phase",
      completed: [],
      inProgress: [`${cur.dir} — sprint-planning`],
      upcoming: phaseOutline,
    };
  }

  const curPhase = cur.phases[cur.phases.length - 1];
  const taskOutline = parseOutline(curPhase.phaseMd, "Task outline");
  const completedTasks = curPhase.tasks
    .filter((t) => verdict(t.taskMd, "Task review notes") === "APPROVE")
    .map((t) => `${curPhase.dir}/${t.dir} — ✅`);

  // Phase planned, no tasks yet → awaiting G2 review / build.
  if (curPhase.tasks.length === 0) {
    return {
      ...base,
      stage: "phase-planning",
      phase: curPhase.dir,
      task: "—",
      nextAction:
        "Review the phase plan and Behavior outline (G2), then start the build run",
      completed: [],
      inProgress: [`${cur.dir}/${curPhase.dir} — phase-planning`],
      upcoming: taskOutline,
    };
  }

  const curTask = curPhase.tasks[curPhase.tasks.length - 1];
  const tVerdict = verdict(curTask.taskMd, "Task review notes");
  const type = taskType(curTask.taskMd);

  const finish = (stage: Stage, task: string, nextAction: string, upcoming: string[]) => ({
    ...base,
    stage,
    phase: curPhase.dir,
    task,
    nextAction,
    completed: completedTasks,
    inProgress: [`${cur.dir}/${curPhase.dir}/${task} — ${stage}`],
    upcoming,
  });

  // ── current task not yet closed ──
  if (tVerdict === "REWORK") {
    return finish("rework", curTask.dir,
      "Task REWORK — address it in a build (or maintain) run", []);
  }
  if (tVerdict === "APPROVE WITH FIXES" && hasOpenFixList(curTask.taskMd)) {
    return finish("post-review-fixes", curTask.dir,
      "Work the task fix-list (bundled tidy pass), then re-review", []);
  }
  if (tVerdict === null) {
    // task open — sub-stage from artifacts
    if (type === "validator") {
      const done = countCheckboxes(section(curTask.taskMd, "Done when"));
      if (done.total > 0 && done.checked >= done.total) {
        return finish("task-review", curTask.dir,
          "Validator checklist green — awaiting task review", []);
      }
      return finish("validation", curTask.dir,
        "Drive the validator checklist green", []);
    }
    // tdd or unset
    if (curTask.scenariosMd === undefined) {
      const stage: Stage = type === "tdd" ? "scenarios-design" : "task-planning";
      const next =
        type === "tdd"
          ? "Design scenarios for the current task"
          : "Finish planning the current task";
      return finish(stage, curTask.dir, next, []);
    }
    const sc = countCheckboxes(curTask.scenariosMd);
    if (sc.total > 0 && sc.checked >= sc.total) {
      return finish("task-review", curTask.dir,
        "All scenarios green — awaiting task review", []);
    }
    return finish("tdd", curTask.dir,
      `Run the TDD loop (${sc.checked}/${sc.total} scenarios green)`, []);
  }

  // ── current task APPROVE'd → look up a level ──
  const builtTasks = curPhase.tasks.length;
  if (taskOutline.length > 0 && builtTasks < taskOutline.length) {
    const remaining = taskOutline.slice(builtTasks);
    return finish("task-planning", curTask.dir,
      `Plan the next task (${builtTasks}/${taskOutline.length} built)`, remaining);
  }

  // All outline tasks built and the last is APPROVE → phase-level.
  const pVerdict = verdict(curPhase.phaseMd, "Phase review notes");
  const remainingPhases = phaseOutline.slice(cur.phases.length);
  if (pVerdict === "REWORK") {
    return finish("rework", curTask.dir,
      "Phase REWORK — address it in a build (or maintain) run", []);
  }
  if (pVerdict === "APPROVE WITH FIXES" && hasOpenFixList(curPhase.phaseMd)) {
    return finish("post-review-fixes", curTask.dir,
      "Work the phase fix-list (bundled tidy pass), then re-review", []);
  }
  if (pVerdict === "APPROVE") {
    if (phaseOutline.length > 0 && cur.phases.length >= phaseOutline.length) {
      return {
        ...base,
        stage: "sprint-complete",
        phase: curPhase.dir,
        task: curTask.dir,
        nextAction: `Sprint complete — plan Sprint ${pad4(nextSprintNumber)} (see roadmap.md)`,
        completed: completedTasks,
        inProgress: [],
        upcoming: [],
      };
    }
    return {
      ...base,
      stage: "phase-review",
      phase: curPhase.dir,
      task: curTask.dir,
      nextAction:
        "Review the phase outcome (G3), then plan the next phase",
      completed: completedTasks,
      inProgress: [`${cur.dir}/${curPhase.dir} — phase-review (done)`],
      upcoming: remainingPhases,
    };
  }

  // Tasks all done but phase review not yet written.
  return finish("phase-review", curTask.dir,
    "All tasks closed — run/await the phase review", remainingPhases);
}

// ── STATUS.md rendering ──────────────────────────────────────────────────

const DEFAULT_NOTES = `## Notes

- (your space — preserved verbatim across regenerations)
`;

/** Pull the `## Notes` section (heading included) from an existing STATUS.md. */
function preservedNotes(existing: string | undefined): string {
  if (!existing) return DEFAULT_NOTES;
  const idx = existing.search(/^##\s+Notes\s*$/m);
  if (idx === -1) return DEFAULT_NOTES;
  return existing.slice(idx).replace(/\s*$/, "") + "\n";
}

function bullets(items: string[], empty: string): string {
  if (items.length === 0) return `- ${empty}`;
  return items.map((i) => `- ${i}`).join("\n");
}

export function renderStatus(input: ProjectInput, model: StatusModel): string {
  const notes = preservedNotes(input.existingStatusMd);
  return `# ${input.name} — Status

**Sprint**: ${model.sprint}
**Phase**: ${model.phase}
**Task**: ${model.task}
**Stage**: ${model.stage}
**Next action**: ${model.nextAction}
**Last updated**: ${input.today}

## Completed

${bullets(model.completed, "(nothing yet)")}

## In progress

${bullets(model.inProgress, "(nothing yet)")}

## Upcoming

${bullets(model.upcoming, "(nothing queued)")}

## Sprint status

${bullets(model.sprintStatus, "(no sprints yet)")}

${notes}`;
}

// ── sprint-counter reconciliation (sprints/README.md) ─────────────────────

export interface CounterResult {
  changed: boolean;
  content: string;
  from: string;
  to: string;
}

/**
 * Reconcile the `**Next**: \`NNNN\`` line in sprints/README.md to the derived
 * next-sprint number. Idempotent; leaves the file untouched if already correct.
 */
export function reconcileCounter(readme: string, nextSprintNumber: number): CounterResult {
  const to = pad4(nextSprintNumber);
  const re = /(\*\*Next\*\*:\s*`?)(\d{1,4})(`?)/;
  const m = readme.match(re);
  const from = m ? m[2] : "(none)";
  if (!m) return { changed: false, content: readme, from, to };
  if (pad4(parseInt(m[2], 10)) === to) {
    return { changed: false, content: readme, from: m[2], to };
  }
  const content = readme.replace(re, `$1${to}$3`);
  return { changed: true, content, from: m[2], to };
}
