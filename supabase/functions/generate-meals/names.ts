// Small text helpers for comparing ingredient names.

/**
 * Lower case, punctuation to spaces, single spaces.
 * 'Greek Yoghurt, plain' -> 'greek yoghurt plain'
 */
export function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // drop accents: 'jalapeño' -> 'jalapeno'
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Rough singular form of one word: 'eggs' -> 'egg', 'berries' -> 'berry'. */
function singular(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 4 && /(ches|shes|sses|xes|oes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

/** The words of a name, normalised and singular. */
export function nameWords(name: string): string[] {
  return normaliseName(name).split(" ").filter((w) => w.length > 0).map(singular);
}

/**
 * True when every word of `term` appears in `name` (in any order).
 * containsTerm('Eggs, chicken, whole, raw', 'egg') -> true
 * containsTerm('eggplant', 'egg') -> false (whole words only)
 */
export function containsTerm(name: string, term: string): boolean {
  const words = new Set(nameWords(name));
  const termWords = nameWords(term);
  return termWords.length > 0 && termWords.every((w) => words.has(w));
}

/**
 * True when the words of `phrase` appear in `text` next to each other, in order.
 * containsPhrase('Oats with milk', 'oat milk') -> false
 * containsPhrase('Tinned tomato soup', 'tinned tomatoes') -> true
 */
export function containsPhrase(text: string, phrase: string): boolean {
  const words = nameWords(phrase);
  return words.length > 0 && ` ${nameWords(text).join(" ")} `.includes(` ${words.join(" ")} `);
}
