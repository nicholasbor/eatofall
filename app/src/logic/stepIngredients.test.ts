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

  it('says when an ingredient is in more than one step', () => {
    const ingredients = ['garlic', 'rice'].map((name, food_id) => ({ name, food_id, food_name: name, grams: 10 }));
    const steps = ['Fry half the garlic.', 'Add the rice and the rest of the garlic.'];
    expect(ingredientsByStep({ steps, ingredients }).map((s) => s.map((i) => [i.ingredient.name, i.inOtherSteps]))).toEqual([
      [['garlic', true]],
      [['garlic', true], ['rice', false]],
    ]);
  });
});
