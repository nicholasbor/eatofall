// Sends every file in supabase/seed/packaged_products to the database, one
// after another, with the Supabase CLI (they are too big to paste).
//
// Usage (from this folder): npx supabase@3 login   (once, opens the browser)
//                           npm run load
// Safe to run again: products already there are updated.

import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT = 'ymlzgxjfiehgpqotjloh';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const folder = 'supabase/seed/packaged_products';
const files = readdirSync(resolve(root, folder)).filter((f) => /^part_\d+\.sql$/.test(f)).sort();

for (const [i, file] of files.entries()) {
  console.log(`Loading ${file} (${i + 1} of ${files.length})`);
  const command = `npx --yes supabase@3 db query --yes --remote=${PROJECT} --file ${folder}/${file}`;
  // shell: true because npx is a .cmd file on Windows
  const { status } = spawnSync(command, { cwd: root, stdio: ['inherit', 'ignore', 'inherit'], shell: true });
  if (status !== 0) {
    console.error(`${file} failed. Fix the problem above and run this again: it is safe to repeat.`);
    process.exit(1);
  }
}
console.log('All packaged products are loaded.');
