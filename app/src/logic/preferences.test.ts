import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from '@jest/globals';

import type { Preferences } from '../api';
import { addExcludedFood, FOOD_GROUPS, groupNamed, toggleCuisine } from './preferences';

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

  // A group missing from one list would make an exclusion fail to save, or not be offered
  it('offers the same food groups as the backend and the database', () => {
    const read = (file: string) => readFileSync(join(__dirname, '../../../supabase', file), 'utf8');
    const backend = read('functions/_shared/foodGroups.ts').match(/"(\w+)"/g)?.map((tag) => tag.replaceAll('"', ''));
    const insert = /insert into public\.food_group_tags[\s\S]*?;\s*\n\n/.exec(read('migrations/20261211100100_food_groups.sql'));
    const database = [...(insert?.[0] ?? '').matchAll(/^ {2}\('(\w+)'/gm)].map((match) => match[1]);
    const offered = FOOD_GROUPS.map((group) => group.value).sort();
    expect(backend?.sort()).toEqual(offered);
    expect(database.sort()).toEqual(offered);
  });
});
