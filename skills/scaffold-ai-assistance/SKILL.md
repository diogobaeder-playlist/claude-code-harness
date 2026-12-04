---
name: scaffold-ai-assistance
description: Bootstrap the canonical ai-assistance/ project-doc convention into a repository that does not have it yet, or upgrade an existing ai-assistance/ tree to the harness's current seed (new workflow templates, new directories such as dashes/), by running the scaffold script. Use this when the user asks to set up, seed, scaffold, or initialize the ai-assistance convention (the sprint to phase to task workflow tree), or to update, upgrade, refresh, or sync an existing project's ai-assistance/ to the current harness. Never hand-create or hand-copy the tree file by file.
allowed-tools: Bash
---

# Scaffold or upgrade the `ai-assistance/` convention

This skill seeds a repository with the canonical `ai-assistance/` documentation tree
(genericized, language-agnostic) so the planner/builder/reviewer agents can operate on
disk, or brings an existing tree up to the current seed. It is the **only** sanctioned way
to create or upgrade that tree — never hand-write or hand-copy the files.

## Pick the mode

1. **Pick the target directory.** Default to the current working directory (the project
   root). If the user named a different path, use that.
2. Run `ls <target-dir>/ai-assistance` (plain `ls ai-assistance` when the target is the cwd):
   - absent → **Scaffold**;
   - present → **Upgrade** — but only if the user asked to update/upgrade/refresh. If they
     asked to scaffold and it already exists, tell them so and offer the upgrade instead.

## Scaffold

1. Run the script with its home path so it works regardless of cwd:

   ```bash
   bun ~/.claude/scripts/scaffold-ai-assistance.ts <target-dir>
   ```

2. **Relay the script's printed "Next steps" verbatim**, emphasizing the first one: the
   developer must fill in `ai-assistance/project/standards/tooling.md` **first** — the
   workflow templates reference its quality-gate command.

## Upgrade

1. Preview first:

   ```bash
   bun ~/.claude/scripts/scaffold-ai-assistance.ts <target-dir> --upgrade --dry-run
   ```

   The script adds every seed file the project lacks, overwrites only the harness-owned
   files (`workflow/`, `sprints/README.md`, `dashes/README.md`), and removes a legacy
   `STATUS.md` (no longer generated); other project content (`project/`, unit dirs) is
   never overwritten. Relay the plan.
2. If the plan updates harness-owned files, warn that any project-specific customisation in
   them will be replaced, and get the user's go-ahead. Then apply:

   ```bash
   bun ~/.claude/scripts/scaffold-ai-assistance.ts <target-dir> --upgrade
   ```

3. Relay any STATUS.md *Notes* the script printed — the user relocates them by hand. Run
   `bun ~/.claude/scripts/status.ts <target-dir>` and relay its *Warnings*, then tell the
   user to review `git diff -- ai-assistance/` and commit. Relay the *Kept* list as files
   they may want to compare against the seed by hand.

## Errors

If the script exits with an error (missing target dir, missing seed, no `bun`), relay its
message and stop — do not create the target directory yourself and do not fall back to
copying templates by hand.

## Do not

- Do not create, copy, or edit the tree by hand — only the script scaffolds or upgrades it.
- Do not fill in the project docs yourself; that is the developer's job.
- Do not commit — the developer reviews the diff and commits.
