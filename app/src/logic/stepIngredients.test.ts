import { describe, expect, it } from '@jest/globals';

import { ingredientsByStep } from './stepIngredients';

/** The names found in one step of a recipe with these ingredients. */
function find(step: string, names: string[]): string[] {
  const ingredients = names.map((name, food_id) => ({ name, food_id, food_name: name, grams: 10 }));
  return ingredientsByStep({ steps: [step], ingredients })[0].map((s) => s.ingredient.name);
}

describe('ingredientsByStep', () => {
  it.each([
    ['Add the salmon to the tray.', ['salmon fillet', 'broccoli'], ['salmon fillet']],
    ['Slice the chicken.', ['chicken breast', 'chicken stock'], ['chicken breast']],
    ['Brown the mince.', ['beef mince', 'beef stock'], ['beef mince']],
    ['Stir in the yogurt and berries.', ['greek yoghurt', 'mixed berries'], ['greek yoghurt', 'mixed berries']],
    ['Add the tomatoes and the eggs.', ['cherry tomatoes', 'egg', 'tomato paste'], ['cherry tomatoes', 'egg']],
    ['Add the oat milk.', ['Oat Milk (Testbrand)', 'rolled oats'], ['Oat Milk (Testbrand)']],
    ['Fold in the spinach leaves.', ['baby spinach'], ['baby spinach']],
    ['Drizzle over the olive oil.', ['olive oil', 'sesame oil'], ['olive oil']],
    ['Heat the oil.', ['olive oil', 'sesame oil'], ['olive oil', 'sesame oil']],
  ])('“%s”', (step, names, expected) => {
    expect(find(step, names)).toEqual(expected);
  });

  it.each([
    ['Brown the beef.', 'beef stir-fry strips'],
    ['Sear the beef.', 'beef scotch fillet'],
    ['Flake in the tuna.', 'canned tuna in springwater'],
    ['Grate over the cheddar.', 'cheddar cheese'],
    ['Toast the sourdough.', 'sourdough bread'],
    ['Stir in the hoisin.', 'hoisin sauce'],
    ['Whisk in the whey.', 'whey protein powder'],
    ['Crisp the bacon.', 'bacon rashers'],
    ['Top with the chillies.', 'red chilli'],
    ['Add the stock, then simmer.', 'chicken stock'],
    ['Melt butter in a pan.', 'butter'],
  ])('“%s” means the %s', (step, name) => {
    expect(find(step, [name])).toEqual([name]);
  });

  it('tells a job from a food', () => {
    const names = ['lean beef mince', 'garlic', 'pork loin chop', 'onion', 'wholemeal wraps', 'butter'];
    expect(find('Mince the garlic.', names)).toEqual(['garlic']);
    expect(find('Chop the onion, then brown the mince.', names)).toEqual(['lean beef mince', 'onion']);
    expect(find('Wrap in foil and bake.', names)).toEqual([]);
    expect(find('Butter the tin.', names)).toEqual([]);
  });

  it('doesn’t take one food for another made from it', () => {
    expect(find('Add the chicken stock.', ['chicken breast', 'stock'])).toEqual(['stock']);
    expect(find('Stir in the tomato paste.', ['tomatoes'])).toEqual([]);
    expect(find('Add the garlic, oil and salt.', ['garlic', 'olive oil'])).toEqual(['garlic', 'olive oil']);
    expect(find('Slice the red pepper.', ['black pepper'])).toEqual([]);
    expect(find('Chop the tomatoes.', ['tomato sauce'])).toEqual([]);
    expect(find('Line a baking tray.', ['baking powder'])).toEqual([]);
  });

  it('takes the longest name, and an exact name before a longer one', () => {
    const names = ['peanut butter', 'butter', 'onion', 'spring onions', 'sweet potato'];
    expect(find('Melt the butter.', names)).toEqual(['butter']);
    expect(find('Spread the peanut butter.', names)).toEqual(['peanut butter']);
    expect(find('Fry the onions.', names)).toEqual(['onion']);
    expect(find('Top with spring onion.', names)).toEqual(['spring onions']);
  });

  it('doesn’t guess', () => {
    expect(find('Stir the sauce.', ['soy sauce'])).toEqual([]);
    expect(find('Butter the tin.', ['peanut butter'])).toEqual([]);
    expect(find('Slice the eggplant.', ['egg'])).toEqual([]);
    expect(find('Preheat the oven to 200°C.', ['oats', 'milk'])).toEqual([]);
    expect(find('Fold in the spinach leaves.', ['baby spinach', 'bay leaf'])).toEqual(['baby spinach']);
    expect(find('', ['oats'])).toEqual([]);
  });

  it('says when an ingredient may not all go in at once', () => {
    const half = ingredientsByStep({ steps: ['Heat half the oil.'], ingredients: [{ name: 'olive oil', food_id: 1, food_name: '', grams: 9 }] });
    expect(half[0][0].inTotal).toBe(true);
    const ingredients = ['garlic', 'rice'].map((name, food_id) => ({ name, food_id, food_name: name, grams: 10 }));
    const steps = ['Fry the garlic.', 'Add the rice and stir through the garlic.'];
    expect(ingredientsByStep({ steps, ingredients }).map((s) => s.map((i) => [i.ingredient.name, i.inTotal]))).toEqual([
      [['garlic', true]],
      [['garlic', true], ['rice', false]],
    ]);
  });
});
