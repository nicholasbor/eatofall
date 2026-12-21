// Food preferences (docs/product-spec.md, "Dietary preferences"). Cuisines
// steer the AI; anything under "Leave out" is blocked by the backend's code.

import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import * as api from '../api';
import type { Preferences } from '../api';
import { Card } from '../components/Card';
import { IconButton } from '../components/IconButton';
import { MultiChipGroup } from '../components/MultiChipGroup';
import { Notice } from '../components/Notice';
import { PrimaryButton } from '../components/PrimaryButton';
import { Screen } from '../components/Screen';
import { SecondaryButton } from '../components/SecondaryButton';
import { TextField } from '../components/TextField';
import { addExcludedFood, CUISINES, FOOD_GROUPS, toggle, toggleCuisine } from '../logic/preferences';
import { capitalise } from '../logic/recipes';
import { messageFrom, useAccount } from '../state/AccountContext';
import { useTheme, type Theme } from '../theme';

export function PreferencesScreen() {
  const styles = makeStyles(useTheme());
  const { account, setAccount } = useAccount();
  const [draft, setDraft] = useState<Preferences>(account.preferences);
  const [food, setFood] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function addFood() {
    setDraft(addExcludedFood(draft, food));
    setFood('');
  }

  async function onSave() {
    setBusy(true);
    try {
      // Include a food that was typed but not added, so an exclusion is never lost
      setAccount(await api.savePreferences(addExcludedFood(draft, food)));
      router.back();
    } catch (e) {
      setError(messageFrom(e));
      setBusy(false);
    }
  }

  return (
    <Screen title="Food preferences" back>
      <Card title="Leave out">
        <MultiChipGroup
          label="Food groups"
          options={FOOD_GROUPS}
          selected={draft.exclude_group}
          onToggle={(group) => setDraft({ ...draft, exclude_group: toggle(draft.exclude_group, group) })}
        />
        <View style={styles.addRow}>
          <TextField
            label="Single foods"
            value={food}
            onChangeText={setFood}
            placeholder="e.g. mushroom"
            maxLength={100}
            inputProps={{ autoCapitalize: 'none', returnKeyType: 'done', onSubmitEditing: addFood }}
          />
          <SecondaryButton label="Add" onPress={addFood} disabled={food.trim() === ''} />
        </View>
        {draft.exclude_food.map((name) => (
          <View key={name} style={styles.foodRow}>
            <Text style={styles.food}>{capitalise(name)}</Text>
            <IconButton
              icon="close"
              label={`Stop leaving out ${name}`}
              onPress={() => setDraft({ ...draft, exclude_food: toggle(draft.exclude_food, name) })}
            />
          </View>
        ))}
        <Text style={styles.muted}>
          If you have an allergy, always check the labels. EATOFALL can’t guarantee a recipe is free of an allergen,
          because packaged products and cross-contact are outside its control.
        </Text>
      </Card>

      <Card title="Cuisines">
        <MultiChipGroup
          label="Have more often"
          options={CUISINES}
          selected={draft.cuisine_like}
          onToggle={(c) => setDraft(toggleCuisine(draft, 'cuisine_like', c))}
        />
        <MultiChipGroup
          label="Avoid"
          options={CUISINES}
          selected={draft.cuisine_dislike}
          onToggle={(c) => setDraft(toggleCuisine(draft, 'cuisine_dislike', c))}
        />
      </Card>

      {error ? <Notice kind="error" text={error} /> : null}
      <PrimaryButton label={busy ? 'Saving…' : 'Save preferences'} onPress={onSave} disabled={busy} />
    </Screen>
  );
}

function makeStyles({ colors, typography, spacing }: Theme) {
  return StyleSheet.create({
    addRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
    foodRow: { flexDirection: 'row', alignItems: 'center' },
    food: { ...typography.body, color: colors.onBackground, flex: 1 },
    muted: { ...typography.bodySmall, color: colors.onSurfaceMuted },
  });
}
