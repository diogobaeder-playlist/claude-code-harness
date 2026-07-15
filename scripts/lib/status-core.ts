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
// checkboxes are ticked, which review verdicts are present — never any
// hand-maintained status marker, because structure can't drift.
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
//     (the task-review bookkeeping line is excluded from that count — it is
//      only ticked after the verdict exists, so counting it would make
//      task-review unreachable)
//   task verdict REWORK                               → rework
//   task verdict APPROVE WITH FIXES (open fix-list)   → post-review-fixes
//   task verdict APPROVE WITH FIXES (fix-list closed) → task-review (awaiting re-review)
//   task verdict APPROVE, more outline tasks remain   → task-planning (next task)
//   all tasks done, no phase verdict                  → phase-review
//   phase verdict REWORK                              → rework
//   phase verdict APPROVE WITH FIXES (open fix-list)  → post-review-fixes
//   phase verdict APPROVE WITH FIXES (fix-list closed) → phase-review (awaiting re-review)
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

export type Verdict = "APPROVE" | "APPROVE WITH FIXES" | "REWORK" | null;

/**
 * Find the *effective* review verdict at/after a named heading. Scans from the
 * heading to end-of-file (not just the bounded section) and returns the LAST
 * verdict in document order — so a re-review verdict appended after a tidy pass
 * wins over the original. Only lines that carry a verdict *as a verdict* count:
 * a standalone token line (the reviewers' output format) or an explicit
 * `Verdict: <token>` line. A verdict word appearing inside prose or a fix-list
 * item ("REWORK the naming of …") never flips the result. Returns null if no
 * verdict is present (e.g. a blank template section).
 */
export function verdict(md: string, heading: string): Verdict {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const start = md.search(new RegExp(`^##\\s+${escaped}\\s*$`, "mi"));
  if (start === -1) return null;
  // Order in the alternation matters: the multi-word verdict must precede the
  // bare word so "APPROVE WITH FIXES" is never classified as "APPROVE".
  const TOKEN = /(APPROVE WITH FIXES|REWORK|APPROVE)/;
  let last: Verdict = null;
  for (const raw of md.slice(start).split("\n")) {
    // Strip markdown decoration (`**APPROVE**`, `<APPROVE>`) and trailing
    // punctuation ("APPROVE.") before judging.
    const bare = raw.replace(/[*_<>`]/g, "").trim().replace(/[.!,;:]+$/, "");
    // A template placeholder lists every option ("Verdict: APPROVE / APPROVE
    // WITH FIXES / REWORK") — more than one distinct token means no verdict.
    const tokens = bare.match(/APPROVE WITH FIXES|REWORK|APPROVE/g) ?? [];
    if (tokens.length !== 1) continue;
    const standalone = /^(APPROVE WITH FIXES|REWORK|APPROVE)$/.test(bare);
    const labelled = /^#{0,6}\s*Verdict\b/i.test(bare);
    if (!standalone && !labelled) continue;
    last = tokens[0] as Verdict;
  }
  return last;
}

/** True when the document contains any `## Fix-list …` heading at all. */
export function hasFixList(md: string): boolean {
  return md.split("\n").some((l) => /^##\s+fix-list/i.test(l.trim()));
}

/** True when any `## Fix-list …` section has ≥1 unchecked item. */
export function hasOpenFixList(md: string): boolean {
  let inFixList = false;
  for (const raw of md.split("\n")) {
    const line = raw.trim();
    if (/^##\s+fix-list/i.test(line)) {
      inFixList = true;
      continue;
    }
    if (/^##\s/.test(line)) {
      inFixList = false;
      continue;
    }
    if (inFixList && /^[-*]\s*\[ \]/.test(line)) return true;
  }
  return false;
}

/** Count `- [ ]` / `- [x]` checkboxes within a slice of markdown. */
export function countCheckboxes(md: string): { total: number; checked: number } {
  const boxes = md.match(/^\s*[-*]\s*\[[ xX]\]/gm) ?? [];
  const checked = boxes.filter((b) => /\[[xX]\]/.test(b)).length;
  return { total: boxes.length, checked };
}

/**
 * "Done when" progress for stage derivation. Bookkeeping lines that are only
 * ticked AFTER the review verdict exists (the "Task review completed" line)
 * are excluded — otherwise a validator task whose checklist is green but whose
 * review is pending could never derive the task-review stage.
 */
export function doneWhenProgress(md: string): { total: number; checked: number } {
  const body = section(md, "Done when")
    .split("\n")
    .filter((l) => !/task review completed/i.test(l))
    .join("\n");
  return countCheckboxes(body);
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
      nextAction: "Plan Sprint 0001 with /plan-sprint (see project/roadmap.md)",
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
      nextAction: "Review the sprint plan (G1), then run /plan-phase for the first phase",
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
        "Review the phase plan and Behavior outline (G2), then run /build-phase",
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
      "Task REWORK — developer decision; resume via /build-phase or /maintain", []);
  }
  if (tVerdict === "APPROVE WITH FIXES") {
    if (hasOpenFixList(curTask.taskMd)) {
      return finish("post-review-fixes", curTask.dir,
        "Work the task fix-list (bundled tidy pass via /build-phase or /maintain), then re-review", []);
    }
    // No open items, but the task is NOT closed — the mandatory re-review is
    // still pending (or, if the reviewer never wrote a fix-list, the
    // bookkeeping itself needs attention).
    return finish("task-review", curTask.dir,
      hasFixList(curTask.taskMd)
        ? "Task fix-list worked — awaiting the re-review verdict"
        : "APPROVE WITH FIXES recorded without a fix-list — re-review or fix the bookkeeping", []);
  }
  if (tVerdict === null) {
    // task open — sub-stage from artifacts
    if (type === "validator") {
      const done = doneWhenProgress(curTask.taskMd);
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
      "Phase REWORK — developer decision; resume via /build-phase or /maintain", []);
  }
  if (pVerdict === "APPROVE WITH FIXES") {
    if (hasOpenFixList(curPhase.phaseMd)) {
      return finish("post-review-fixes", curTask.dir,
        "Work the phase fix-list (bundled tidy pass via /build-phase or /maintain), then re-review", []);
    }
    // No open items, but the phase is still open — re-review pending (or the
    // reviewer never wrote a fix-list and the bookkeeping needs attention).
    return finish("phase-review", curTask.dir,
      hasFixList(curPhase.phaseMd)
        ? "Phase fix-list worked — awaiting the phase re-review verdict"
        : "Phase APPROVE WITH FIXES recorded without a fix-list — re-review or fix the bookkeeping", remainingPhases);
  }
  if (pVerdict === "APPROVE") {
    if (phaseOutline.length > 0 && cur.phases.length >= phaseOutline.length) {
      return {
        ...base,
        stage: "sprint-complete",
        phase: curPhase.dir,
        task: curTask.dir,
        nextAction: `Sprint complete — plan Sprint ${pad4(nextSprintNumber)} with /plan-sprint (see roadmap.md)`,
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
        "Review the phase outcome (G3), then run /plan-phase for the next phase",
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
 * next-sprint number. Idempotent, and MONOTONIC: the recorded counter is a
 * floor (its documented job is keeping numbers stable even when sprint dirs
 * are removed), so reconciliation only ever raises it — a recorded value
 * higher than the disk-derived one is left alone.
 */
export function reconcileCounter(readme: string, nextSprintNumber: number): CounterResult {
  const to = pad4(nextSprintNumber);
  const re = /(\*\*Next\*\*:\s*`?)(\d{1,4})(`?)/;
  const m = readme.match(re);
  const from = m ? m[2] : "(none)";
  if (!m) return { changed: false, content: readme, from, to };
  if (parseInt(m[2], 10) >= nextSprintNumber) {
    return { changed: false, content: readme, from: m[2], to };
  }
  const content = readme.replace(re, `$1${to}$3`);
  return { changed: true, content, from: m[2], to };
}
