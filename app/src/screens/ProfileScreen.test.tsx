// Screen tests render ProfileScreen in memory (no phone needed) and press
// things the way a user would, using React Native Testing Library.

import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import * as api from '../api';
import { NEW_ACCOUNT, PROFILE, renderScreen } from '../testing/renderScreen';
import { ProfileScreen } from './ProfileScreen';

jest.mock('../api');
const saveProfile = jest.mocked(api.saveProfile);

beforeEach(async () => {
  await AsyncStorage.clear();
  saveProfile.mockReset();
  saveProfile.mockImplementation(async (profile) => ({ ...NEW_ACCOUNT, profile }));
});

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
    await renderScreen(<ProfileScreen />, NEW_ACCOUNT);
    expect(await screen.findByText(/To see your target, fill in: sex/)).toBeTruthy();
  });

  it('blocks a goal date that is too soon and offers a safe one', async () => {
    await renderScreen(<ProfileScreen />, NEW_ACCOUNT);
    // 20 kg in 30 days needs far more than the safe deficit allows
    await fillIn('60', inDays(30));
    expect(screen.getByText('This goal can’t be saved yet')).toBeTruthy();
    const suggestion = screen.getByText(/Use the earliest safe date/);
    await fireEvent.press(suggestion);
    expect(screen.getByText('Daily target')).toBeTruthy();
  });

  it('blocks a goal weight under BMI 18.5', async () => {
    await renderScreen(<ProfileScreen />, NEW_ACCOUNT);
    await fillIn('55', '01/01/2099');
    expect(screen.getByText(/below a healthy weight for your height/)).toBeTruthy();
  });

  it('shows the target and saves the profile in metric', async () => {
    await renderScreen(<ProfileScreen />, NEW_ACCOUNT);
    await fillIn('75', '01/01/2099');
    expect(screen.getByText('Daily target')).toBeTruthy();
    await fireEvent.press(screen.getByText('Save profile'));
    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(saveProfile.mock.calls[0][0]).toMatchObject({ sex: 'male', height_cm: 180, weight_kg: 80, birth_date: '1990-01-01' });
  });

  it('adds the slashes in a date as you type', async () => {
    await renderScreen(<ProfileScreen />, NEW_ACCOUNT);
    await screen.findByText('Your profile');
    await fireEvent.changeText(screen.getByLabelText('Date of birth'), '01011990');
    expect(screen.getByDisplayValue('01/01/1990')).toBeTruthy();
  });

  it('switches units when you tap kg', async () => {
    await renderScreen(<ProfileScreen />, NEW_ACCOUNT);
    await fillIn('75', '01/01/2099');
    await fireEvent.press(screen.getAllByLabelText('Switch to pounds, feet and inches')[0]);
    expect(screen.getByLabelText('Current weight in lb').props.value).toBe('176.4');
    expect(screen.getByLabelText('Height in ft').props.value).toBe('5');
    await fireEvent.press(screen.getAllByLabelText('Switch to centimetres and kilograms')[0]);
    expect(screen.getByLabelText('Current weight in kg')).toBeTruthy();
  });

  it('works out your own calories from your macros, inside the safe range only', async () => {
    await renderScreen(<ProfileScreen />, NEW_ACCOUNT);
    await fillIn('75', '01/01/2099');
    await fireEvent.press(screen.getByText('Set my own'));
    await fireEvent.changeText(screen.getByLabelText('Protein in g'), '160');
    await fireEvent.changeText(screen.getByLabelText('Fat in g'), '70');
    // Too few calories for this body: 4 × 160 + 9 × 70 + 4 × 100 = 1,670
    await fireEvent.changeText(screen.getByLabelText('Carbs in g'), '100');
    expect(screen.getByText('1,670')).toBeTruthy();
    expect(screen.getByText(/These macros come to 1,670 kcal/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save profile' }).props.accessibilityState).toMatchObject({ disabled: true });
    // 4 × 160 + 9 × 70 + 4 × 250 = 2,270: inside the range, so it saves
    await fireEvent.changeText(screen.getByLabelText('Carbs in g'), '250');
    expect(screen.getByText('2,270')).toBeTruthy();
    expect(screen.queryByText(/These macros come to/)).toBeNull();
    await fireEvent.press(screen.getByText('Save profile'));
    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(saveProfile.mock.calls[0][0].custom_macros).toEqual({ protein_g: 160, fat_g: 70, carbs_g: 250 });
  });

  it('starts from the profile an older version kept on the phone, then removes it', async () => {
    const { weighed_on, custom_macros, ...old } = PROFILE;
    const custom = { target_kcal: 2270, macros: { protein_g: 160, fat_g: 70, carbs_g: 250 } };
    await AsyncStorage.setItem('eatofall.profile.v1', JSON.stringify({ ...old, custom }));
    await renderScreen(<ProfileScreen />, NEW_ACCOUNT);
    expect(await screen.findByDisplayValue('180')).toBeTruthy();
    await fireEvent.press(screen.getByText('Save profile'));
    expect(saveProfile.mock.calls[0][0].custom_macros).toEqual(custom.macros);
    await waitFor(async () => expect(await AsyncStorage.getItem('eatofall.profile.v1')).toBeNull());
  });

  it('keeps what you typed when saving fails', async () => {
    saveProfile.mockRejectedValue(new Error('offline'));
    await renderScreen(<ProfileScreen />, { ...NEW_ACCOUNT, profile: PROFILE });
    await fireEvent.changeText(await screen.findByLabelText('Current weight in kg'), '79');
    await fireEvent.press(screen.getByText('Save profile'));
    expect(await screen.findByText('Something went wrong. Please try again.')).toBeTruthy();
    expect(screen.getByLabelText('Current weight in kg').props.value).toBe('79');
  });
});
