#!/usr/bin/env bun
// Print the dir name for a new sprint or dash, stamped now (UTC).
//
//   bun ~/.claude/scripts/unit-id.ts <slug>
import { unitId } from "./lib/unit-id";

const USAGE = "usage: bun ~/.claude/scripts/unit-id.ts <slug>  (slug: lowercase letters, digits, single hyphens)";

const args = process.argv.slice(2);
if (args.length !== 1) {
  console.error(USAGE);
  process.exit(1);
}

try {
  console.log(unitId(new Date(), args[0]));
} catch (e) {
  console.error(`error: ${(e as Error).message}`);
  console.error(USAGE);
  process.exit(1);
}
