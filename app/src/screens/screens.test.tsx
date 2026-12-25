// Tests for the M4 screens, with a fake backend (src/__mocks__/api.ts).

import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { Text } from 'react-native';

import * as api from '../api';
import { addDays } from '../logic/target';
import { longDate } from '../logic/today';
import { AccountProvider, useAccountState } from '../state/AccountContext';
import { ACCOUNT, PLAN, PROFILE, RECIPE, renderScreen } from '../testing/renderScreen';
import { BatchCookScreen } from './BatchCookScreen';
import { BatchesScreen } from './BatchesScreen';
import { PantryScreen } from './PantryScreen';
import { PreferencesScreen } from './PreferencesScreen';
import { CookScreen } from './CookScreen';
import { RecipeScreen } from './RecipeScreen';
import { SavedScreen } from './SavedScreen';
import { SettingsScreen } from './SettingsScreen';
import { SignInScreen } from './SignInScreen';
import { TodayScreen } from './TodayScreen';
import { WeightScreen } from './WeightScreen';

jest.mock('../api');
const mock = jest.mocked(api);

const OATS = { pantry_item_id: 1, food_id: 1, name: 'rolled oats', added_on: '2026-12-22' };

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mock.getPantry.mockResolvedValue([OATS]);
  mock.getMealPlan.mockResolvedValue(null);
  mock.getBatches.mockResolvedValue([]);
});

describe('sign in', () => {
  it('signs in with the email and password typed', async () => {
    mock.signIn.mockResolvedValue();
    await render(<SignInScreen />);
    expect(screen.getByRole('button', { name: 'Sign in' }).props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('Email'), 'nick@example.com');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'secret');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(mock.signIn).toHaveBeenCalledWith('nick@example.com', 'secret');
  });

  it('says so when the password is wrong, and lets you try again', async () => {
    mock.signIn.mockRejectedValue(new api.ApiError('invalid_credentials', 'That email and password don’t match.'));
    await render(<SignInScreen />);
    await fireEvent.changeText(screen.getByLabelText('Email'), 'nick@example.com');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'wrong');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('That email and password don’t match.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' }).props.accessibilityState.disabled).toBe(false);
  });
});

describe('the account', () => {
  function Status() {
    const { state } = useAccountState();
    return <Text>{state.status === 'ready' ? `ready ${state.account.profile?.weight_kg}` : state.status}</Text>;
  }
  const signedInAs = (id: string | null) =>
    mock.onUserChange.mockImplementation((listener) => {
      listener(id);
      return () => undefined;
    });
  const show = () =>
    render(
      <AccountProvider>
        <Status />
      </AccountProvider>,
    );

  it('uses the copy on the phone when there is no internet', async () => {
    signedInAs('user-1');
    mock.getAccount.mockResolvedValueOnce(ACCOUNT);
    const first = await show();
    await screen.findByText('ready 80');
    await first.unmount();
    mock.getAccount.mockRejectedValue(new api.ApiError('network', 'offline'));
    await show();
    expect(await screen.findByText('ready 80')).toBeTruthy();
  });

  it('never shows one user another user’s copy', async () => {
    await AsyncStorage.setItem('eatofall.account.v1', JSON.stringify({ userId: 'user-1', account: ACCOUNT }));
    signedInAs('user-2');
    mock.getAccount.mockRejectedValue(new api.ApiError('network', 'offline'));
    await show();
    expect(await screen.findByText('failed')).toBeTruthy();
  });

  it('knows when nobody is signed in', async () => {
    signedInAs(null);
    await show();
    expect(await screen.findByText('signedOut')).toBeTruthy();
  });
});

describe('Today', () => {
  it('shows the target, generates a day and lists what was left out', async () => {
    mock.generateMeals.mockImplementation(async () => {
      mock.getMealPlan.mockResolvedValue(PLAN);
      return { plan_id: 1, flags: [{ name: 'milk', reason: 'excluded', detail: 'contains lactose' }] };
    });
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('2,520')).toBeTruthy();
    await fireEvent.press(await screen.findByText('Generate today’s meals'));
    expect(await screen.findByText('Banana porridge')).toBeTruthy();
    expect(screen.getByText('Breakfast · 10 min')).toBeTruthy();
    expect(screen.getByText('2,500')).toBeTruthy();
    expect(screen.getByText('of 2,520 kcal planned')).toBeTruthy();
    expect(screen.getByLabelText('Protein, 149 of 150 grams planned')).toBeTruthy();
    expect(screen.getByLabelText('Calories by meal: Breakfast 520')).toBeTruthy();
    expect(screen.getByText('Milk (contains lactose)')).toBeTruthy();
    expect(screen.getByText('Plan different meals')).toBeTruthy();
  });

  it('keeps the planning choices behind a button once there are meals', async () => {
    mock.getMealPlan.mockResolvedValue(PLAN);
    mock.generateMeals.mockResolvedValue({ plan_id: 2, flags: [] });
    await renderScreen(<TodayScreen />);
    await fireEvent.press(await screen.findByText('Plan different meals'));
    await fireEvent.press(screen.getByText('Keep today’s meals'));
    expect(screen.queryByText('Cook with')).toBeNull();
    await fireEvent.press(screen.getByText('Plan different meals'));
    await fireEvent.press(screen.getByText('Any ingredients'));
    expect(mock.generateMeals).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Generate new meals'));
    expect(mock.generateMeals.mock.calls[0][1].source).toBe('any');
    expect(await screen.findByText('Plan different meals')).toBeTruthy();
    expect(screen.queryByText('Cook with')).toBeNull(); // closed again
    expect(screen.getByText('Swaps use any ingredients.')).toBeTruthy();
  });

  it('names every meal and snack, and still shows their numbers when the goal is unsafe', async () => {
    const snack = (position: number) => ({ slot: 'snack' as const, position, recipe: { ...RECIPE, name: `Bite ${position}` } });
    mock.getMealPlan.mockResolvedValue({ ...PLAN, meals: [...PLAN.meals, snack(1), snack(2)] });
    const past = { type: 'lose_fat' as const, goal_weight_kg: 60, goal_date: addDays(PLAN.plan_date, 1) };
    await renderScreen(<TodayScreen />, { ...ACCOUNT, profile: { ...PROFILE, goal: past } });
    expect(await screen.findByText('Snack 2 · 10 min')).toBeTruthy();
    expect(screen.getByLabelText('Calories by meal: Breakfast 520, Snack 1 520, Snack 2 520')).toBeTruthy();
    expect(screen.getByText('Your goal needs an update')).toBeTruthy();
    expect(screen.getByText('kcal planned')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Swap/ })).toBeNull();
  });

  it('keeps today’s meals when planning different ones fails', async () => {
    mock.getMealPlan.mockResolvedValue(PLAN);
    mock.generateMeals.mockRejectedValue(new api.ApiError('rate_limited', 'You’ve reached today’s limit.'));
    await renderScreen(<TodayScreen />);
    await fireEvent.press(await screen.findByText('Plan different meals'));
    await fireEvent.press(screen.getByText('Generate new meals'));
    expect(await screen.findByText('You’ve reached today’s limit.')).toBeTruthy();
    expect(screen.getByText('Banana porridge')).toBeTruthy();
  });

  it('says what to add when the pantry can’t reach the target', async () => {
    const message = 'Your pantry can’t reach today’s targets. Add a source of healthy fat, such as olive oil.';
    const flags = [{ name: 'milk', reason: 'excluded' as const, detail: 'contains lactose' }];
    mock.generateMeals.mockRejectedValue(new api.ApiError('pantry_short', message, [], flags));
    await renderScreen(<TodayScreen />);
    await fireEvent.press(await screen.findByText('Generate today’s meals'));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByText('Milk (contains lactose)')).toBeTruthy();
    await fireEvent.press(screen.getByText('Add food to your pantry'));
    expect(router.navigate).toHaveBeenCalledWith('/pantry');
  });

  it('sends you to the pantry first when it is empty', async () => {
    mock.getPantry.mockResolvedValue([]);
    await renderScreen(<TodayScreen />);
    await fireEvent.press(await screen.findByText('Add food to your pantry'));
    expect(router.navigate).toHaveBeenCalledWith('/pantry');
    expect(screen.queryByText('Generate today’s meals')).toBeNull();
  });

  it('shows the meals when the connection dropped but the plan was saved', async () => {
    mock.generateMeals.mockImplementation(async () => {
      mock.getMealPlan.mockResolvedValue(PLAN);
      throw new api.ApiError('network', 'Can’t reach EATOFALL.');
    });
    await renderScreen(<TodayScreen />);
    await fireEvent.press(await screen.findByText('Generate today’s meals'));
    expect(await screen.findByText('Banana porridge')).toBeTruthy();
    expect(screen.queryByText('Can’t reach EATOFALL.')).toBeNull();
    expect(mock.generateMeals).toHaveBeenCalledTimes(1);
  });

  it('keeps today’s meals readable with no internet', async () => {
    mock.getMealPlan.mockResolvedValueOnce(PLAN);
    const online = await renderScreen(<TodayScreen />);
    await screen.findByText('Banana porridge');
    await online.unmount();

    const offline = new api.ApiError('network', 'Can’t reach EATOFALL.');
    mock.getMealPlan.mockRejectedValue(offline);
    mock.getPantry.mockRejectedValue(offline);
    mock.getRecipe.mockRejectedValue(offline);
    const today = await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Banana porridge')).toBeTruthy();
    expect(await screen.findByText(/You’re offline. These are the meals saved on this phone/)).toBeTruthy();
    await today.unmount();

    await renderScreen(<RecipeScreen recipeId={RECIPE.recipe_id} />);
    expect(await screen.findByText('Simmer the oats')).toBeTruthy();
  });

  it('never shows an old day’s meals, or another user’s, from the phone', async () => {
    mock.getMealPlan.mockRejectedValue(new api.ApiError('network', 'Can’t reach EATOFALL.'));
    await AsyncStorage.setItem(
      'eatofall.plan.v1',
      JSON.stringify({ userId: 'user-1', plan: { ...PLAN, plan_date: '2020-01-01' } }),
    );
    const first = await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Can’t reach EATOFALL.')).toBeTruthy();
    expect(screen.queryByText('Banana porridge')).toBeNull();
    await first.unmount();

    await AsyncStorage.setItem('eatofall.plan.v1', JSON.stringify({ userId: 'user-2', plan: PLAN }));
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Can’t reach EATOFALL.')).toBeTruthy();
    expect(screen.queryByText('Banana porridge')).toBeNull();
  });

  it('swaps one meal and keeps the others', async () => {
    const LUNCH = { ...RECIPE, recipe_id: 8, name: 'Chicken rice bowl' };
    const plan = { ...PLAN, meals: [...PLAN.meals, { slot: 'lunch' as const, position: 1, recipe: LUNCH }] };
    mock.getMealPlan.mockResolvedValue(plan);
    mock.generateMeals.mockImplementation(async () => {
      const lunch = { slot: 'lunch' as const, position: 1, recipe: { ...LUNCH, recipe_id: 9, name: 'Tuna salad' } };
      mock.getMealPlan.mockResolvedValue({ ...plan, plan_id: 2, meals: [PLAN.meals[0], lunch] });
      return { plan_id: 2, flags: [] };
    });
    await renderScreen(<TodayScreen />);
    await screen.findByText('Chicken rice bowl');
    await fireEvent.press(screen.getByRole('button', { name: 'Swap lunch' }));
    expect(mock.generateMeals).toHaveBeenCalledWith(
      PLAN.plan_date,
      { source: 'pantry', ideas: '', batch_friendly: false },
      { plan_id: 1, slot: 'lunch', position: 1 },
    );
    expect(await screen.findByText('Tuna salad')).toBeTruthy();
    expect(screen.queryByText('Chicken rice bowl')).toBeNull();
    expect(screen.getByText('Banana porridge')).toBeTruthy();
  });

  it('keeps the meal and says why when it can’t be swapped', async () => {
    const message = 'Today’s other meals leave no room for a different breakfast within your targets.';
    mock.getMealPlan.mockResolvedValue(PLAN);
    mock.generateMeals.mockRejectedValue(new api.ApiError('no_room', message));
    await renderScreen(<TodayScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Swap breakfast' }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByText('Banana porridge')).toBeTruthy();
  });

  it('plans from the pantry unless told otherwise', async () => {
    mock.generateMeals.mockResolvedValue({ plan_id: 1, flags: [] });
    await renderScreen(<TodayScreen />);
    await fireEvent.press(await screen.findByText('Generate today’s meals'));
    expect(mock.generateMeals).toHaveBeenCalledWith(PLAN.plan_date, { source: 'pantry', ideas: '', batch_friendly: false }, undefined);
  });

  it('plans with any ingredients and your ideas, even with an empty pantry', async () => {
    mock.getPantry.mockResolvedValue([]);
    mock.generateMeals.mockResolvedValue({ plan_id: 1, flags: [] });
    await renderScreen(<TodayScreen />);
    await fireEvent.press(await screen.findByText('Any ingredients'));
    await fireEvent.changeText(screen.getByLabelText('What do you feel like? (optional)'), ' tacos for dinner ');
    await fireEvent.press(screen.getByText('Generate today’s meals'));
    expect(mock.generateMeals).toHaveBeenCalledWith(PLAN.plan_date, { source: 'any', ideas: 'tacos for dinner', batch_friendly: false }, undefined);
  });

  it('offers maintenance when the goal weight is reached', async () => {
    const goal = { type: 'lose_fat' as const, goal_weight_kg: 80, goal_date: '2999-01-01' };
    const profile = { ...PROFILE, goal, custom_macros: null };
    mock.saveProfile.mockResolvedValue(ACCOUNT);
    await renderScreen(<TodayScreen />, { ...ACCOUNT, profile });
    expect(await screen.findByText('You’ve reached your goal weight')).toBeTruthy();
    expect(screen.queryByText('Generate today’s meals')).toBeNull();
    await fireEvent.press(screen.getByText('Switch to Maintenance'));
    expect(mock.saveProfile).toHaveBeenCalledWith({ ...profile, goal: { type: 'maintenance' } }, PLAN.plan_date);
    expect(await screen.findByText('2,520')).toBeTruthy(); // the new target
  });

  it('offers maintenance or a new goal when the date has passed', async () => {
    const goal = { type: 'lose_fat' as const, goal_weight_kg: 75, goal_date: '2020-01-01' };
    mock.saveProfile.mockRejectedValue(new api.ApiError('network', 'Can’t reach EATOFALL.'));
    await renderScreen(<TodayScreen />, { ...ACCOUNT, profile: { ...PROFILE, goal } });
    expect(await screen.findByText('Your goal date has passed')).toBeTruthy();
    await fireEvent.press(screen.getByText('Switch to Maintenance'));
    expect(await screen.findByText('Can’t reach EATOFALL.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Set a new goal'));
    expect(router.push).toHaveBeenCalledWith('/profile');
  });

  it('blocks generating when the goal is no longer safe', async () => {
    const past = { type: 'lose_fat' as const, goal_weight_kg: 60, goal_date: addDays(PLAN.plan_date, 1) };
    await renderScreen(<TodayScreen />, { ...ACCOUNT, profile: { ...PROFILE, goal: past } });
    expect(await screen.findByText('Your goal needs an update')).toBeTruthy();
    await fireEvent.press(await screen.findByText('Generate today’s meals'));
    expect(mock.generateMeals).not.toHaveBeenCalled();
  });
});

describe('Pantry', () => {
  it('searches as you type and adds the food you tap', async () => {
    mock.searchFoods.mockResolvedValue([
      { food_id: 1, name: 'rolled oats', food_name: 'Oats, rolled, uncooked', packaged: false, kcal_per_100g: 374 },
      { food_id: 9, name: 'oat bran', food_name: 'Oats, bran', packaged: false, kcal_per_100g: 350 },
      { food_id: 20, name: 'Oat Milk (Testbrand)', food_name: 'Oat Milk (Testbrand)', packaged: true, kcal_per_100g: 46.4 },
    ]);
    mock.addPantryItem.mockResolvedValue([OATS, { ...OATS, pantry_item_id: 2, food_id: 9, name: 'oat bran' }]);
    await renderScreen(<PantryScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Add food'), 'oat');
    expect(await screen.findByLabelText('rolled oats, already in your pantry')).toBeTruthy();
    expect(screen.getByText('Packaged, 46 kcal per 100 g')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Add oat bran'));
    expect(mock.addPantryItem).toHaveBeenCalledWith(9, 'oat bran');
    expect(await screen.findByLabelText('Remove oat bran')).toBeTruthy();
    expect(screen.getByLabelText('Add food').props.value).toBe('');
  });

  it('opens the barcode scanner', async () => {
    await renderScreen(<PantryScreen />);
    await fireEvent.press(await screen.findByText('Scan a barcode'));
    expect(router.push).toHaveBeenCalledWith('/scan');
  });

  it('removes an item', async () => {
    mock.removePantryItem.mockResolvedValue([]);
    await renderScreen(<PantryScreen />);
    await fireEvent.press(await screen.findByLabelText('Remove rolled oats'));
    expect(mock.removePantryItem).toHaveBeenCalledWith(1);
    expect(await screen.findByText(/Nothing here yet/)).toBeTruthy();
  });

  it('says when nothing matches', async () => {
    mock.searchFoods.mockResolvedValue([]);
    await renderScreen(<PantryScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Add food'), 'zzz');
    expect(await screen.findByText(/No match for “zzz”/)).toBeTruthy();
  });
});

describe('Recipe', () => {
  it('scales ingredients with the servings, but not the nutrition', async () => {
    mock.getRecipe.mockResolvedValue(RECIPE);
    await renderScreen(<RecipeScreen recipeId={7} />);
    expect(await screen.findByLabelText('Rolled oats, 80 g')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('More servings'));
    expect(screen.getByText('2 servings')).toBeTruthy();
    expect(screen.getByText('160 g')).toBeTruthy();
    expect(screen.getByText('520')).toBeTruthy();
  });

  it('likes without changing the saved mark', async () => {
    mock.getRecipe.mockResolvedValue({ ...RECIPE, saved: true });
    mock.markRecipe.mockResolvedValue({ ...RECIPE, saved: true, liked: true });
    await renderScreen(<RecipeScreen recipeId={7} />);
    await fireEvent.press(await screen.findByLabelText('Like'));
    expect(mock.markRecipe).toHaveBeenCalledWith(7, { liked: true, saved: true });
    expect(await screen.findByLabelText('Unlike')).toBeTruthy();
  });
});

describe('Saved recipes', () => {
  it('opens a recipe', async () => {
    mock.getSavedRecipes.mockResolvedValue([RECIPE]);
    await render(<SavedScreen />);
    await fireEvent.press(await screen.findByText('Banana porridge'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/recipe/[id]', params: { id: '7' } });
  });
});

describe('Settings', () => {
  it('puts the old choice back when saving fails', async () => {
    mock.saveSettings.mockRejectedValue(new api.ApiError('network', 'offline'));
    await renderScreen(<SettingsScreen />);
    const imperial = () => screen.getByRole('radio', { name: 'Imperial (lb, ft)' }).props.accessibilityState.checked;
    await fireEvent.press(await screen.findByText('Imperial (lb, ft)'));
    expect(mock.saveSettings).toHaveBeenCalledWith({ units: 'imperial' });
    expect(await screen.findByText('offline')).toBeTruthy();
    expect(imperial()).toBe(false);
  });

  it('remembers the theme on this phone', async () => {
    await renderScreen(<SettingsScreen />);
    await fireEvent.press(await screen.findByText('Dark'));
    expect(await AsyncStorage.getItem('eatofall.theme.v1')).toBe('dark');
  });

  it('forgets the account when signing out', async () => {
    mock.signOut.mockResolvedValue();
    await renderScreen(<SettingsScreen />);
    await fireEvent.press(await screen.findByText('Sign out'));
    await waitFor(() => expect(mock.signOut).toHaveBeenCalled());
    expect(await AsyncStorage.getItem('eatofall.account.v1')).toBeNull();
  });
});

describe('Food preferences', () => {
  beforeEach(() => {
    mock.checkExclusion.mockResolvedValue({ matches: true, suggestions: [] });
  });

  it('warns about a typo and adds the right spelling instead', async () => {
    mock.checkExclusion.mockResolvedValue({ matches: false, suggestions: ['mushroom'] });
    mock.savePreferences.mockResolvedValue(ACCOUNT);
    await renderScreen(<PreferencesScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Single foods'), 'mushrom');
    await fireEvent.press(screen.getByText('Add'));
    expect(await screen.findByText(/No food is called “mushrom”/)).toBeTruthy();
    expect(screen.queryByLabelText('Stop leaving out mushrom')).toBeNull();
    await fireEvent.press(screen.getByText('Mushroom'));
    expect(screen.getByLabelText('Stop leaving out mushroom')).toBeTruthy();
    expect(screen.queryByText(/No food is called/)).toBeNull();
  });

  it('doesn’t save a typed typo without a word, but lets you insist', async () => {
    mock.checkExclusion.mockResolvedValue({ matches: false, suggestions: [] });
    mock.savePreferences.mockResolvedValue(ACCOUNT);
    await renderScreen(<PreferencesScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Single foods'), 'carrageenan');
    await fireEvent.press(screen.getByText('Save preferences'));
    expect(await screen.findByText(/No food is called “carrageenan”/)).toBeTruthy();
    expect(mock.savePreferences).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Add “carrageenan” anyway'));
    await fireEvent.press(screen.getByText('Save preferences'));
    expect(mock.savePreferences.mock.calls[0][0].exclude_food).toEqual(['carrageenan']);
  });

  it('turns a typed food group into the group', async () => {
    mock.savePreferences.mockResolvedValue(ACCOUNT);
    await renderScreen(<PreferencesScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Single foods'), 'dairy');
    await fireEvent.press(screen.getByText('Add'));
    await fireEvent.press(await screen.findByText('Leave out the dairy group'));
    await fireEvent.press(screen.getByText('Save preferences'));
    expect(mock.savePreferences.mock.calls[0][0]).toMatchObject({ exclude_group: ['dairy'], exclude_food: [] });
  });

  it('saves groups, cuisines and a food that was typed but not added', async () => {
    mock.savePreferences.mockResolvedValue(ACCOUNT);
    await renderScreen(<PreferencesScreen />);
    await fireEvent.press(await screen.findByLabelText('Food groups: Lactose'));
    await fireEvent.press(screen.getByLabelText('Have more often: Thai'));
    await fireEvent.changeText(screen.getByLabelText('Single foods'), 'Mushroom');
    await fireEvent.press(screen.getByText('Save preferences'));
    expect(mock.savePreferences).toHaveBeenCalledWith({
      cuisine_like: ['Thai'],
      cuisine_dislike: [],
      exclude_food: ['mushroom'],
      exclude_group: ['lactose'],
    });
    expect(router.back).toHaveBeenCalled();
  });
});

describe('Weight log', () => {
  const goal = { type: 'lose_fat' as const, goal_weight_kg: 75, goal_date: addDays(PLAN.plan_date, 120) };
  const LOSING = { ...ACCOUNT, profile: { ...PROFILE, goal, custom_macros: null } };
  const at = (weight_kg: number) => ({ ...LOSING, profile: { ...LOSING.profile, weight_kg } });
  const EARLIER = { logged_on: addDays(PLAN.plan_date, -7), weight_kg: 80 };

  async function weighIn(typed: string, weight_kg: number) {
    mock.getWeights.mockResolvedValue([EARLIER]);
    mock.logWeight.mockResolvedValue({
      account: at(weight_kg),
      weights: [{ logged_on: PLAN.plan_date, weight_kg }, EARLIER],
    });
    await renderScreen(<WeightScreen />, LOSING);
    await fireEvent.changeText(await screen.findByLabelText('Weight in kg'), typed);
    await fireEvent.press(screen.getByText('Save weight'));
  }

  it('saves a weigh-in, and shows the new target and the change', async () => {
    await weighIn('79.5', 79.5);
    expect(mock.logWeight).toHaveBeenCalledWith(79.5, PLAN.plan_date);
    expect(await screen.findByText(/^Saved\. Your daily target is [\d,]+ kcal\.$/)).toBeTruthy();
    expect(screen.getByText('79.5 kg')).toBeTruthy();
    expect(screen.getByText('Down 0.5 kg')).toBeTruthy();
  });

  it('saves a weigh-in that makes the goal date unsafe, and says meals have to wait', async () => {
    await weighIn('95', 95);
    expect(await screen.findByText('Saved.')).toBeTruthy();
    expect(screen.getByText('95.0 kg')).toBeTruthy();
    expect(screen.getByText(/Meals can’t be planned until it’s safe again\. .*The earliest safe date is/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Change my goal'));
    expect(router.push).toHaveBeenCalledWith('/profile');
  });

  it('offers maintenance when the weigh-in reaches the goal', async () => {
    await weighIn('74.9', 74.9);
    expect(await screen.findByText('You’ve reached your goal weight')).toBeTruthy();
    expect(screen.getByText('Switch to Maintenance')).toBeTruthy();
  });

  it('refuses a typing mistake without sending it', async () => {
    await weighIn('8', 8);
    expect(await screen.findByText('Enter your weight in kg, such as 80.5.')).toBeTruthy();
    expect(mock.logWeight).not.toHaveBeenCalled();
  });
});

describe('Batch cooking', () => {
  const day = (n: number) => addDays(PLAN.plan_date, n);
  const CURRY = { ...RECIPE, name: 'Chickpea curry', ingredients: [{ ...RECIPE.ingredients[0], name: 'chickpeas', food_name: 'Chickpea' }] };
  const BATCH: api.Batch = {
    batch_id: 3,
    cooked_on: day(-1),
    recipe: CURRY,
    portions: [
      { eat_on: day(0), slot: 'lunch', position: 1 },
      { eat_on: day(5), slot: 'lunch', position: 1 },
    ],
  };
  const chip = (n: number, slot: string) => ({ name: `${longDate(day(n))}: ${slot}` });

  it('sets portions aside, and says which to freeze', async () => {
    mock.getRecipe.mockResolvedValue(CURRY);
    mock.createBatch.mockResolvedValue([BATCH]);
    await renderScreen(<BatchCookScreen recipeId={7} />);
    expect(await screen.findByText('Choose at least one meal.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('checkbox', chip(1, 'Lunch')));
    expect(screen.getByText('1 portion')).toBeTruthy();
    expect(screen.queryByText(/Freeze/)).toBeNull();
    await fireEvent.press(screen.getByRole('checkbox', chip(4, 'Dinner')));
    expect(screen.getByText(`Cooked food keeps for 3 days in the fridge. Freeze this portion on the day you cook: ${longDate(day(4))}, dinner.`)).toBeTruthy();
    await fireEvent.press(screen.getByText('Save batch'));
    expect(mock.createBatch).toHaveBeenCalledWith(7, PLAN.plan_date, [
      { eat_on: day(1), slot: 'lunch' },
      { eat_on: day(4), slot: 'dinner' },
    ]);
    expect(router.replace).toHaveBeenCalledWith('/batches');
  });

  it('doesn’t offer a meal that already has a portion', async () => {
    mock.getRecipe.mockResolvedValue(CURRY);
    mock.getBatches.mockResolvedValue([BATCH]);
    await renderScreen(<BatchCookScreen recipeId={7} />);
    expect(await screen.findByRole('checkbox', chip(0, 'Dinner'))).toBeTruthy();
    expect(screen.queryByRole('checkbox', chip(0, 'Lunch'))).toBeNull();
    expect(screen.getAllByText('Lunch already has a batch portion.')).toHaveLength(2);
  });

  it('lists batches, and asks before removing one', async () => {
    mock.getBatches.mockResolvedValue([BATCH]);
    mock.deleteBatch.mockResolvedValue(null);
    await renderScreen(<BatchesScreen />);
    expect(await screen.findByText('Chickpea curry')).toBeTruthy();
    expect(screen.getByText(`${longDate(day(5))}, lunch`)).toBeTruthy();
    expect(screen.getByText('Freeze this one')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Remove the Chickpea curry batch' }));
    expect(mock.deleteBatch).not.toHaveBeenCalled();
    mock.getBatches.mockResolvedValue([]);
    await fireEvent.press(screen.getByText('Yes, remove it'));
    expect(mock.deleteBatch).toHaveBeenCalledWith(3);
    expect(await screen.findByText(/Nothing set aside/)).toBeTruthy();
  });

  it('shows today’s portions before the day is planned, and locks them after', async () => {
    mock.getBatches.mockResolvedValue([BATCH]);
    const first = await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Batch portions for today')).toBeTruthy();
    await first.unmount();

    const batch = { batch_id: 3, cooked_on: day(-1) };
    mock.getMealPlan.mockResolvedValue({
      ...PLAN,
      meals: [...PLAN.meals, { slot: 'lunch', position: 1, recipe: CURRY, batch }],
    });
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText(/^Batch portion, cooked/)).toBeTruthy();
    expect(screen.queryByText('Batch portions for today')).toBeNull();
    expect(screen.getByRole('button', { name: 'Swap breakfast' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Swap lunch' })).toBeNull();
  });

  it('asks for batch-friendly recipes', async () => {
    mock.generateMeals.mockResolvedValue({ plan_id: 1, flags: [] });
    await renderScreen(<TodayScreen />);
    await fireEvent.press(await screen.findByText('Batch-friendly'));
    await fireEvent.press(screen.getByText('Generate today’s meals'));
    expect(mock.generateMeals.mock.calls[0][1].batch_friendly).toBe(true);
  });
});

describe('cooking', () => {
  const tick = (name: string) => fireEvent.press(screen.getByRole('checkbox', { name }));
  const ticked = (name: string) => screen.getByRole('checkbox', { name }).props.accessibilityState.checked;

  beforeEach(() => {
    mock.getRecipe.mockResolvedValue(RECIPE);
  });

  /** Opens the recipe and taps Start cooking, which saves where you're up to. */
  async function startCooking() {
    const recipe = await renderScreen(<RecipeScreen recipeId={7} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Start cooking' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/cook/[id]', params: { id: '7' } });
    await recipe.unmount();
  }

  it('ticks ingredients off and remembers them, without touching the pantry', async () => {
    const first = await renderScreen(<RecipeScreen recipeId={7} />);
    expect(await screen.findByText('0 of 2 ready')).toBeTruthy();
    expect(screen.getByText('2 ingredients aren’t ticked yet.')).toBeTruthy();
    await tick('Rolled oats, 80 g');
    expect(ticked('Rolled oats, 80 g')).toBe(true);
    expect(screen.getByText('1 of 2 ready')).toBeTruthy();
    await first.unmount();

    await renderScreen(<RecipeScreen recipeId={7} />);
    expect(await screen.findByText('1 of 2 ready')).toBeTruthy();
    await tick('Banana, 100 g');
    expect(screen.getByText('All 2 ready')).toBeTruthy();
    expect(screen.queryByText(/ticked yet/)).toBeNull();
    expect(mock.addPantryItem).not.toHaveBeenCalled();
    expect(mock.removePantryItem).not.toHaveBeenCalled();
  });

  it('keeps ticks for one user only', async () => {
    const all = { userId: 'user-2', recipes: { 7: { have: [1], session: null, changed_at: 1 } } };
    await AsyncStorage.setItem('eatofall.cooking.v1', JSON.stringify(all));
    await renderScreen(<RecipeScreen recipeId={7} />);
    expect(await screen.findByText('0 of 2 ready')).toBeTruthy();
  });

  it('goes through the steps with the amounts for each', async () => {
    await startCooking();
    await renderScreen(<CookScreen recipeId={7} />);
    expect(await screen.findByText('Simmer the oats')).toBeTruthy();
    expect(screen.getByText('For this step')).toBeTruthy();
    expect(screen.getByText('80 g')).toBeTruthy();
    expect(screen.queryByText('Banana')).toBeNull();
    await fireEvent.press(screen.getByText('Next step'));
    expect(screen.getByText('Top with banana')).toBeTruthy();
    expect(screen.getByText('100 g')).toBeTruthy();
    await fireEvent.press(screen.getByText('Back'));
    expect(screen.getByText('Simmer the oats')).toBeTruthy();
    expect(useKeepAwake).toHaveBeenCalled();
  });

  it('hides the ingredients box when a step names none', async () => {
    mock.getRecipe.mockResolvedValue({ ...RECIPE, steps: ['Preheat the oven', 'Serve'] });
    await startCooking();
    await renderScreen(<CookScreen recipeId={7} />);
    expect(await screen.findByText('Preheat the oven')).toBeTruthy();
    expect(screen.queryByText('For this step')).toBeNull();
  });

  it('jumps to a step from the full list', async () => {
    await startCooking();
    await renderScreen(<CookScreen recipeId={7} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Step 1 of 2. See all steps' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Step 2. Top with banana' }));
    expect(screen.getByText('Finish cooking')).toBeTruthy();
    expect(screen.queryByText('Simmer the oats')).toBeNull();
  });

  it('resumes at the same step and servings, with no internet, and can start again', async () => {
    await startCooking();
    const cook = await renderScreen(<CookScreen recipeId={7} />);
    await fireEvent.press(await screen.findByText('Next step'));
    await cook.unmount();

    mock.getRecipe.mockRejectedValue(new api.ApiError('network', 'Can’t reach EATOFALL.'));
    const recipe = await renderScreen(<RecipeScreen recipeId={7} />);
    await fireEvent.press(await screen.findByLabelText('More servings'));
    await fireEvent.press(screen.getByRole('button', { name: 'Resume cooking, step 2' }));
    await recipe.unmount();
    const again = await renderScreen(<CookScreen recipeId={7} />);
    expect(await screen.findByText('Top with banana')).toBeTruthy();
    expect(screen.getByText('200 g')).toBeTruthy();
    await again.unmount();

    const reset = await renderScreen(<RecipeScreen recipeId={7} />);
    await fireEvent.press(await screen.findByText('Start again from step 1'));
    await reset.unmount();
    await renderScreen(<CookScreen recipeId={7} />);
    expect(await screen.findByText('Simmer the oats')).toBeTruthy();
  });

  it('uses the servings it is opened with, not those of an old cook', async () => {
    await startCooking();
    await renderScreen(<RecipeScreen recipeId={7} initialServings={4} />);
    expect(await screen.findByText('4 servings')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Resume cooking, step 1' }));
    await renderScreen(<CookScreen recipeId={7} />);
    expect(await screen.findByText('320 g')).toBeTruthy();
  });

  it('clears the ticks and the step when you finish', async () => {
    const recipe = await renderScreen(<RecipeScreen recipeId={7} />);
    await screen.findByText('0 of 2 ready');
    await tick('Rolled oats, 80 g');
    await recipe.unmount();
    await startCooking();
    const cook = await renderScreen(<CookScreen recipeId={7} />);
    await fireEvent.press(await screen.findByText('Next step'));
    await fireEvent.press(screen.getByText('Finish cooking')); // a double tap on Next
    expect(router.dismissAll).not.toHaveBeenCalled();
    const later = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000);
    await fireEvent.press(screen.getByText('Finish cooking'));
    later.mockRestore();
    expect(router.dismissAll).toHaveBeenCalled();
    await cook.unmount();

    await renderScreen(<RecipeScreen recipeId={7} />);
    expect(await screen.findByText('0 of 2 ready')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start cooking' })).toBeTruthy();
  });
});
