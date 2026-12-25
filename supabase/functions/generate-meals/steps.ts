// Reads the recipe steps for foods the ingredient list doesn't have. Without
// this, a dairy-free recipe could still say "stir in butter", and an unlisted
// splash of oil would add calories nobody counted.
//
// It works like a spelling checker: a dictionary of food words, matched
// longest first, so "coconut milk" is one food and never "milk", and "butter
// beans" are beans. Every food found must belong to an ingredient in the
// recipe. Words that aren't in the dictionary are ignored.

import { containsPhrase, containsTerm, nameWords } from "../_shared/names.ts";
import type { CheckedItem } from "./checks.ts";
import type { Preferences } from "./types.ts";

/**
 * Food words. Each one is allowed when an ingredient's name contains it
 * ("chicken" for "chicken breast"). After "=" come other words that also make
 * it fine: "steak = beef" allows "steak" when the recipe has any beef, and
 * "@meat" stands for every food with that food group tag.
 */
const FOOD_WORDS = `
  chicken, turkey, duck, beef, steak = beef; lamb; pork; @fish; kangaroo
  lamb, pork, veal
  bacon, ham, prosciutto = ham, pancetta = bacon, salami, chorizo, sausage, kangaroo, liver, meat = @meat
  fish = @fish, seafood = @fish; @shellfish, salmon, tuna, barramundi, snapper, cod, trout, sardine, anchovy = anchovies
  prawn, shrimp = prawn, squid, calamari = squid, crab, lobster, mussel, scallop, oyster, octopus
  egg, egg white, egg yolk = egg, egg noodle = noodle, egg wash = egg
  milk, skim milk = milk, buttermilk, coconut milk, almond milk, soy milk, oat milk, condensed milk, evaporated milk
  butter, peanut butter, almond butter = almond, nut butter = @peanut; @tree_nut, ghee, margarine
  cream, sour cream, cream cheese, coconut cream = coconut, creme fraiche, ice cream
  yoghurt, coconut yoghurt, cheese, cheddar, mozzarella, bocconcini, parmesan, pecorino, feta = fetta, ricotta
  halloumi = haloumi, brie, camembert, gouda, gruyere, cottage cheese, mascarpone, paneer, haloumi = halloumi
  tofu, tempeh, whey, protein powder
  chickpea, lentil, kidney bean, black bean, cannellini bean, butter bean = bean, broad bean, soybean, edamame, bean
  green bean, bean sprout, split pea = pea, pea, snow pea, sugar snap = snow pea, hummus, falafel, bean paste = soybean
  rice, rice noodle, rice paper, quinoa, couscous, bulgur = burghul, barley, polenta = cornmeal, semolina, risotto rice = rice
  oat, pasta, spaghetti = pasta, penne = pasta, macaroni = pasta, fettuccine = pasta, linguine = pasta, lasagne = pasta
  noodle, soba = noodle, udon = noodle, ramen = noodle, vermicelli = noodle; pasta
  bread, sourdough = bread, breadcrumb = bread, bread roll = bread, baguette = bread, crouton = bread
  pita, naan, tortilla = wrap; flat, crumpet, bagel, filo, puff pastry, pastry, pizza base = pizza
  flour, cornflour = corn starch, cornstarch = cornflour, corn starch = cornflour, muesli, granola = muesli
  onion, spring onion, red onion, shallot, leek, garlic, ginger, tomato, tomato paste, tomato passata, passata = passata
  tomato sauce = tomato; passata, tomato puree = tomato; passata, tomato soup = tomato, sun dried tomato = sundried
  potato, sweet potato, pumpkin, butternut = pumpkin, carrot, parsnip, beetroot, turnip, zucchini, courgette = zucchini
  eggplant, aubergine = eggplant, capsicum, bell pepper = capsicum, cucumber, celery, fennel, radish, mushroom
  oyster mushroom = mushroom, broccoli, broccolini, cauliflower, cabbage, kale, brussels sprout, bok choy, pak choy = bok choy
  spinach, silverbeet, rocket, arugula = rocket, lettuce, butter lettuce = lettuce, corn, corn chip, asparagus, artichoke
  avocado, olive, caper, gherkin, pickle = gherkin; pickled, sauerkraut, kimchi, seaweed, nori
  apple, pear, orange, mandarin, mango, pineapple, kiwi, strawberry, blueberry, raspberry, blackberry, cherry
  cherry tomato = tomato, plum tomato = tomato, grape tomato = tomato, berry = strawberry; blueberry; raspberry; blackberry; berries, grape, peach, nectarine, plum, apricot
  watermelon, melon, passionfruit, papaya, pomegranate, banana, lemon, lemon juice = lemon, lime, lime juice = lime
  sultana, raisin = sultana, cranberry
  nut = @tree_nut; @peanut; nut, almond, cashew, walnut, pecan, pistachio, pine nut, peanut, macadamia, hazelnut, brazil nut
  chia, pumpkin seed, sunflower seed, sesame seed, sesame, linseed, flaxseed, poppy seed, tahini
  coconut, desiccated coconut = coconut, shredded coconut = coconut
  oil, olive oil, vegetable oil, sesame oil, coconut oil, canola oil, peanut oil, oil spray = oil, cooking spray = oil, lard
  soy sauce, tamari = soy, fish sauce, oyster sauce, hoisin, sweet chilli sauce, chilli sauce, sriracha, barbecue sauce, bbq sauce
  worcestershire, teriyaki sauce, mayonnaise, mayo = mayonnaise, aioli = mayonnaise, mustard, ketchup = tomato sauce, pesto
  peanut sauce = peanut, cheese sauce = cheese, curry paste, curry powder, miso = soybean
  vinegar, balsamic = balsamic, rice wine vinegar = vinegar, wine vinegar = vinegar, wine, red wine, white wine, beer, mirin
  stock, chicken stock = stock, beef stock = stock, vegetable stock = stock, fish stock = stock, broth = stock, gravy
  honey, sugar, brown sugar, icing sugar, maple syrup, golden syrup, jam, chocolate, cocoa, custard, vanilla
  basil, coriander, parsley, mint, dill, thyme, rosemary, sage, chive, oregano, tarragon, bay leaf, lemongrass, kaffir lime
  cumin, turmeric, cardamom, nutmeg, cinnamon, paprika, chilli powder, chilli flake = chilli, red chilli, fresh chilli = chilli
  garam masala, five spice, clove = clove; garlic, star anise, saffron, cayenne, mustard seed, fennel seed
  baking powder, bicarb, yeast, gelatine
`;

/** Phrases that contain a food word but aren't that food, so they're skipped. */
const NOT_FOOD = `
  potato masher, egg slice, fish slice, garlic press, garlic crusher, rice cooker, lemon squeezer, egg ring, egg cup
  egg timer, cheese grater, bread knife, butter knife, butter dish, stock pot, wine glass, pizza stone, pizza tray
  turn orange, turns orange, until orange, bright orange, golden orange, pale orange, mince the, mince and, finely mince
  cream of tartar, cream together, cream the, clean pan, thumb of, clove of garlic, garlic clove, clove garlic
  chicken style, meat thermometer, meat mallet, pea sized, walnut sized
`;

const YOGHURT = /\byogh?urts?\b/gi;
const words = (text: string) => nameWords(text.replace(YOGHURT, "yoghurt"));
/** "a, b\n c" -> ["a", "b", "c"]; ";" keeps the choices of one entry together. */
const entries = (list: string) => list.split(/[,\n]/).map((s) => s.trim()).filter((s) => s !== "");

interface Entry {
  /** The food as we show it, or null for a phrase to skip. */
  food: string | null;
  /** Any of these in the recipe makes it fine. */
  covers: string[];
}

/** Keyed by the singular words: "egg noodle" -> its entry. */
const DICTIONARY = new Map<string, Entry>();
for (const line of entries(FOOD_WORDS)) {
  const [left, right] = line.split("=").map((s) => s.trim());
  const covers = [left, ...(right?.split(";").map((c) => c.trim()) ?? [])];
  DICTIONARY.set(words(left).join(" "), { food: left, covers });
}
for (const phrase of entries(NOT_FOOD)) DICTIONARY.set(words(phrase).join(" "), { food: null, covers: [] });
const LONGEST = Math.max(...[...DICTIONARY.keys()].map((k) => k.split(" ").length));

/** Every food mentioned in a text, longest match first. */
function foodsIn(text: string): Entry[] {
  const found: Entry[] = [];
  // Look inside one sentence part at a time, so words either side of a comma don't join up
  for (const part of text.split(/[.,;:()!?]/)) {
    const list = words(part);
    for (let i = 0; i < list.length;) {
      let length = Math.min(LONGEST, list.length - i);
      while (length > 0 && !DICTIONARY.has(list.slice(i, i + length).join(" "))) length--;
      if (length === 0) {
        i++;
        continue;
      }
      const entry = DICTIONARY.get(list.slice(i, i + length).join(" "))!;
      if (entry.food) found.push(entry);
      i += length;
    }
  }
  return found;
}

/** True when an ingredient is, or could be meant by, this food. */
function covered(entry: Entry, items: CheckedItem[]): boolean {
  return items.some((item) => {
    // "Cheese, fetta (feta)" -> "Cheese": the rest of a database name says how
    // it was made or what it isn't ("Stock, all flavours (except fish)")
    const names = [item.name, item.food_name.split(",")[0]].map((n) => n.replace(YOGHURT, "yoghurt"));
    // "Butter" on its own never means peanut butter: people say the whole name
    if (entry.food === "butter") return names.some((n) => foodsIn(n).some((e) => e.food === "butter"));
    return entry.covers.some((c) =>
      c.startsWith("@") ? item.food.food_groups.includes(c.slice(1)) : names.some((n) => containsTerm(n, c))
    );
  });
}

/**
 * Problems with the foods named in the steps: anything the user typed as
 * excluded, and any known food that isn't one of the recipe's ingredients.
 * Salt, pepper and water are always fine.
 */
export function stepProblems(steps: string[], items: CheckedItem[], prefs: Preferences): string[] {
  const problems = new Set<string>();
  const text = steps.join(". ");
  const excluded = prefs.exclude_food.filter((term) => steps.some((s) => containsPhrase(s, term)));
  for (const term of excluded) problems.add(`the steps mention "${term}", which is excluded`);
  for (const entry of foodsIn(text)) {
    if (excluded.some((term) => containsTerm(entry.food!, term))) continue; // already reported
    if (!covered(entry, items)) {
      problems.add(`the steps mention "${entry.food}" but the ingredients don't include it`);
    }
  }
  return [...problems];
}

const NUMBER = String.raw`(?:\d+(?:[.,/]\d+)?|\d*\s?[½¼¾⅓⅔])`;
const UNIT = String
  .raw`(?:kg|g|gm|grams?|kilograms?|ml|millilitres?|l|litres?|oz|ounces?|cups?|tbsps?|tablespoons?|tsps?|teaspoons?)`;
/** "150 g", "80g", "1-2 tbsp", "1/2 cup", "a tablespoon", "half a cup" */
const AMOUNT = String.raw`(?<![\w½¼¾⅓⅔])(?:${NUMBER}(?:\s?(?:-|–|to)\s?${NUMBER})?\s?${UNIT}|` +
  String.raw`(?:half an?|one|two|three)\s(?:heaped\s|level\s)?(?:cups?|tablespoons?|teaspoons?)|` +
  String.raw`an?\s(?:heaped\s|level\s)?(?:cup|tablespoon|teaspoon)(?=\sof))\b\.?`;
const IN_BRACKETS = new RegExp(String.raw`\s*\((?:about |approx\.? |around )?${AMOUNT}\)`, "gi");
const IN_TEXT = new RegExp(String.raw`(?:about |approx\.? |around )?${AMOUNT}(?:\s+of)?(?:\s+|(?=[.,;)]|$))`, "gi");
/** "2 eggs", "3 large eggs": eggs are counted, and the count changes too. */
const EGG_COUNT = /\b(?:the )?\d+ (?:large |whole |free-range )*eggs?\b/gi;

/**
 * A step without its ingredient amounts. The app changes the amounts to hit
 * the target and shows the right ones in the ingredient list, so an amount in
 * a step would be wrong. Times, temperatures and sizes stay.
 */
export function withoutAmounts(step: string): string {
  const text = step
    .replace(IN_BRACKETS, "")
    .replace(IN_TEXT, "")
    .replace(EGG_COUNT, "the eggs")
    .replace(/\s+([.,;)])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
