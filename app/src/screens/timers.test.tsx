// Cooking timers on the cooking screen, with a fake clock and fake alarms.

import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Alert, Text } from 'react-native';

import type { Recipe } from '../api';
import { NOT_STARTED } from '../logic/cooking';
import { MINUTE } from '../logic/timers';
import { useAccountState } from '../state/AccountContext';
import { loadCooking, saveCooking } from '../storage/cookingStorage';
import { RECIPE, renderScreen } from '../testing/renderScreen';
import { CookScreen } from './CookScreen';

jest.mock('../api');
const alarms = jest.mocked(Notifications);

const SALMON: Recipe = {
  ...RECIPE,
  name: 'Baked salmon',
  ingredients: [
    { name: 'salmon', food_id: 1, food_name: 'Salmon', grams: 190 },
    { name: 'broccoli', food_id: 2, food_name: 'Broccoli', grams: 120 },
  ],
  steps: ['Bake the salmon for 12 to 15 minutes.', 'Steam the broccoli for 4 minutes.', 'Serve.'],
};
const RICE: Recipe = {
  ...RECIPE,
  recipe_id: 8,
  name: 'Plain rice',
  ingredients: [{ name: 'rice', food_id: 3, food_name: 'Rice', grams: 80 }],
  steps: ['Rinse the rice.', 'Simmer the rice for 10 minutes.'],
};

let now = 0;
beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  alarms.getPermissionsAsync.mockResolvedValue({ granted: true } as never);
  now = 1_800_000_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  await saveCooking('user-1', 7, { ...NOT_STARTED, session: { recipe: SALMON, servings: 1, step: 0 } });
});
afterEach(() => {
  jest.spyOn(Date, 'now').mockRestore();
});

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const pass = (minutes: number) => {
  now += minutes * MINUTE;
};
/** Taps in the first moment of "Time's up" are ignored, so wait it out. */
const settle = () => {
  now += 1000;
};
const scheduled = () => alarms.scheduleNotificationAsync.mock.calls.map(([request]) => (request.trigger as { date: number }).date);

async function cook(recipeId = 7) {
  const view = await renderScreen(<CookScreen recipeId={recipeId} />);
  await screen.findByText(/^Step \d of/);
  return view;
}

describe('cooking timers', () => {
  it('starts only when tapped, at the lower time, and sets an alarm for its end', async () => {
    await cook();
    expect(screen.getByText('The step says 12 to 15 min. You can add time when it ends.')).toBeTruthy();
    expect(screen.queryByText('12:00')).toBeNull();
    await press('Start 12 min timer');
    await press('Start another 12 min timer'); // a double tap
    expect(await screen.findAllByText('12:00')).toHaveLength(1);
    await waitFor(() => expect(scheduled()).toEqual([now + 12 * MINUTE]));
  });

  it('keeps timers going across steps, soonest first, and a tap goes back to the step', async () => {
    await cook();
    await press('Start 12 min timer');
    await press('Next step');
    pass(1);
    await press('Start 4 min timer');
    await press('Next step');
    expect(screen.getByText('Serve.')).toBeTruthy();
    expect(screen.queryByText(/^Start/)).toBeNull();
    const names = screen.getAllByText(/, step \d$/).map((node) => node.props.children.replace('\u00a0', ' '));
    expect(names).toEqual(['Broccoli, step 2', 'Salmon, step 1']);
    await press(/^Salmon, step 1, Baked salmon/);
    expect(await screen.findByText('Bake the salmon for 12 to 15 minutes.')).toBeTruthy();
  });

  it('shows timers from another recipe, and opens it', async () => {
    await saveCooking('user-1', 8, { ...NOT_STARTED, session: { recipe: RICE, servings: 2, step: 1 } });
    const rice = await cook(8);
    await press('Start 10 min timer');
    await rice.unmount();
    await saveCooking('user-1', 8, null); // finished, with the timer kept

    await cook();
    expect(await screen.findByText('Rice, step 2')).toBeTruthy();
    expect(screen.getByText('Plain rice')).toBeTruthy();
    await press(/^Rice, step 2, Plain rice/);
    await waitFor(() => expect(router.push).toHaveBeenCalledWith({ pathname: '/cook/[id]', params: { id: '8' } }));
    expect((await loadCooking('user-1', 8)).session).toMatchObject({ step: 1, servings: 2 });
  });

  it('pauses, resumes, adds time and cancels', async () => {
    await cook();
    await press('Start 12 min timer');
    await waitFor(() => expect(scheduled()).toHaveLength(1));
    await press('Pause Salmon, step 1');
    pass(30);
    expect(await screen.findByText('Paused')).toBeTruthy();
    expect(screen.getByText('12:00')).toBeTruthy();
    await waitFor(() => expect(alarms.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(2));
    await press('Resume Salmon, step 1');
    await press('Show options for Salmon, step 1');
    await press('Add 3 minutes to Salmon, step 1');
    expect(await screen.findByText('15:00')).toBeTruthy();
    await waitFor(() => expect(scheduled().at(-1)).toBe(now + 15 * MINUTE));
    await press('Cancel Salmon, step 1');
    expect(screen.queryByText('15:00')).toBeNull();
  });

  it('says time’s up, and takes more time from the tap, twice', async () => {
    await cook();
    await press('Start 12 min timer');
    pass(14);
    expect(await screen.findByText('Time’s up')).toBeTruthy();
    settle();
    await press('Add 3 minutes to Salmon, step 1');
    expect(await screen.findByText('3:00')).toBeTruthy();
    expect(screen.queryByText('Time’s up')).toBeNull();
    pass(3);
    expect(await screen.findByText('Time’s up')).toBeTruthy();
    settle();
    await press('Add a custom time to Salmon, step 1');
    await fireEvent.changeText(screen.getByLabelText('Add in minutes'), '0');
    await press('Add time');
    expect(screen.getByText('Type a whole number of minutes, from 1 to 600.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Add in minutes'), '8');
    await press('Add time');
    expect(await screen.findByText('8:00')).toBeTruthy();
    pass(8);
    expect(await screen.findByText('Time’s up')).toBeTruthy();
    settle();
    await press('Done with Salmon, step 1');
    expect(screen.queryByText('Time’s up')).toBeNull();
  });

  it('ignores a tap meant for the screen underneath', async () => {
    await cook();
    await press('Start 12 min timer');
    pass(12);
    await screen.findByText('Time’s up');
    await press('Done with Salmon, step 1');
    expect(screen.getByText('Time’s up')).toBeTruthy();
  });

  it('keeps the rows still while you add time', async () => {
    await cook();
    await press('Start 12 min timer');
    await press('Next step');
    await press('Start 4 min timer');
    const names = () => screen.getAllByText(/, step \d$/).map((node) => node.props.children.replace('\u00a0', ' '));
    await press('Show options for Broccoli, step 2');
    await press('Add 5 minutes to Broccoli, step 2');
    await press('Add 5 minutes to Broccoli, step 2');
    expect(await screen.findByText('14:00')).toBeTruthy();
    expect(names()).toEqual(['Broccoli, step 2', 'Salmon, step 1']);
    await press('Hide options for Broccoli, step 2');
    expect(names()).toEqual(['Salmon, step 1', 'Broccoli, step 2']);
  });

  it('signing out stops every timer and alarm', async () => {
    function SignOut() {
      const { signOut } = useAccountState();
      return <Text onPress={() => void signOut()}>Sign out</Text>;
    }
    await renderScreen(
      <>
        <CookScreen recipeId={7} />
        <SignOut />
      </>,
    );
    await fireEvent.press(await screen.findByRole('button', { name: 'Start 12 min timer' }));
    await fireEvent.press(screen.getByText('Sign out'));
    await waitFor(() => expect(alarms.cancelAllScheduledNotificationsAsync).toHaveBeenCalled());
    await waitFor(async () => expect(await AsyncStorage.getItem('eatofall.timers.v1')).toBeNull());
  });

  it('shows two that end together, and keeps one when the other is done', async () => {
    await cook();
    await press('Start 12 min timer');
    await press('Next step');
    pass(8);
    await press('Start 4 min timer');
    pass(4);
    expect(await screen.findByText('Time’s up')).toBeTruthy();
    settle();
    await press('Done with Salmon, step 1');
    await press('Done with Broccoli, step 2'); // a double tap: it has just moved under the finger
    expect(screen.getByText('Time’s up')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Done with Broccoli, step 2' })).toBeTruthy();
  });

  it('is still right after the app restarts, and sets its alarms again', async () => {
    const first = await cook();
    await press('Start 12 min timer');
    await press('Next step');
    await press('Start 4 min timer');
    await waitFor(() => expect(scheduled()).toHaveLength(2));
    const end = now + 12 * MINUTE;
    await first.unmount();
    alarms.scheduleNotificationAsync.mockClear();
    pass(7);
    await cook();
    expect(await screen.findByText('5:00')).toBeTruthy();
    expect(screen.getByText('Time’s up')).toBeTruthy();
    expect(screen.getByText('The step says 4 min · ended 3 min ago')).toBeTruthy();
    await waitFor(() => expect(scheduled()).toEqual([end]));
  });

  it('asks for permission once; refused, timers still work and it says so', async () => {
    alarms.getPermissionsAsync.mockResolvedValue({ granted: false } as never);
    alarms.requestPermissionsAsync.mockResolvedValue({ granted: false } as never);
    await cook();
    expect(alarms.requestPermissionsAsync).not.toHaveBeenCalled();
    await press('Start 12 min timer');
    expect(await screen.findByText('Notifications are off, so timers only go off while EATOFALL is open.')).toBeTruthy();
    await press('Next step');
    await press('Start 4 min timer');
    await waitFor(() => expect(scheduled()).toHaveLength(2));
    expect(alarms.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    pass(4);
    expect(await screen.findByText('Time’s up')).toBeTruthy();
  });

  it.each([
    ['Keep it', true],
    ['Stop it', false],
  ])('finishing asks about a running timer: “%s”', async (choice, kept) => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await cook();
    await press('Start 12 min timer');
    await press('Next step');
    await press('Next step');
    pass(1);
    await press('Finish cooking');
    expect(router.dismissAll).not.toHaveBeenCalled();
    const [title, , buttons] = alert.mock.calls[0];
    expect(title).toBe('Keep the timer running?');
    await act(async () => buttons!.find((button) => button.text === choice)!.onPress!());
    expect(router.dismissAll).toHaveBeenCalled();
    await waitFor(async () => {
      const saved = JSON.parse((await AsyncStorage.getItem('eatofall.timers.v1'))!);
      expect(saved.timers).toHaveLength(kept ? 1 : 0);
    });
  });
});
