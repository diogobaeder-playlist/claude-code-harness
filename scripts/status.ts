#!/usr/bin/env bun
// Print the project's status (every open unit, or one unit's block) derived from the
// sprints and dashes trees. Writes nothing.
//
//   bun ~/.claude/scripts/status.ts [project-root] [--unit <ref>]     (default root: cwd)
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import {
  deriveProject,
  renderStatus,
  type DashInput,
  type PhaseInput,
  type ProjectInput,
  type SprintInput,
  type TaskInput,
} from "./lib/status-core";

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const args = process.argv.slice(2);
const unitFlag = args.indexOf("--unit");
const unitRef = unitFlag === -1 ? undefined : args[unitFlag + 1];
if (unitFlag !== -1 && (unitRef === undefined || unitRef.startsWith("--"))) {
  fail("usage: status.ts [project-root] [--unit <ref>]");
}
const positional = args.filter((_, i) => unitFlag === -1 || (i !== unitFlag && i !== unitFlag + 1));

const root = resolve(positional[0] ?? process.cwd());
const aiDir = join(root, "ai-assistance");
const sprintsDir = join(aiDir, "sprints");
const dashesDir = join(aiDir, "dashes");

if (!existsSync(aiDir)) fail(`no ai-assistance/ under ${root} — nothing to report`);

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

const tasksOf = (unitPath: string): TaskInput[] =>
  dirs(unitPath, /^task-\d{2,}-.+/).map((taskDir) => ({
    dir: taskDir,
    taskMd: readIf(join(unitPath, taskDir, "task.md")) ?? "",
    scenariosMd: readIf(join(unitPath, taskDir, "scenarios.md")),
  }));

const UNIT_DIR = /^(\d{4}|\d{12})-.+/;

const sprints: SprintInput[] = dirs(sprintsDir, UNIT_DIR).map((sprintDir) => {
  const sprintPath = join(sprintsDir, sprintDir);
  const phases: PhaseInput[] = dirs(sprintPath, /^phase-\d{2,}-.+/).map((phaseDir) => {
    const phasePath = join(sprintPath, phaseDir);
    return { dir: phaseDir, phaseMd: readIf(join(phasePath, "phase.md")) ?? "", tasks: tasksOf(phasePath) };
  });
  return { dir: sprintDir, sprintMd: readIf(join(sprintPath, "sprint.md")) ?? "", phases };
});

const dashes: DashInput[] = dirs(dashesDir, UNIT_DIR).map((dashDir) => {
  const dashPath = join(dashesDir, dashDir);
  return { dir: dashDir, dashMd: readIf(join(dashPath, "dash.md")) ?? "", tasks: tasksOf(dashPath) };
});

const input: ProjectInput = {
  name: basename(root),
  sprints,
  dashes,
  toolingMd: readIf(join(aiDir, "project", "standards", "tooling.md")),
  statusMdExists: existsSync(join(aiDir, "STATUS.md")),
};

for (const w of warnings) console.error(`warning: ${w}`);
try {
  process.stdout.write(renderStatus(input, deriveProject(input), unitRef));
} catch (e) {
  fail((e as Error).message);
}
