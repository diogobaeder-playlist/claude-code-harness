// Pure logic behind `status.ts` (no filesystem access): `status.ts` hands us the raw
// markdown of every sprint/phase/dash/task doc; we derive each unit's stage and render
// the report printed to stdout. Disk is the single source of truth.
//
// ─────────────────────────────────────────────────────────────────────────
// Stage derivation keys off STRUCTURAL signals — which dirs/files exist, which
// checkboxes are ticked, which review verdicts are present — never a
// hand-maintained status marker. Every sprint and dash is derived independently;
// per sprint (its newest phase/task):
//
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
//   phase verdict APPROVE, all outline phases done    → sprint-complete (closed)
//
// Dashes (ai-assistance/dashes/<id>-slug/) run the same task-level mapping with
// dash-planning / dash-review in place of the phase stages; dash verdict
// APPROVE → dash-complete (closed).
// ─────────────────────────────────────────────────────────────────────────

export type Stage =
  | "sprint-planning"
  | "phase-planning"
  | "dash-planning"
  | "dash-review"
  | "task-planning"
  | "scenarios-design"
  | "tdd"
  | "validation"
  | "task-review"
  | "post-review-fixes"
  | "rework"
  | "phase-review"
  | "sprint-complete"
  | "dash-complete";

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
  dir: string; // "NNNN-slug" (legacy) or "YYYYMMDDHHmm-slug"
  sprintMd: string;
  phases: PhaseInput[];
}
export interface DashInput {
  dir: string;
  dashMd: string;
  tasks: TaskInput[];
}
export interface ProjectInput {
  name: string;
  sprints: SprintInput[]; // sorted ascending by dir name
  dashes?: DashInput[]; // sorted ascending by dir name
  toolingMd?: string;
  statusMdExists?: boolean;
}

export type UnitKind = "sprint" | "dash";

export interface UnitStatus {
  ref: string; // "sprints/<dir>" | "dashes/<dir>"
  kind: UnitKind;
  dir: string;
  closed: boolean;
  owner?: string;
  roadmapEntry?: string;
  learningsRead: string[];
  stage: Stage;
  phase: string; // "—" when none
  task: string;
  nextAction: string;
  completed: string[];
  inProgress: string[];
  upcoming: string[];
}

export interface RoadmapClaim {
  entry: string;
  sprints: { ref: string; closed: boolean }[];
}

export interface StatusModel {
  units: UnitStatus[]; // ascending by dir name
  open: UnitStatus[];
  nextAction: string; // project-level, shown when nothing is open
  sprintStatus: string[];
  dashStatus: string[];
  roadmapClaims: RoadmapClaim[];
  unreadLearnings: string[];
  warnings: string[];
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

const isPlaceholder = (v: string): boolean =>
  v === "" || v === "—" || v === "-" || /^<.*>$/.test(v) || /^\[.*\]$/.test(v);

/** Value of a `**<Field>**: value` header line; undefined when absent or a placeholder. */
export function headerField(md: string, field: string): string | undefined {
  const escaped = field.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // `[ \t]*`, not `\s*`: an empty field must not swallow the next line.
  const m = md.match(new RegExp(`^\\*\\*${escaped}\\*\\*:[ \\t]*(.*)$`, "m"));
  const value = m?.[1].trim() ?? "";
  return isPlaceholder(value) ? undefined : value;
}

/** Canonical `sprints/<dir>` / `dashes/<dir>` form of a user- or doc-supplied unit ref. */
export function normalizeRef(raw: string): string {
  return raw
    .trim()
    .replace(/^\.\//, "")
    .replace(/^ai-assistance\//, "")
    .replace(/\/learnings\.md$/, "")
    .replace(/\/+$/, "");
}

function learningsRead(md: string): string[] {
  return (headerField(md, "Learnings read") ?? "")
    .split(",")
    .map(normalizeRef)
    .filter((r) => r !== "");
}

// ── the derivation ───────────────────────────────────────────────────────

const UNIT = {
  phase: {
    name: "phase",
    Name: "Phase",
    heading: "Phase review notes",
    build: "/build-phase",
    planning: "phase-planning",
    review: "phase-review",
    planned: "Review the phase plan and Behavior outline (G2), then run /build-phase",
  },
  dash: {
    name: "dash",
    Name: "Dash",
    heading: "Dash review notes",
    build: "/build-dash",
    planning: "dash-planning",
    review: "dash-review",
    planned: "Review the dash plan and Behavior outline, then run /build-dash",
  },
} as const;

interface Unit {
  kind: keyof typeof UNIT;
  label: string; // prefix for In-progress lines
  shortLabel: string; // prefix for Completed lines
  md: string;
  tasks: TaskInput[];
  upcomingAfterTasks: string[]; // shown while the unit review is pending
}

interface OpenUnit {
  closed: false;
  stage: Stage;
  task: string;
  nextAction: string;
  completed: string[];
  inProgress: string[];
  upcoming: string[];
}
interface ClosedUnit {
  closed: true;
  task: string;
  completed: string[];
}

/** Task- and unit-level derivation shared by phases and dashes. */
function deriveUnit(u: Unit): OpenUnit | ClosedUnit {
  const k = UNIT[u.kind];
  const taskOutline = parseOutline(u.md, "Task outline");
  const completed = u.tasks
    .filter((t) => verdict(t.taskMd, "Task review notes") === "APPROVE")
    .map((t) => `${u.shortLabel}/${t.dir} — ✅`);

  // Unit planned, no tasks yet → awaiting its gate review / build.
  if (u.tasks.length === 0) {
    return {
      closed: false,
      stage: k.planning,
      task: "—",
      nextAction: k.planned,
      completed: [],
      inProgress: [`${u.label} — ${k.planning}`],
      upcoming: taskOutline,
    };
  }

  const curTask = u.tasks[u.tasks.length - 1];
  const tVerdict = verdict(curTask.taskMd, "Task review notes");
  const type = taskType(curTask.taskMd);

  const open = (stage: Stage, nextAction: string, upcoming: string[] = []): OpenUnit => ({
    closed: false,
    stage,
    task: curTask.dir,
    nextAction,
    completed,
    inProgress: [`${u.label}/${curTask.dir} — ${stage}`],
    upcoming,
  });

  // ── current task not yet closed ──
  if (tVerdict === "REWORK") {
    return open("rework", `Task REWORK — developer decision; resume via ${k.build} or /maintain`);
  }
  if (tVerdict === "APPROVE WITH FIXES") {
    if (hasOpenFixList(curTask.taskMd)) {
      return open("post-review-fixes",
        `Work the task fix-list (bundled tidy pass via ${k.build} or /maintain), then re-review`);
    }
    // No open items, but the task is NOT closed — the mandatory re-review is
    // still pending (or, if the reviewer never wrote a fix-list, the
    // bookkeeping itself needs attention).
    return open("task-review",
      hasFixList(curTask.taskMd)
        ? "Task fix-list worked — awaiting the re-review verdict"
        : "APPROVE WITH FIXES recorded without a fix-list — re-review or fix the bookkeeping");
  }
  if (tVerdict === null) {
    // task open — sub-stage from artifacts
    if (type === "validator") {
      const done = doneWhenProgress(curTask.taskMd);
      if (done.total > 0 && done.checked >= done.total) {
        return open("task-review", "Validator checklist green — awaiting task review");
      }
      return open("validation", "Drive the validator checklist green");
    }
    // tdd or unset
    if (curTask.scenariosMd === undefined) {
      return type === "tdd"
        ? open("scenarios-design", "Design scenarios for the current task")
        : open("task-planning", "Finish planning the current task");
    }
    const sc = countCheckboxes(curTask.scenariosMd);
    if (sc.total > 0 && sc.checked >= sc.total) {
      return open("task-review", "All scenarios green — awaiting task review");
    }
    return open("tdd", `Run the TDD loop (${sc.checked}/${sc.total} scenarios green)`);
  }

  // ── current task APPROVE'd → look up a level ──
  const builtTasks = u.tasks.length;
  if (taskOutline.length > 0 && builtTasks < taskOutline.length) {
    return open("task-planning",
      `Plan the next task (${builtTasks}/${taskOutline.length} built)`,
      taskOutline.slice(builtTasks));
  }

  // All outline tasks built and the last is APPROVE → unit-level.
  const uVerdict = verdict(u.md, k.heading);
  if (uVerdict === "REWORK") {
    return open("rework", `${k.Name} REWORK — developer decision; resume via ${k.build} or /maintain`);
  }
  if (uVerdict === "APPROVE WITH FIXES") {
    if (hasOpenFixList(u.md)) {
      return open("post-review-fixes",
        `Work the ${k.name} fix-list (bundled tidy pass via ${k.build} or /maintain), then re-review`);
    }
    // No open items, but the unit is still open — re-review pending (or the
    // reviewer never wrote a fix-list and the bookkeeping needs attention).
    return open(k.review,
      hasFixList(u.md)
        ? `${k.Name} fix-list worked — awaiting the ${k.name} re-review verdict`
        : `${k.Name} APPROVE WITH FIXES recorded without a fix-list — re-review or fix the bookkeeping`,
      u.upcomingAfterTasks);
  }
  if (uVerdict === "APPROVE") return { closed: true, task: curTask.dir, completed };

  // Tasks all done but the unit review not yet written.
  return open(k.review, `All tasks closed — run/await the ${k.name} review`, u.upcomingAfterTasks);
}

type UnitState = Pick<
  UnitStatus,
  "closed" | "stage" | "phase" | "task" | "nextAction" | "completed" | "inProgress" | "upcoming"
>;

function sprintState(s: SprintInput): UnitState {
  const phaseOutline = parseOutline(s.sprintMd, "Phase outline");
  if (s.phases.length === 0) {
    return {
      closed: false,
      stage: "sprint-planning",
      phase: "—",
      task: "—",
      nextAction: "Review the sprint plan (G1), then run /plan-phase for the first phase",
      completed: [],
      inProgress: [`${s.dir} — sprint-planning`],
      upcoming: phaseOutline,
    };
  }

  const curPhase = s.phases[s.phases.length - 1];
  const remainingPhases = phaseOutline.slice(s.phases.length);
  const p = deriveUnit({
    kind: "phase",
    label: `${s.dir}/${curPhase.dir}`,
    shortLabel: curPhase.dir,
    md: curPhase.phaseMd,
    tasks: curPhase.tasks,
    upcomingAfterTasks: remainingPhases,
  });
  if (!p.closed) return { ...p, phase: curPhase.dir };

  const done = { phase: curPhase.dir, task: p.task, completed: p.completed };
  if (phaseOutline.length > 0 && s.phases.length >= phaseOutline.length) {
    return { ...done, closed: true, stage: "sprint-complete", nextAction: "Sprint complete",
      inProgress: [], upcoming: [] };
  }
  return { ...done, closed: false, stage: "phase-review",
    nextAction: "Review the phase outcome (G3), then run /plan-phase for the next phase",
    inProgress: [`${s.dir}/${curPhase.dir} — phase-review (done)`],
    upcoming: remainingPhases };
}

function dashState(d: DashInput): UnitState {
  const r = deriveUnit({
    kind: "dash",
    label: `dashes/${d.dir}`,
    shortLabel: `dashes/${d.dir}`,
    md: d.dashMd,
    tasks: d.tasks,
    upcomingAfterTasks: [],
  });
  if (!r.closed) return { ...r, phase: "—" };
  return { closed: true, stage: "dash-complete", phase: "—", task: r.task, nextAction: "Dash complete",
    completed: r.completed, inProgress: [], upcoming: [] };
}

function sprintUnit(s: SprintInput): UnitStatus {
  return {
    ref: `sprints/${s.dir}`,
    kind: "sprint",
    dir: s.dir,
    owner: headerField(s.sprintMd, "Owner"),
    roadmapEntry: headerField(s.sprintMd, "Roadmap entry"),
    learningsRead: learningsRead(s.sprintMd),
    ...sprintState(s),
  };
}

function dashUnit(d: DashInput): UnitStatus {
  return {
    ref: `dashes/${d.dir}`,
    kind: "dash",
    dir: d.dir,
    owner: headerField(d.dashMd, "Owner"),
    learningsRead: learningsRead(d.dashMd),
    ...dashState(d),
  };
}

function sprintStatusLine(s: SprintInput): string {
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
}

function dashStatusLine(d: DashInput): string {
  const outline = parseOutline(d.dashMd, "Task outline").length;
  const approved = verdict(d.dashMd, UNIT.dash.heading) === "APPROVE";
  const marker = approved ? "✅" : d.tasks.length > 0 ? "🔄" : "❌";
  return `${d.dir} — ${marker} (${d.tasks.length}/${outline || "?"} tasks planned${approved ? ", approved" : ""})`;
}

function roadmapClaims(units: UnitStatus[]): RoadmapClaim[] {
  const byEntry = new Map<string, RoadmapClaim>();
  for (const u of units) {
    if (u.roadmapEntry === undefined) continue;
    const key = u.roadmapEntry.toLowerCase();
    const claim = byEntry.get(key) ?? { entry: u.roadmapEntry, sprints: [] };
    claim.sprints.push({ ref: u.ref, closed: u.closed });
    byEntry.set(key, claim);
  }
  return [...byEntry.values()];
}

const LEGACY_DIR = /^(\d{4})-/;

/** Newest legacy dash number a sprint's `**Dash learnings read through**` covers. */
function legacyDashCutoff(sprints: SprintInput[]): number {
  const cutoffs = sprints
    .map((s) => headerField(s.sprintMd, "Dash learnings read through")?.match(/^(\d{4})\b/))
    .filter((m): m is RegExpMatchArray => m != null)
    .map((m) => parseInt(m[1], 10));
  return Math.max(0, ...cutoffs);
}

function unreadLearnings(sprints: SprintInput[], units: UnitStatus[]): string[] {
  const read = new Set(units.flatMap((u) => u.learningsRead));
  const legacySprints = units.filter((u) => u.kind === "sprint" && LEGACY_DIR.test(u.dir));
  const newestLegacySprint = legacySprints[legacySprints.length - 1]?.dir;
  const dashCutoff = legacyDashCutoff(sprints);
  const readByLegacyRule = (u: UnitStatus): boolean => {
    const legacy = u.dir.match(LEGACY_DIR);
    if (!legacy) return false;
    if (u.kind === "sprint") return u.dir !== newestLegacySprint;
    return parseInt(legacy[1], 10) <= dashCutoff;
  };
  return units
    .filter((u) => u.closed && !read.has(u.ref) && !readByLegacyRule(u))
    .map((u) => `ai-assistance/${u.ref}/learnings.md`);
}

const TOOLING_PLACEHOLDER =
  "fill in project/standards/tooling.md — the quality gate is still a placeholder";
const STALE_STATUS_MD =
  "STATUS.md is no longer generated — remove it (scaffold --upgrade does)";

export function toolingIsPlaceholder(toolingMd: string | undefined): boolean {
  const line = toolingMd?.match(/^.*\*\*Quality gate:\*\*.*$/m)?.[0];
  return line?.includes("`<command>`") ?? false;
}

function warnings(input: ProjectInput, claims: RoadmapClaim[]): string[] {
  const out = claims
    .filter((c) => c.sprints.length > 1)
    .map((c) => `roadmap entry "${c.entry}" is claimed by ${c.sprints.length} sprints: ` +
      c.sprints.map((s) => s.ref).join(", "));
  if (toolingIsPlaceholder(input.toolingMd)) out.push(TOOLING_PLACEHOLDER);
  if (input.statusMdExists) out.push(STALE_STATUS_MD);
  return out;
}

const byDir = (a: UnitStatus, b: UnitStatus): number => (a.dir < b.dir ? -1 : a.dir > b.dir ? 1 : 0);

export function deriveProject(input: ProjectInput): StatusModel {
  const dashes = input.dashes ?? [];
  const units = [...input.sprints.map(sprintUnit), ...dashes.map(dashUnit)].sort(byDir);
  const claims = roadmapClaims(units);
  return {
    units,
    open: units.filter((u) => !u.closed),
    nextAction: toolingIsPlaceholder(input.toolingMd)
      ? TOOLING_PLACEHOLDER
      : "Plan a sprint (/plan-sprint <roadmap entry>) or a dash (/plan-dash <goal>)",
    sprintStatus: input.sprints.map(sprintStatusLine),
    dashStatus: dashes.map(dashStatusLine),
    roadmapClaims: claims,
    unreadLearnings: unreadLearnings(input.sprints, units),
    warnings: warnings(input, claims),
  };
}

// ── unit lookup ──────────────────────────────────────────────────────────

/** Resolve `sprints/<dir>`, `dashes/<dir>`, `ai-assistance/<…>` or a bare dir; throws if unknown/ambiguous. */
export function resolveUnit(units: UnitStatus[], raw: string): UnitStatus {
  const ref = normalizeRef(raw);
  const exact = units.find((u) => u.ref === ref);
  if (exact) return exact;
  const matches = ref.includes("/") ? [] : units.filter((u) => u.dir === ref);
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) {
    throw new Error(`ambiguous unit "${raw}": ${matches.map((u) => u.ref).join(", ")}`);
  }
  throw new Error(`unknown unit "${raw}"`);
}

// ── rendering ────────────────────────────────────────────────────────────

function bullets(items: string[], empty: string): string {
  if (items.length === 0) return `- ${empty}`;
  return items.map((i) => `- ${i}`).join("\n");
}

function openUnitLine(u: UnitStatus): string {
  const position = [u.phase, u.task].filter((p) => p !== "—").join("/");
  return [
    u.ref,
    u.stage,
    ...(u.owner ? [`owner: ${u.owner}`] : []),
    ...(position ? [position] : []),
    `next: ${u.nextAction}`,
  ].join(" — ");
}

function renderUnit(u: UnitStatus): string {
  const fields = [
    `**Stage**: ${u.stage}`,
    ...(u.kind === "sprint" ? [`**Phase**: ${u.phase}`] : []),
    `**Task**: ${u.task}`,
    `**Owner**: ${u.owner ?? "—"}`,
    ...(u.kind === "sprint" ? [`**Roadmap entry**: ${u.roadmapEntry ?? "—"}`] : []),
    `**Next action**: ${u.nextAction}`,
  ];
  return [
    `## ${u.ref}`,
    fields.join("\n"),
    `### Completed\n\n${bullets(u.completed, "(nothing yet)")}`,
    `### In progress\n\n${bullets(u.inProgress, "(nothing yet)")}`,
    `### Upcoming\n\n${bullets(u.upcoming, "(nothing queued)")}`,
  ].join("\n\n");
}

function claimLine(c: RoadmapClaim): string {
  const refs = c.sprints.map((s) => `${s.ref} (${s.closed ? "complete" : "open"})`);
  return `${c.entry} — ${refs.join(", ")}`;
}

/** The whole report, or only `unitRef`'s block (throws if the ref is unknown/ambiguous). */
export function renderStatus(input: ProjectInput, model: StatusModel, unitRef?: string): string {
  if (unitRef !== undefined) return renderUnit(resolveUnit(model.units, unitRef)) + "\n";
  const openUnits = model.open.length
    ? bullets(model.open.map(openUnitLine), "")
    : `- (none) — next: ${model.nextAction}`;
  return [
    `# ${input.name} — Status`,
    `## Open units\n\n${openUnits}`,
    ...model.open.map(renderUnit),
    `## Sprint status\n\n${bullets(model.sprintStatus, "(no sprints yet)")}`,
    `## Dash status\n\n${bullets(model.dashStatus, "(no dashes yet)")}`,
    `## Roadmap claims\n\n${bullets(model.roadmapClaims.map(claimLine), "(none)")}`,
    `## Unread learnings\n\n${bullets(model.unreadLearnings, "(none)")}`,
    `## Warnings\n\n${bullets(model.warnings, "(none)")}`,
  ].join("\n\n") + "\n";
}
