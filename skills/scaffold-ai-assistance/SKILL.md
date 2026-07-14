---
name: scaffold-ai-assistance
description: Bootstrap the canonical ai-assistance/ project-doc convention into a repository that does not have it yet, by running the scaffold script. Use this when the user asks to set up, seed, scaffold, or initialize the ai-assistance convention (the sprint to phase to task workflow tree) in a project where `ls ai-assistance` shows it is absent. Do NOT use it when an ai-assistance/ directory already exists, and never hand-create the tree file by file.
---

# Scaffold the `ai-assistance/` convention

This skill seeds a repository with the canonical `ai-assistance/` documentation tree
(genericized, language-agnostic) so the planner/builder/reviewer agents can operate on
disk. It is the **only** sanctioned way to create that tree — never hand-write the files.

## When to use

The user wants the `ai-assistance/` convention set up in a project that does not have it.
Confirm absence first.

## Steps

1. **Confirm the tree is absent.** Run `ls ai-assistance` in the target project. If it
   already exists, **stop** — do not run the script (it refuses to overwrite anyway) and
   tell the user the convention is already present.
2. **Pick the target directory.** Default to the current working directory (the project
   root). If the user named a different path, use that.
3. **Run the scaffold script** with its home path so it works regardless of cwd:

   ```bash
   bun ~/.claude/scripts/scaffold-ai-assistance.ts <target-dir>
   ```

   The script copies the seed into `<target-dir>/ai-assistance/` and refuses to clobber an
   existing tree.
4. **Relay the next steps** the script prints, and make the first one explicit: the
   developer must fill in `ai-assistance/project/standards/tooling.md` **first** (the
   workflow templates reference its quality-gate command), then `project/purpose.md`,
   `architecture.md`, `roadmap.md`, and `standards/{coding,testing}.md`, and replace the
   `[Project]` placeholders in `STATUS.md` and the `project/*.md` files.

## Do not

- Do not run this when `ai-assistance/` already exists.
- Do not create or edit the tree by hand — only the script scaffolds it.
- Do not fill in the project docs yourself; that is the developer's job. Your job ends at
  scaffolding plus relaying the next steps.
