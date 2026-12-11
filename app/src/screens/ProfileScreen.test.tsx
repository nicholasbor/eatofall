// Screen tests render ProfileScreen in memory (no phone needed) and press
// things the way a user would, using React Native Testing Library.

import { describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ProfileScreen } from './ProfileScreen';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// Icons and font files aren't needed to test behaviour.
jest.mock('@expo/vector-icons/Ionicons', () => {
  const Icon = () => null;
  Icon.glyphMap = {};
  return Icon;
});
jest.mock('../theme/fonts', () => ({ fontAssets: {} }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

/** A date `days` from now, as DD/MM/YYYY. */
function inDays(days: number): string {
  const d = new Date(Date.now() + days * 86_400_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

async function fillIn(goalWeight: string, goalDate: string) {
  await screen.findByText('Your profile');
  await fireEvent.press(screen.getByText('Male'));
  await fireEvent.changeText(screen.getByLabelText('Date of birth'), '01/01/1990');
  await fireEvent.changeText(screen.getByLabelText('Height in cm'), '180');
  await fireEvent.changeText(screen.getByLabelText('Current weight in kg'), '80');
  await fireEvent.press(screen.getByText('Moderately active'));
  await fireEvent.press(screen.getByText('Lose fat'));
  await fireEvent.changeText(screen.getByLabelText('Goal weight in kg'), goalWeight);
  await fireEvent.changeText(screen.getByLabelText('Goal date'), goalDate);
}

describe('ProfileScreen', () => {
  it('asks for the missing fields first', async () => {
    await render(<ProfileScreen />);
    expect(await screen.findByText(/To see your target, fill in: sex/)).toBeTruthy();
  });

  it('blocks a goal date that is too soon and offers a safe one', async () => {
    await render(<ProfileScreen />);
    // 20 kg in 30 days needs far more than the safe deficit allows
    await fillIn('60', inDays(30));
    expect(screen.getByText('This goal can’t be saved yet')).toBeTruthy();
    const suggestion = screen.getByText(/Use the earliest safe date/);
    await fireEvent.press(suggestion);
    expect(screen.getByText('Daily target')).toBeTruthy();
  });

  it('blocks a goal weight under BMI 18.5', async () => {
    await render(<ProfileScreen />);
    await fillIn('55', '01/01/2099');
    expect(screen.getByText(/below a healthy weight for your height/)).toBeTruthy();
  });

  it('shows the target and saves the profile in metric', async () => {
    await render(<ProfileScreen />);
    await fillIn('75', '01/01/2099');
    expect(screen.getByText('Daily target')).toBeTruthy();
    await fireEvent.press(screen.getByText('Save profile'));
    expect(await screen.findByText('Saved')).toBeTruthy();
    const saved = JSON.parse((await AsyncStorage.getItem('eatofall.profile.v1')) as string);
    expect(saved).toMatchObject({ sex: 'male', height_cm: 180, weight_kg: 80, birth_date: '1990-01-01' });
  });

  it('adds the slashes in a date as you type', async () => {
    await render(<ProfileScreen />);
    await screen.findByText('Your profile');
    await fireEvent.changeText(screen.getByLabelText('Date of birth'), '01011990');
    expect(screen.getByDisplayValue('01/01/1990')).toBeTruthy();
  });

  it('switches units when you tap kg', async () => {
    await render(<ProfileScreen />);
    await fillIn('75', '01/01/2099');
    await fireEvent.press(screen.getAllByLabelText('Switch to pounds, feet and inches')[0]);
    expect(screen.getByLabelText('Current weight in lb').props.value).toBe('176.4');
    expect(screen.getByLabelText('Height in ft').props.value).toBe('5');
    await fireEvent.press(screen.getAllByLabelText('Switch to centimetres and kilograms')[0]);
    expect(screen.getByLabelText('Current weight in kg')).toBeTruthy();
  });

  it('lets you set your own target, but only inside the safe range', async () => {
    await render(<ProfileScreen />);
    await fillIn('75', '01/01/2099');
    await fireEvent.press(screen.getByText('Set my own'));
    // Too low for this body: blocked, and Save is disabled
    await fireEvent.changeText(screen.getByLabelText('Calories in kcal'), '1500');
    expect(screen.getByText(/Your own target needs to be between/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save profile' }).props.accessibilityState).toMatchObject({ disabled: true });
    // Back inside the range: carbs refill, and it saves
    await fireEvent.changeText(screen.getByLabelText('Calories in kcal'), '2600');
    expect(screen.queryByText(/Your own target needs to be between/)).toBeNull();
    await fireEvent.press(screen.getByText('Save profile'));
    expect(await screen.findByText('Saved')).toBeTruthy();
    const saved = JSON.parse((await AsyncStorage.getItem('eatofall.profile.v1')) as string);
    expect(saved.custom.target_kcal).toBe(2600);
  });

  it('cycles the theme from the small toggle and remembers it', async () => {
    await render(<ProfileScreen />);
    await screen.findByLabelText('Theme: Match phone. Tap to change.');
    await fireEvent.press(screen.getByLabelText('Theme: Match phone. Tap to change.'));
    expect(screen.getByLabelText('Theme: Light. Tap to change.')).toBeTruthy();
    expect(await AsyncStorage.getItem('eatofall.theme.v1')).toBe('light');
  });
});
