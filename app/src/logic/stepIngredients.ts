// Finds which ingredients a cooking step talks about, so the step can show
// their amounts. The steps themselves never contain amounts.

import type { Recipe } from '../api';

type Ingredient = Recipe['ingredients'][number];

export interface StepIngredient {
  ingredient: Ingredient;
  /** Other steps name it too, so its amount may not all go in now. */
  inOtherSteps: boolean;
}

/** Words that name a cut or part. People drop them: "chicken breast" becomes "the chicken". */
const CUTS = 'breast thigh fillet mince steak loin tenderloin drumstick leg wing chop rump shoulder cutlet'.split(' ');
const PLANT_PARTS = 'leaf floret clove stalk spear kernel stick juice zest'.split(' ');
const PARTS = new Set([...CUTS, ...PLANT_PARTS]);
/** Too vague to mean one ingredient: "stir the sauce" isn't about the soy sauce. */
const VAGUE = new Set([...PLANT_PARTS, 'sauce', 'water', 'mix', 'mixture', 'powder', 'seasoning']);
/** "Butter" on its own never means one of these. */
const NUT_BUTTER = /^(peanut|almond|cashew|hazelnut|nut|seed|tahini)$/;

/** 'Greek yogurt (Testbrand)' → ['greek', 'yoghurt']: lower case, one form for plurals. */
function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '') // accents: 'jalapeño' → 'jalapeno'
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map(singular);
}

function singular(word: string): string {
  if (word === 'yogurt' || word === 'yogurts' || word === 'yoghurts') return 'yoghurt';
  if (word === 'leaves') return 'leaf';
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && /(ches|shes|sses|xes|oes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

/** The ingredient's everyday name, without a brand in brackets or details after a comma. */
const nameWords = (ingredient: Ingredient) => wordsOf(ingredient.name.replace(/\(.*?\)/g, ' ').split(',')[0]);

/**
 * The ways a step may name an ingredient, longest first:
 * 'skinless chicken breast' → 'skinless chicken breast', 'chicken breast', 'breast', 'chicken'.
 */
function phrasesFor(name: string[]): string[][] {
  const phrases = name.map((_, i) => name.slice(i));
  // Without the cut: 'chicken breast fillet' → 'chicken'
  let end = name.length;
  while (end > 1 && PARTS.has(name[end - 1])) end--;
  if (end < name.length) phrases.push(...name.slice(0, end).map((_, i) => name.slice(i, end)));
  return phrases.filter(
    (phrase) =>
      phrase.length === name.length ||
      !(VAGUE.has(phrase[0]) && phrase.length === 1) &&
      !(phrase[0] === 'butter' && phrase.length === 1 && name.some((word) => NUT_BUTTER.test(word))),
  );
}

/** Every ingredient the step names. */
function namedIn(step: string, ingredients: Ingredient[]): Set<Ingredient> {
  const words: (string | null)[] = wordsOf(step);
  const found = new Set<Ingredient>();
  const names = ingredients.map((ingredient) => ({ ingredient, name: nameWords(ingredient) }));
  const longest = Math.max(0, ...names.map(({ name }) => name.length));

  // Longest phrases first. Each match uses up its words, so "peanut butter"
  // isn't also a match for butter.
  for (let length = longest; length > 0; length--) {
    const candidates = names.flatMap(({ ingredient, name }) =>
      phrasesFor(name)
        .filter((phrase) => phrase.length === length)
        .map((phrase) => ({ ingredient, phrase: phrase.join(' '), whole: phrase.length === name.length })),
    );
    for (let at = 0; at + length <= words.length; at++) {
      const here = words.slice(at, at + length);
      if (here.includes(null)) continue;
      const matches = candidates.filter(({ phrase }) => phrase === here.join(' '));
      if (matches.length === 0) continue;
      // "Onion" means the onion, not the spring onion, when the recipe has both
      const whole = matches.filter((match) => match.whole);
      for (const match of whole.length > 0 ? whole : matches) found.add(match.ingredient);
      words.fill(null, at, at + length);
    }
  }
  return found;
}

/** For each step, its ingredients in the recipe's order. */
export function ingredientsByStep(recipe: Pick<Recipe, 'steps' | 'ingredients'>): StepIngredient[][] {
  const named = recipe.steps.map((step) => namedIn(step, recipe.ingredients));
  return named.map((here) =>
    recipe.ingredients
      .filter((ingredient) => here.has(ingredient))
      .map((ingredient) => ({ ingredient, inOtherSteps: named.filter((s) => s.has(ingredient)).length > 1 })),
  );
}
