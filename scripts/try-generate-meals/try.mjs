// Calls the deployed generate-meals Edge Function as a real signed-in user,
// without opening the app. Handy for checking a new version of the function.
//
//   node scripts/try-generate-meals/try.mjs
//
// It reads the Supabase URL and publishable key from app/.env.example, asks for
// an email and password, signs in, then plans today's meals from the profile,
// preferences and pantry that user has saved in the app, and prints the answer.
// The plan is saved, so it also shows on the app's Today screen.
// Works the same on Mac and Windows. Needs Node 18 or later (for fetch).

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..");

// --- Settings from app/.env.example ---------------------------------------
const env = Object.fromEntries(
  readFileSync(join(repo, "app", ".env.example"), "utf8")
    .split(/\r?\n/)
    .filter((line) => /^\s*[A-Z_]+\s*=/.test(line))
    .map((line) => {
      const i = line.indexOf("=");
      return [line.slice(0, i).trim(), line.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
    }),
);
const url = env.EXPO_PUBLIC_SUPABASE_URL;
const key = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error("Couldn't find the Supabase URL and key in app/.env.example");

// Today on this computer's calendar, as YYYY-MM-DD (Swedish dates are written that way)
const plan_date = new Date().toLocaleDateString("sv-SE");

// --- Sign in ----------------------------------------------------------------
const rl = createInterface({ input: process.stdin });
const lines = rl[Symbol.asyncIterator]();
const ask = async (prompt) => {
  process.stdout.write(prompt);
  return ((await lines.next()).value ?? "").trim();
};
const email = await ask("Email: ");
const password = await ask("Password (shown as you type): ");
rl.close();

const auth = await fetch(`${url}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: { apikey: key, "Content-Type": "application/json" },
  body: JSON.stringify({ email, password }),
});
const session = await auth.json();
if (!auth.ok) {
  console.error("Sign-in failed:", session.msg ?? session.error_description ?? session);
  process.exit(1);
}

// --- Call the function ------------------------------------------------------
console.log(`Planning meals for ${plan_date} (this takes 10-40 seconds)...`);
const started = Date.now();
const res = await fetch(`${url}/functions/v1/generate-meals`, {
  method: "POST",
  headers: {
    apikey: key,
    Authorization: `Bearer ${session.access_token}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ plan_date }),
});
const text = await res.text();
console.log(`HTTP ${res.status} after ${((Date.now() - started) / 1000).toFixed(1)} s`);

let result;
try {
  result = JSON.parse(text);
} catch {
  console.log(text);
  process.exit(1);
}

if (!res.ok || !result.meals) {
  console.log(JSON.stringify(result, null, 2));
  process.exit(1);
}

// --- Print it nicely ----------------------------------------------------------
const pct = (x) => `${x > 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;
for (const m of result.meals) {
  const n = m.nutrition;
  const slot = m.slot === "snack" ? `snack ${m.position}` : m.slot;
  console.log(`\n${slot.toUpperCase()}: ${m.name} (${m.cuisine ?? "no cuisine"}, ${m.prep_minutes} min)`);
  console.log(`  ${n.kcal} kcal | P ${n.protein_g} g | F ${n.fat_g} g | C ${n.carbs_g} g per serving`);
  for (const i of m.ingredients) console.log(`  - ${i.grams} g ${i.name}  [${i.food_name}]`);
  m.steps.forEach((s, idx) => console.log(`  ${idx + 1}. ${s}`));
}
const t = result.totals;
const d = result.deviation;
console.log(`\nDAY: ${t.kcal} kcal (${pct(d.kcal)}) | P ${t.protein_g} g (${pct(d.protein_g)}) | F ${t.fat_g} g (${pct(d.fat_g)}) | C ${t.carbs_g} g (${pct(d.carbs_g)})`);
for (const f of result.flags) console.log(`Left out: ${f.name} (${f.detail})`);
console.log(`\nSaved as plan ${result.plan_id}; ${result.ai_calls} AI call(s).`);
