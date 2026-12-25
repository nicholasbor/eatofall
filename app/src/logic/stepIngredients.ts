// Finds which ingredients a cooking step talks about, so the step can show
// their amounts. The steps themselves never contain amounts.

import type { Recipe } from '../api';

type Ingredient = Recipe['ingredients'][number];

export interface StepIngredient {
  ingredient: Ingredient;
  /** Another step names it, or this one says "half", so the amount may not all go in now. */
  inTotal: boolean;
}

const list = (words: string) => new Set(words.split(' '));

/** Words at the end of a name that people drop: "chicken breast" becomes "the chicken". */
const PARTS = list(
  'breast thigh fillet mince steak loin tenderloin drumstick leg wing chop rump shoulder cutlet belly chuck scotch ' +
    'strip stir fry rasher slice piece leaf floret clove stalk spear kernel stick juice zest',
);
/** Dropped too, unless what is left is a different food: "hoisin sauce" is "the hoisin", "tomato sauce" isn't "the tomato". */
const FORMS = list('cheese bread extract powder protein sauce');
const OWN_FOOD = list(
  'tomato garlic onion chilli fish oyster cream goat curry baking egg milk coconut mustard ginger apple cranberry pasta rice corn pea soy mint',
);
/** Too vague to mean one ingredient on their own: "stir the sauce" isn't about the soy sauce. */
const VAGUE = list(
  'leaf floret clove stalk spear kernel stick juice zest strip slice piece fry extract protein powder sauce water mix mixture seasoning',
);
/** Also things you do. "Brown the mince" is about the mince; "mince the garlic" isn't. */
const VERBS = list('mince chop fillet wrap roll butter');
const BEFORE_A_FOOD = list('the your all both each remaining reserved cooked browned raw of with');
/** After a food, these make it a different one: "chicken stock" isn't the chicken. */
const MAKES_ANOTHER_FOOD = list('stock broth paste puree sauce powder vinegar oil milk');
/** "Red pepper" is a vegetable, not the black pepper. */
const PEPPER_COLOURS = list('red green yellow bell cayenne');
/** "Butter" on its own never means one of these. */
const NUT_BUTTER = list('peanut almond cashew hazelnut nut seed');
/** Stands in for punctuation, so a name is never matched across a comma. */
const BREAK = '|';

/** 'Greek yogurt (Testbrand)' → ['greek', 'yoghurt']: lower case, one form for plurals. */
function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '') // accents: 'jalapeño' → 'jalapeno'
    .replace(/[.,;:!?()]/g, ` ${BREAK} `)
    .replace(/[^a-z0-9|]+/g, ' ')
    .trim()
    .split(' ')
    .map(singular);
}

function singular(word: string): string {
  if (word === 'yogurt' || word === 'yogurts' || word === 'yoghurts') return 'yoghurt';
  if (word === 'leaves') return 'leaf';
  if (/^chill?i(es|s)?$/.test(word)) return 'chilli';
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && /(ches|shes|sses|xes|oes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

/** The ingredient's everyday name, without a brand in brackets or details such as "in springwater". */
const nameWords = (ingredient: Ingredient) =>
  wordsOf(ingredient.name.replace(/\(.*?\)/g, ' ').split(/,| in /)[0]).filter((word) => word !== BREAK);

/**
 * The ways a step may name an ingredient:
 * 'skinless chicken breast' → 'skinless chicken breast', 'chicken breast', 'breast', 'skinless chicken', 'chicken'.
 */
function phrasesFor(name: string[]): string[][] {
  const phrases = name.map((_, i) => name.slice(i));
  let end = name.length;
  while (end > 1 && canDrop(name[end - 1], name[end - 2])) end--;
  if (end < name.length) phrases.push(...name.slice(0, end).map((_, i) => name.slice(i, end)));
  return phrases.filter(
    (phrase) =>
      phrase.length === name.length ||
      phrase.length > 1 ||
      (!VAGUE.has(phrase[0]) && !(phrase[0] === 'butter' && name.some((word) => NUT_BUTTER.has(word)))),
  );
}

const canDrop = (last: string, before: string) => PARTS.has(last) || (FORMS.has(last) && !OWN_FOOD.has(before));

/** False if the words around a match show it means something else. */
function meansTheFood(words: (string | null)[], at: number, phrase: string[], whole: boolean): boolean {
  const before = words[at - 1] ?? BREAK;
  const after = words[at + phrase.length] ?? BREAK;
  const last = phrase[phrase.length - 1];
  if (MAKES_ANOTHER_FOOD.has(after)) return false;
  if (last === 'pepper' && PEPPER_COLOURS.has(before)) return false;
  if (phrase.length === 1 && VERBS.has(last) && !BEFORE_A_FOOD.has(before)) {
    // "Melt butter" is the food; "Butter the tin" and "wrap in foil" are jobs
    return whole && before !== BREAK && !['the', 'a', 'up', 'your'].includes(after);
  }
  return true;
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
        .map((phrase) => ({ ingredient, phrase, whole: phrase.length === name.length })),
    );
    for (let at = 0; at + length <= words.length; at++) {
      const here = words.slice(at, at + length);
      if (here.includes(null)) continue;
      const matches = candidates.filter(
        ({ phrase, whole }) => phrase.join(' ') === here.join(' ') && meansTheFood(words, at, phrase, whole),
      );
      if (matches.length === 0) continue;
      // "Onion" means the onion, not the spring onion, when the recipe has both
      const whole = matches.filter((match) => match.whole);
      for (const match of whole.length > 0 ? whole : matches) found.add(match.ingredient);
      words.fill(null, at, at + length);
    }
  }
  return found;
}

/** "Half the oil", "the rest of the garlic". */
const ONLY_PART = /\b(half|third|quarter|some|most|rest|remaining|reserved)\b/i;

/** For each step, its ingredients in the recipe's order. */
export function ingredientsByStep(recipe: Pick<Recipe, 'steps' | 'ingredients'>): StepIngredient[][] {
  const named = recipe.steps.map((step) => namedIn(step, recipe.ingredients));
  return named.map((here, step) =>
    recipe.ingredients
      .filter((ingredient) => here.has(ingredient))
      .map((ingredient) => ({
        ingredient,
        inTotal: ONLY_PART.test(recipe.steps[step]) || named.filter((s) => s.has(ingredient)).length > 1,
      })),
  );
}
