// Pure classification behind `scaffold-ai-assistance.ts --upgrade`: decides, per
// seed file, what an upgrade does to an existing project's ai-assistance/ tree.

export type Action = "add" | "update" | "same" | "keep";

/** Seed paths the harness owns outright; anything else is project content once it exists. */
const HARNESS_OWNED = /^workflow\//;

/**
 * `rel` is the seed-relative path with `/` separators; `target` is the project's
 * copy, or undefined when the project lacks the file.
 */
export function classify(rel: string, seed: string, target: string | undefined): Action {
  if (target === undefined) return "add";
  if (target === seed) return "same";
  return HARNESS_OWNED.test(rel) ? "update" : "keep";
}
