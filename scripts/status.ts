#!/usr/bin/env bun
// Regenerate ai-assistance/STATUS.md (and reconcile the sprint counter in
// sprints/README.md) deterministically from the sprints tree.
//
//   bun status.ts [project-root]     (default: cwd)
//
// The Notes section of an existing STATUS.md is preserved verbatim; everything
// else is derived from disk.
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

const dirs = (path: string, pattern: RegExp): string[] =>
  existsSync(path)
    ? readdirSync(path)
        .filter((d) => pattern.test(d) && statSync(join(path, d)).isDirectory())
        .sort()
    : [];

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

const input: ProjectInput = {
  name: projectName,
  sprints,
  existingStatusMd,
  today: new Date().toISOString().slice(0, 10),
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
