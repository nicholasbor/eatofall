import { render, screen } from '@testing-library/react-native';
import { jest } from '@jest/globals';
import type { ReactElement } from 'react';

import * as api from '../api';
import type { Account, MealPlan, Recipe } from '../api';
import type { Profile } from '../logic/profile';
import { todayIso } from '../logic/today';
import { AccountProvider, useAccountState } from '../state/AccountContext';

export const PROFILE: Profile = {
  units: 'metric',
  sex: 'male',
  birth_date: '1990-01-01',
  height_cm: 180,
  weight_kg: 80,
  weighed_on: todayIso(),
  activity: 'moderate',
  goal: { type: 'maintenance' },
  custom_macros: { protein_g: 150, fat_g: 80, carbs_g: 300 }, // 2,520 kcal
};

export const NEW_ACCOUNT: Account = {
  profile: null,
  settings: { meals_per_day: 3, snacks_per_day: 1 },
  preferences: { cuisine_like: [], cuisine_dislike: [], exclude_food: [], exclude_group: [] },
};

export const ACCOUNT: Account = { ...NEW_ACCOUNT, profile: PROFILE };

export const RECIPE: Recipe = {
  recipe_id: 7,
  name: 'Banana porridge',
  cuisine: 'Australian',
  servings: 1,
  ingredients: [
    { name: 'rolled oats', food_id: 1, food_name: 'Oats, rolled, uncooked', grams: 80 },
    { name: 'banana', food_id: 3, food_name: 'Banana, raw', grams: 100 },
  ],
  steps: ['Simmer the oats', 'Top with banana'],
  prep_minutes: 10,
  nutrition: { kcal: 520, protein_g: 15, fat_g: 9, carbs_g: 80 },
  liked: false,
  saved: false,
};

export const PLAN: MealPlan = {
  plan_id: 1,
  plan_date: todayIso(),
  target: { kcal: 2520, protein_g: 150, fat_g: 80, carbs_g: 300 },
  totals: { kcal: 2500, protein_g: 149, fat_g: 79, carbs_g: 298 },
  meals: [{ slot: 'breakfast', position: 1, recipe: RECIPE }],
};

/** Shows a screen as a signed-in user with this account. Needs jest.mock('../api'). */
export async function renderScreen(ui: ReactElement, account: Account = ACCOUNT) {
  jest.mocked(api.onUserChange).mockImplementation((listener) => {
    listener('user-1');
    return () => undefined;
  });
  jest.mocked(api.getAccount).mockResolvedValue(account);
  await render(
    <AccountProvider>
      <WhenReady>{ui}</WhenReady>
    </AccountProvider>,
  );
  return screen;
}

function WhenReady({ children }: { children: ReactElement }) {
  return useAccountState().state.status === 'ready' ? children : null;
}
