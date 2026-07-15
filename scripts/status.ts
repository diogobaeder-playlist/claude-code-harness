#!/usr/bin/env bun
// Regenerate ai-assistance/STATUS.md (and reconcile the sprint counter in
// sprints/README.md) deterministically from the sprints tree.
//
//   bun ~/.claude/scripts/status.ts [project-root]     (default: cwd)
//
// The Notes section of an existing STATUS.md is preserved verbatim; everything
// else is derived from disk. Directories that look like workflow dirs but
// don't match the naming convention are reported as warnings, never silently
// ignored.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import {
  deriveProject,
  reconcileCounter,
  renderStatus,
  type PhaseInput,
  type ProjectInput,
  type SprintInput,
  type TaskInput,
} from "./lib/status-core";

const root = resolve(process.argv[2] ?? process.cwd());
const aiDir = join(root, "ai-assistance");
const sprintsDir = join(aiDir, "sprints");

if (!existsSync(aiDir)) {
  console.error(`no ai-assistance/ under ${root} — nothing to sync`);
  process.exit(1);
}

const warnings: string[] = [];

const dirs = (path: string, pattern: RegExp): string[] => {
  if (!existsSync(path)) return [];
  const names: string[] = [];
  for (const e of readdirSync(path, { withFileTypes: true })) {
    let isDir = e.isDirectory();
    if (e.isSymbolicLink()) {
      try {
        isDir = statSync(join(path, e.name)).isDirectory();
      } catch {
        warnings.push(`skipped broken symlink: ${join(path, e.name)}`);
        continue;
      }
    }
    if (!isDir) continue;
    if (pattern.test(e.name)) {
      names.push(e.name);
    } else if (/^(task|phase|\d)/i.test(e.name)) {
      // Looks like a workflow dir but is mis-named — status would silently
      // misreport if we dropped it without a word.
      warnings.push(
        `ignored dir (name doesn't match ${pattern}): ${join(path, e.name)}`,
      );
    }
  }
  return names.sort();
};

const readIf = (path: string): string | undefined =>
  existsSync(path) ? readFileSync(path, "utf8") : undefined;

const sprints: SprintInput[] = dirs(sprintsDir, /^\d{4}-.+/).map((sprintDir) => {
  const sprintPath = join(sprintsDir, sprintDir);
  const phases: PhaseInput[] = dirs(sprintPath, /^phase-\d{2,}-.+/).map((phaseDir) => {
    const phasePath = join(sprintPath, phaseDir);
    const tasks: TaskInput[] = dirs(phasePath, /^task-\d{2,}-.+/).map((taskDir) => ({
      dir: taskDir,
      taskMd: readIf(join(phasePath, taskDir, "task.md")) ?? "",
      scenariosMd: readIf(join(phasePath, taskDir, "scenarios.md")),
    }));
    return { dir: phaseDir, phaseMd: readIf(join(phasePath, "phase.md")) ?? "", tasks };
  });
  return { dir: sprintDir, sprintMd: readIf(join(sprintPath, "sprint.md")) ?? "", phases };
});

const statusPath = join(aiDir, "STATUS.md");
const existingStatusMd = readIf(statusPath);
const projectName =
  existingStatusMd?.match(/^#\s+(.+?)\s+—\s+Status/m)?.[1] ?? basename(root);

// Local date (not UTC) — an evening run must not stamp tomorrow's date.
const now = new Date();
const today = [
  now.getFullYear(),
  String(now.getMonth() + 1).padStart(2, "0"),
  String(now.getDate()).padStart(2, "0"),
].join("-");

const input: ProjectInput = {
  name: projectName,
  sprints,
  existingStatusMd,
  today,
};

const model = deriveProject(input);
const rendered = renderStatus(input, model);
const statusChanged = rendered !== existingStatusMd;
if (statusChanged) writeFileSync(statusPath, rendered);

let counterReport = "unchanged";
const readmePath = join(sprintsDir, "README.md");
const readme = readIf(readmePath);
if (readme !== undefined && sprints.length > 0) {
  const counter = reconcileCounter(readme, model.nextSprintNumber);
  if (counter.changed) {
    writeFileSync(readmePath, counter.content);
    counterReport = `wrote ${counter.from} → ${counter.to}`;
  }
}

console.log(
  [
    `STATUS sync: ${projectName}`,
    `STATUS.md: ${statusChanged ? "wrote" : "unchanged — already accurate"}`,
    `Sprint counter: ${counterReport}`,
    `Stage: ${model.stage} | Sprint: ${model.sprint} | Phase: ${model.phase} | Task: ${model.task}`,
    `Next action: ${model.nextAction}`,
  ].join("\n"),
);
for (const w of warnings) console.error(`warning: ${w}`);
