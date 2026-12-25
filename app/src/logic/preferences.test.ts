import { describe, expect, it } from '@jest/globals';

import type { Preferences } from '../api';
import { addExcludedFood, groupNamed, toggleCuisine } from './preferences';

const EMPTY: Preferences = { cuisine_like: [], cuisine_dislike: [], exclude_food: [], exclude_group: [] };

describe('preferences', () => {
  it('moves a cuisine between liked and avoided, never both', () => {
    const liked = toggleCuisine(EMPTY, 'cuisine_like', 'Thai');
    expect(liked.cuisine_like).toEqual(['Thai']);
    const avoided = toggleCuisine(liked, 'cuisine_dislike', 'Thai');
    expect(avoided).toMatchObject({ cuisine_like: [], cuisine_dislike: ['Thai'] });
    expect(toggleCuisine(avoided, 'cuisine_dislike', 'Thai').cuisine_dislike).toEqual([]);
  });

  it('adds excluded foods once, ignoring blanks', () => {
    const one = addExcludedFood(EMPTY, ' Mushroom ');
    expect(one.exclude_food).toEqual(['mushroom']);
    expect(addExcludedFood(one, 'mushroom')).toBe(one);
    expect(addExcludedFood(one, '  ')).toBe(one);
  });

  it('spots a typed food group', () => {
    expect(groupNamed(' Dairy ')?.value).toBe('dairy');
    expect(groupNamed('meat')?.value).toBe('meat');
    expect(groupNamed('peanuts')?.value).toBe('peanut');
    expect(groupNamed('mushroom')).toBeNull();
  });
});
