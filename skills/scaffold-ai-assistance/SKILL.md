---
name: scaffold-ai-assistance
description: Bootstrap the canonical ai-assistance/ project-doc convention into a repository that does not have it yet, by running the scaffold script. Use this when the user asks to set up, seed, scaffold, or initialize the ai-assistance convention (the sprint to phase to task workflow tree) in a project where `ls ai-assistance` shows it is absent. Do NOT use it when an ai-assistance/ directory already exists, and never hand-create the tree file by file.
allowed-tools: Bash
---

# Scaffold the `ai-assistance/` convention

This skill seeds a repository with the canonical `ai-assistance/` documentation tree
(genericized, language-agnostic) so the planner/builder/reviewer agents can operate on
disk. It is the **only** sanctioned way to create that tree — never hand-write the files.

## When to use

The user wants the `ai-assistance/` convention set up in a project that does not have it.
Confirm absence first — in the right directory.

## Steps

1. **Pick the target directory.** Default to the current working directory (the project
   root). If the user named a different path, use that.
2. **Confirm the tree is absent in the target.** Run `ls <target-dir>/ai-assistance`
   (plain `ls ai-assistance` when the target is the cwd). If the directory already
   exists, **stop** — do not run the script (it refuses to overwrite anyway). Tell the
   user it already exists; if it is empty or partial, they can remove it and re-run.
3. **Run the scaffold script** with its home path so it works regardless of cwd:

   ```bash
   bun ~/.claude/scripts/scaffold-ai-assistance.ts <target-dir>
   ```

   The script copies the seed into `<target-dir>/ai-assistance/` and refuses to clobber an
   existing tree. **If it exits with an error** (missing target dir, missing seed, no
   `bun`), relay its message to the user and stop — do not create the target directory
   yourself and do not fall back to copying templates by hand.
4. **Relay the script's printed "Next steps" verbatim**, emphasizing the first one: the
   developer must fill in `ai-assistance/project/standards/tooling.md` **first** — the
   workflow templates reference its quality-gate command.

## Do not

- Do not run this when `ai-assistance/` already exists.
- Do not create or edit the tree by hand — only the script scaffolds it.
- Do not fill in the project docs yourself; that is the developer's job. Your job ends at
  scaffolding plus relaying the next steps.
