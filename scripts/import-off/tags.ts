// Works out a packaged product's food group tags (dairy, gluten...) from its
// label, so a user's exclusions can be enforced (CLAUDE.md rule 8).
//
// The rules lean towards tagging: a wrongly tagged product just isn't offered,
// while a missed tag could put an excluded food in a recipe. So a "may contain"
// warning written into the ingredient list counts too.

interface Rule {
  /** Words that give the tag. Matched as whole words, in lower case. */
  words: string;
  /** Phrases taken out first because they only look like a match ("coconut milk"). */
  ignore?: string;
}

const NON_WHEAT = 'rice|corn|maize|tapioca|potato|almond|coconut|chickpea|besan|lentil|soy|soya|pea|cassava|sorghum|quinoa|buckwheat|arrowroot|banana|lupin';
const MEAT_FREE = '(vegan|vegetarian|veggie|vegie|plant[ -]based|meat[ -]free) [a-z]+';

const RULES: Record<string, Rule> = {
  dairy: {
    words:
      'milks?|milkfat|milk ?solids|cheeses?|cheesy|cheddar|butter|butterfat|buttermilk|butteroil|ghee|cream|creamy|yogh?o?urts?|whey|custard|parmesan|parmigiano|pecorino|mozzarella|fett?a|ricotta|hall?oumi|paneer|casein|caseinates?|lactose|lactalbumin|kefir|quark|skyr|labneh|curds?|brie|camembert|gouda|edam|mascarpone|bocconcini|provolone|gruyere|dairy|latte|cappuccino|gelato|caramel|milo|tzatziki|bechamel|alfredo',
    ignore:
      '(coconut|almond|soy|soya|oat|rice|cashew|macadamia|hemp|pea) (milks?|cream|yogh?o?urts?)|(peanut|nut|almond|cashew|cocoa|cacao|shea|apple|macadamia|hazelnut) butter|butter (beans?|lettuce)|cream of tartar|(bean|lemon|lime|passionfruit) curd|(dairy|milk|lactose)[ -]free|non[ -]dairy',
  },
  gluten: {
    words:
      'wheat|wheatgerm|wholemeal|wholewheat|wholegrain|gluten|triticale|kamut|flour|breads?|breadcrumbs?|crumbs?|crumbed|battered|pasta|spaghetti|macaroni|penne|fusilli|lasagne|ravioli|gnocchi|noodles?|ramen|udon|couscous|semolina|barley|rye|spelt|oats?|oatmeal|porridge|muesli|granola|bran|biscuits?|cookies?|cakes?|muffins?|scones?|pastry|pies?|pizza|crackers?|crispbread|buns?|croissants?|doughnuts?|donuts?|naan|wraps?|tortillas?|malt|malted|beer|seitan|freekeh|farro|bulg[hu]+r|burghul|schnitzels?|wafers?|brownies?|dumplings?|gyoza|pretzels?|vegemite|weet-?bix',
    ignore:
      `gluten[ -]free|(${NON_WHEAT}) (flour|noodles?|pasta|crackers?|cakes?|bran|malt)|(corn|maize) tortillas?|ginger beer|root beer|crab cakes?`,
  },
  egg: {
    words: 'eggs?|albumen|albumin|ovalbumin|mayonnaise|mayo|aioli|meringues?|custard|pavlova|quiche|frittata|omelettes?|carbonara|hollandaise|tartare',
    ignore: 'egg[ -]free|vegan (mayonnaise|mayo|aioli)',
  },
  fish: {
    words:
      'fish|anchov(y|ies)|salmon|tuna|sardines?|mackerel|cod|hoki|barramundi|trout|basa|pollock|herrings?|whiting|snapper|flathead|pilchards?|bonito|tilapia|haddock|kingfish|worcestershire|caesar|caviar|roe|marine collagen',
    ignore: MEAT_FREE,
  },
  shellfish: {
    words:
      'shellfish|prawns?|shrimps?|crabs?|lobsters?|crayfish|yabb(y|ies)|mussels?|oysters?|scallops?|clams?|pipis?|squid|calamari|octopus|abalone|cuttlefish|seafood|surimi|krill|crustaceans?|crustacea|molluscs?|mollusks?|marinara',
    ignore: `oyster mushrooms?|mushrooms?,? oyster|${MEAT_FREE}`,
  },
  peanut: { words: 'peanuts?|satay|groundnuts?|arachis', ignore: 'peanut[ -]free' },
  tree_nut: {
    words:
      'nuts?|almonds?|cashews?|walnuts?|pecans?|hazelnuts?|macadamias?|pistachios?|chestnuts?|praline|marzipan|nougat|pesto|nutella|frangipane|gianduja|amaretti',
    ignore: 'water chestnuts?|tiger nuts?|nut[ -]free|soy nuts?|corn nuts?|grape-?nuts',
  },
  soy: { words: 'soy|soya|soybeans?|soyabeans?|tofu|tempeh|edamame|miso|tamari|teriyaki|hoisin|ponzu', ignore: 'soy[ -]free' },
  sesame: { words: "sesame|tahini|hummus|hommus|houmous|halva|dukkah|za'?atar", ignore: 'sesame[ -]free' },
  meat: {
    words:
      'beef|lamb|mutton|pork|ham|bacon|chicken|turkey|duck|quail|goose|poultry|veal|kangaroo|venison|goat|rabbit|crocodile|buffalo|salami|sausages?|frankfurts?|hot ?dogs?|mettwurst|meat|meatballs?|mince|steak|burgers?|jerky|biltong|prosciutto|pancetta|chorizo|pepperoni|bolognese|gelatine?|dripping|lard|suet|tallow|stock|broth|collagen|liver|pate',
    ignore: `${MEAT_FREE}|vegetable (stock|broth)|goat'?s? (milk|cheese|curd|fett?a|yogh?urt)|buffalo (milk|mozzarella)|(coconut|fruit|nut) meat|burger (sauce|buns?)`,
  },
  red_meat: {
    words:
      'beef|lamb|mutton|pork|ham|bacon|veal|kangaroo|venison|goat|buffalo|salami|frankfurts?|hot ?dogs?|mettwurst|steak|mince|jerky|biltong|prosciutto|pancetta|chorizo|pepperoni|bolognese|gelatine?|dripping|lard|suet|tallow',
    ignore: `${MEAT_FREE}|goat'?s? (milk|cheese|curd|fett?a|yogh?urt)|buffalo (milk|mozzarella)|fish gelatine?|(chicken|turkey|tuna|salmon) (mince|steak|bacon|ham|salami)|minced? (garlic|ginger|onion|chicken|turkey)`,
  },
  poultry: { words: 'chicken|turkey|duck|quail|goose|poultry', ignore: MEAT_FREE },
  pork: {
    words: 'pork|ham|bacon|prosciutto|pancetta|salami|chorizo|pepperoni|frankfurts?|hot ?dogs?|mettwurst|lard|gelatine?',
    ignore: `${MEAT_FREE}|(beef|fish|bovine) gelatine?|(turkey|beef|chicken) (bacon|ham|salami)`,
  },
  alcohol: {
    words: 'alcohol|ethanol|wines?|beer|ale|lager|stout|rum|brandy|cognac|whiske?y|vodka|gin|sake|mirin|bourbon|champagne|prosecco|cider|liqueur|tequila|sherry|marsala|kirsch',
    ignore: '(wine|cider|sherry|champagne|malt) vinegar|ginger (beer|ale)|root beer|(alcohol|non)[ -](free|alcoholic)|sugar alcohols?',
  },
};

// Not \b, which would count a digit as part of the word ("milk1" in a footnote)
const wholeWord = (pattern: string) => new RegExp(`(?<![a-z])(?:${pattern})(?![a-z])`, 'g');
const COMPILED = Object.entries(RULES).map(([tag, r]) => ({
  tag,
  words: wholeWord(r.words),
  ignore: r.ignore ? wholeWord(r.ignore) : null,
}));

/** Lower case, no accents, and _milk_ (how Open Food Facts marks allergens) as plain words. */
export function plainText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘`]/g, "'")
    .replace(/[_*\s]+/g, ' ')
    .trim();
}

// Open Food Facts allergen tags that name a group more surely than our words do
const ALLERGENS: Record<string, string[]> = {
  'en:milk': ['dairy'],
  'en:gluten': ['gluten'],
  'en:eggs': ['egg'],
  'en:fish': ['fish'],
  'en:crustaceans': ['shellfish'],
  'en:molluscs': ['shellfish'],
  'en:peanuts': ['peanut'],
  'en:nuts': ['tree_nut'],
  'en:soybeans': ['soy'],
  'en:sesame-seeds': ['sesame'],
};

export interface Label {
  name: string;
  /** Category tags, e.g. "en:dairies,en:yogurts". */
  categories: string;
  ingredients: string;
  /** Allergen tags, e.g. "en:milk,en:soybeans". */
  allergens: string;
}

/** The food group tags for a product, sorted. */
export function tagsFor(label: Label): string[] {
  const tags = new Set<string>();
  // Categories are tags like "en:greek-yogurts": make them plain words. They
  // are checked one at a time so words from two categories don't join up.
  const categories = label.categories.split(',').map((c) => c.replace(/^[a-z]{2}:/, '').replace(/-/g, ' '));
  const texts = [label.name, label.ingredients, label.allergens.replace(/[a-z]{2}:/g, ' '), ...categories].map(plainText);
  for (const { tag, words, ignore } of COMPILED) {
    if (texts.some((t) => (ignore ? t.replace(ignore, ' , ') : t).search(words) >= 0)) tags.add(tag);
  }
  for (const a of label.allergens.split(',')) for (const tag of ALLERGENS[a.trim()] ?? []) tags.add(tag);

  // Some meats bring a wider group with them, and lactose only comes from milk
  if (tags.has('red_meat') || tags.has('poultry') || tags.has('pork')) tags.add('meat');
  if (tags.has('pork')) tags.add('red_meat');
  if (tags.has('dairy') && !/lactose[ -]free/.test(plainText(label.name))) tags.add('lactose');
  return [...tags].sort();
}

const ENGLISH =
  /(?<![a-z])(water|salt|sugar|milk|flour|wheat|oil|and|from|contains?|acid|starch|flavou?rs?|flavou?rings?|powder|extract|juice|beans?|rice|oats?|corn|seeds?|nuts?|almonds?|peanuts?|cocoa|butter|egg|beef|chicken|pork|fish|tuna|salmon|tomato(es)?|potato(es)?|onions?|garlic|vinegar|spices?|yeast|cultures?|honey|apples?|coconut|chickpeas?|lentils?|olives?|cream)(?![a-z])/;

/**
 * The ingredient list if we can rely on it, else null. We can only check a
 * list we can read, so one that isn't in English counts as missing.
 */
export function readableIngredients(text: string): string | null {
  const plain = plainText(text);
  return plain.length >= 3 && ENGLISH.test(plain) ? plain : null;
}
