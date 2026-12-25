// Settings (docs/product-spec.md, screen 7). Each choice saves as soon as it's tapped.

import { router } from 'expo-router';
import { useState } from 'react';

import * as api from '../api';
import { Card } from '../components/Card';
import { ChipGroup, type ChipOption } from '../components/ChipGroup';
import { LinkRow } from '../components/LinkRow';
import { Notice } from '../components/Notice';
import { Screen } from '../components/Screen';
import { SecondaryButton } from '../components/SecondaryButton';
import { THEME_LABELS, type ThemePreference } from '../logic/themePreference';
import type { UnitSystem } from '../logic/units';
import { messageFrom, useAccount, useAccountState } from '../state/AccountContext';
import { useThemePreference } from '../theme/useThemePreference';

const MEAL_OPTIONS: ChipOption<string>[] = ['1', '2', '3'].map((n) => ({ value: n, label: n }));
const SNACK_OPTIONS: ChipOption<string>[] = ['0', '1', '2', '3'].map((n) => ({ value: n, label: n }));
const UNIT_OPTIONS: ChipOption<UnitSystem>[] = [
  { value: 'metric', label: 'Metric (kg, cm)' },
  { value: 'imperial', label: 'Imperial (lb, ft)' },
];
const THEME_OPTIONS = (Object.keys(THEME_LABELS) as ThemePreference[]).map((value) => ({
  value,
  label: THEME_LABELS[value],
}));

export function SettingsScreen() {
  const { account, setAccount } = useAccount();
  const { signOut } = useAccountState();
  const { preference, setPreference } = useThemePreference();
  const [error, setError] = useState<string | null>(null);

  async function save(change: Parameters<typeof api.saveSettings>[0]) {
    const before = account;
    // Show the choice straight away, and put the old one back if saving fails
    const { units, ...settings } = change;
    setAccount({
      ...account,
      settings: { ...account.settings, ...settings },
      profile: account.profile && units ? { ...account.profile, units } : account.profile,
    });
    try {
      setAccount(await api.saveSettings(change));
      setError(null);
    } catch (e) {
      setAccount(before);
      setError(messageFrom(e));
    }
  }

  return (
    <Screen title="Settings" tab>
      {error ? <Notice kind="error" text={error} /> : null}

      <Card>
        <LinkRow label="Profile and target" hint="Weight, goal, calories and macros" onPress={() => router.push('/profile')} />
        <LinkRow label="Weight log" hint="Weigh in, and see how it’s going" onPress={() => router.push('/weight')} />
        <LinkRow label="Batches" hint="Portions you’ve set aside" onPress={() => router.push('/batches')} />
        <LinkRow
          label="Food preferences"
          hint="Cuisines, and foods to leave out"
          onPress={() => router.push('/preferences')}
        />
      </Card>

      <Card title="Your day">
        <ChipGroup
          label="Meals"
          options={MEAL_OPTIONS}
          selected={String(account.settings.meals_per_day)}
          onSelect={(n) => save({ meals_per_day: Number(n) })}
        />
        <ChipGroup
          label="Snacks"
          options={SNACK_OPTIONS}
          selected={String(account.settings.snacks_per_day)}
          onSelect={(n) => save({ snacks_per_day: Number(n) })}
        />
      </Card>

      <Card title="Display">
        <ChipGroup
          label="Units"
          options={UNIT_OPTIONS}
          selected={account.profile?.units ?? 'metric'}
          onSelect={(units) => save({ units })}
        />
        <ChipGroup label="Theme" options={THEME_OPTIONS} selected={preference} onSelect={setPreference} />
      </Card>

      <Card>
        <LinkRow label="About and data sources" onPress={() => router.push('/about')} />
      </Card>

      <SecondaryButton label="Sign out" onPress={() => void signOut().catch((e) => setError(messageFrom(e)))} />
    </Screen>
  );
}
