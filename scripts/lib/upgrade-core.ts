// Pure classification behind `scaffold-ai-assistance.ts --upgrade`: decides, per
// seed file, what an upgrade does to an existing project's ai-assistance/ tree.

export type Action = "add" | "update" | "same" | "keep";

/** Seed paths the harness owns outright; anything else is project content once it exists. */
const HARNESS_OWNED = /^(workflow\/|sprints\/README\.md$|dashes\/README\.md$)/;

/**
 * `rel` is the seed-relative path with `/` separators; `target` is the project's
 * copy, or undefined when the project lacks the file.
 */
export function classify(rel: string, seed: string, target: string | undefined): Action {
  if (target === undefined) return "add";
  if (target === seed) return "same";
  return HARNESS_OWNED.test(rel) ? "update" : "keep";
}

/** Body of a legacy STATUS.md's `## Notes` section, trimmed; null when absent or empty. */
export function statusNotes(md: string): string | null {
  const lines = md.split(/\r?\n/);
  const start = lines.findIndex((l) => /^##\s+Notes\s*$/.test(l));
  if (start === -1) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^#{1,2}\s/.test(l));
  const body = (end === -1 ? rest : rest.slice(0, end)).join("\n").trim();
  return body || null;
}
