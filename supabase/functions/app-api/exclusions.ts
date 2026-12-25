// Does a food the user wants left out match anything? A typo ("mushrom")
// would match nothing and quietly leave nothing out.

import { containsTerm, nameWords } from "../_shared/names.ts";

export interface ExclusionCheck {
  /** False when no food has this name, so nothing would be left out. */
  matches: boolean;
  /** Close spellings, best first. Empty when it matches, or nothing is close. */
  suggestions: string[];
}

interface FoundFood {
  name: string;
  food_name: string;
}

/** How many letters to add, drop or swap to turn one word into the other (Levenshtein distance). */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const change = row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
      next.push(Math.min(change, row[j] + 1, next[j - 1] + 1));
    }
    row = next;
  }
  return row[b.length];
}

/** `found` is what the food search returned for `typed`. */
export function checkExclusion(typed: string, found: FoundFood[]): ExclusionCheck {
  // The same test generate-meals uses to leave a food out (pantry.ts)
  if (found.some((f) => containsTerm(f.name, typed) || containsTerm(f.food_name, typed))) {
    return { matches: true, suggestions: [] };
  }
  const wanted = nameWords(typed);
  // Every run of the same number of words in a name: "coconut" and "milk", or "dragon fruit"
  const candidates = found.flatMap((f) =>
    [f.name, f.food_name].flatMap((n) => {
      const words = nameWords(n);
      return words.map((_, i) => words.slice(i, i + wanted.length)).filter((w) => w.length === wanted.length);
    })
  ).map((w) => w.join(" "));
  const target = wanted.join(" ");
  const closeEnough = Math.max(1, Math.floor(target.length / 3));
  const suggestions = [...new Set(candidates)]
    .map((word) => ({ word, far: distance(word, target) }))
    .filter((c) => c.far <= closeEnough)
    .sort((a, b) => a.far - b.far)
    .slice(0, 3)
    .map((c) => c.word);
  return { matches: false, suggestions };
}
