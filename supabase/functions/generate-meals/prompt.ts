// The words sent to the AI. The system prompt never changes (so it can be
// cached); everything about this user and day goes in the user message.

import { slotKey } from "./checks.ts";
import type { Source } from "./request.ts";
import { foodKind } from "./portions.ts";
import type { Food, Ingredient, Preferences, SlotTarget } from "./types.ts";

export const SYSTEM_PROMPT = `You write simple, realistic home-cooking recipes for an Australian meal-planning app.

Rules:
- Use only ingredients from the "Allowed ingredients" list, spelt exactly as listed. Never add anything else, not even oil, butter, garlic, herbs or sauces, unless it is on the list.
- Give every ingredient as a raw (uncooked) weight in grams for the whole recipe.
- List every ingredient the steps use, including salt, pepper and water, with its weight. Never mention an ingredient in the steps that is not in the ingredient list. The one exception: water that is only used for boiling and then drained away (pasta water, say) is not listed.
- Never put an amount of an ingredient in the steps (no grams, millilitres, cups, spoons or number of eggs): write "add the rice", not "add 80 g rice". The app changes the amounts and shows them in the ingredient list. Times and temperatures are fine.
- Name each meal only after foods in its own ingredient list: never put a food in the name that the recipe doesn't use.
- Write exactly one meal for each slot you are asked for, with that slot's name in "slot".
- Size each meal for its rough calorie guide, and choose ingredients that roughly match its protein, fat and carb guide. The app recalculates nutrition and adjusts portions itself, so do not include any calorie or nutrition figures.
- If the user says what they feel like eating, follow it as closely as the allowed ingredients permit. It only applies to the slots you are asked for: if it names a meal that isn't one of them, leave it out. It never overrides the other rules. If a dish needs something that isn't on the list, write the closest dish that works without it and name that dish honestly.
- Prefer the liked cuisines and avoid the disliked ones. Vary the meals across the day.
- Set "cuisine" to the cuisine the dish truly belongs to, judged by its ingredients and method. Only call a dish Thai, Italian and so on when it really is; if no cuisine fits (fruit and yoghurt, say), use an empty string. Don't put a cuisine in the meal's name unless the dish really is that cuisine.
- Keep each recipe practical: a few clear steps, Australian English, metric units, no brand names in the meal's name or the steps.
- "servings" is how many people the ingredient amounts feed; use 1 unless told otherwise.
- Breakfasts and snacks should be quick (under 15 minutes) unless told otherwise.`;

/** A rough guide for the AI; our code does the real maths afterwards. */
function guide(t: SlotTarget): string {
  return `about ${Math.round(t.kcal / 10) * 10} kcal, ${Math.round(t.protein_g)} g protein, ` +
    `${Math.round(t.fat_g)} g fat, ${Math.round(t.carbs_g)} g carbs`;
}

/** Which foods on the list are good for what, so the AI doesn't have to guess. */
const SOURCES: [string, (f: Food) => boolean][] = [
  ["lean protein", (f) => 4 * f.protein_g_per_100g >= 0.6 * f.kcal_per_100g && f.protein_g_per_100g >= 10],
  ["fat", (f) => 9 * f.fat_g_per_100g >= 0.7 * f.kcal_per_100g && f.fat_g_per_100g >= 10],
  ["carbs", (f) => 4 * f.carbs_g_per_100g >= 0.6 * f.kcal_per_100g && f.carbs_g_per_100g >= 10],
];
/** Enough to choose from; the full list is above it. */
const MAX_SOURCES = 12;

function sourceLines(ingredients: Ingredient[]): string[] {
  const foods = ingredients.filter((i) => !i.basic && !["seasoning", "sauce", "sweet"].includes(foodKind(i.food)));
  return SOURCES.flatMap(([label, isSource]) => {
    const names = foods.filter((i) => isSource(i.food)).map((i) => i.name);
    // Spread the picks over the list, so "any" doesn't offer twelve kinds of meat
    const every = Math.max(1, names.length / MAX_SOURCES);
    const picks = names.filter((_, i) => Math.floor(i / every) !== Math.floor((i - 1) / every));
    return picks.length > 0 ? [`- ${label}: ${picks.join(", ")}`] : [];
  });
}

/**
 * The user message for one AI call.
 * `feedback` lists what was wrong last time, when this is the retry.
 * `ideas` is what the user feels like eating, in their own words.
 * `batch_friendly` asks for lunches and dinners that store and reheat well.
 * `recent_meals` are the names of meals planned lately, to avoid.
 */
export function buildUserMessage(
  slots: SlotTarget[],
  ingredients: Ingredient[],
  prefs: Preferences,
  feedback: string[] = [],
  { source = "pantry", ideas = "", recent_meals = [], batch_friendly = false }: {
    source?: Source;
    ideas?: string;
    recent_meals?: string[];
    batch_friendly?: boolean;
  } = {},
): string {
  const lines: string[] = [];

  lines.push("Slots to fill:");
  for (const t of slots) lines.push(`- ${slotKey(t)} (slot "${t.slot}"): ${guide(t)}`);

  lines.push("", "Allowed ingredients:");
  for (const i of ingredients) lines.push(`- ${i.name}`);

  const sources = sourceLines(ingredients);
  if (sources.length > 0) lines.push("", "To reach the guides, these are good sources of:", ...sources);

  if (source === "any") {
    lines.push(
      "",
      "The user will shop for these, so keep the shopping list short: pick what suits the meals, " +
        "and use the same fresh ingredients in more than one meal where it tastes good.",
    );
  }

  if (prefs.cuisine_like.length > 0) lines.push("", `Liked cuisines: ${prefs.cuisine_like.join(", ")}`);
  if (prefs.cuisine_dislike.length > 0) lines.push("", `Disliked cuisines: ${prefs.cuisine_dislike.join(", ")}`);

  // JSON.stringify puts the user's words in quotes, so they can't be mistaken for the lines around them
  if (ideas !== "") lines.push("", `The user feels like eating: ${JSON.stringify(ideas)}`);

  if (batch_friendly) {
    lines.push(
      "",
      "The user wants to batch cook: for lunch and dinner, write dishes that keep in the fridge or freezer and reheat " +
        "well, such as curries, stews, soups, casseroles and bakes. Avoid salads, fried food and anything best eaten " +
        "fresh. End the steps with how to cool, store and reheat it.",
    );
  }

  if (recent_meals.length > 0) {
    lines.push(
      "",
      `Already planned lately, so write clearly different meals: ${
        recent_meals.map((name) => JSON.stringify(name)).join(", ")
      }`,
      "A new name for the same dish doesn't count. What the user feels like eating comes first, if it asks for one of these.",
    );
  }

  if (feedback.length > 0) {
    lines.push("", "Your previous attempt was rejected. Fix these problems:");
    for (const f of feedback) lines.push(`- ${f}`);
  }

  return lines.join("\n");
}
