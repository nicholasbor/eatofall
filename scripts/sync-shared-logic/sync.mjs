// Copies the calorie calculator from the app to the Edge Functions, so both
// run exactly the same safety checks. Run it after changing any file below:
//
//   node scripts/sync-shared-logic/sync.mjs
//
// A copy (rather than importing across folders) keeps the Edge Functions
// self-contained when they are deployed. app/src/logic/profile.test.ts fails
// if the copies ever differ.

import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const from = join(repo, "app", "src", "logic");
const to = join(repo, "supabase", "functions", "_shared", "logic");

mkdirSync(to, { recursive: true });
for (const file of ["energy.ts", "macros.ts", "profile.ts", "target.ts", "units.ts"]) {
  copyFileSync(join(from, file), join(to, file));
  console.log(`copied ${file}`);
}
