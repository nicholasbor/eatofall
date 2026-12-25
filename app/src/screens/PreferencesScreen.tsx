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
import { TextButton } from '../components/TextButton';
import { TextField } from '../components/TextField';
import { addExcludedFood, CUISINES, FOOD_GROUPS, groupNamed, toggle, toggleCuisine } from '../logic/preferences';
import { capitalise } from '../logic/recipes';
import { messageFrom, useAccount } from '../state/AccountContext';
import { useTheme, type Theme } from '../theme';

/** A typed food that would leave out nothing, or less than the user expects. */
interface Doubt {
  food: string;
  suggestions: string[];
  /** Set when the user typed the name of a food group. */
  group: { value: string; label: string } | null;
}

export function PreferencesScreen() {
  const styles = makeStyles(useTheme());
  const { account, setAccount } = useAccount();
  const [draft, setDraft] = useState<Preferences>(account.preferences);
  const [food, setFood] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [checking, setChecking] = useState(false);
  const [doubt, setDoubt] = useState<Doubt | null>(null);

  function add(name: string) {
    setDraft(addExcludedFood(draft, name));
    setFood('');
    setDoubt(null);
  }

  /** Asks the backend whether the typed food matches anything. Null = it's fine to add. */
  async function doubtAbout(typed: string): Promise<Doubt | null> {
    const group = groupNamed(typed);
    if (group) return { food: typed, suggestions: [], group };
    const { matches, suggestions } = await api.checkExclusion(typed);
    return matches ? null : { food: typed, suggestions, group: null };
  }

  async function addFood() {
    const typed = food.trim();
    if (typed === '' || checking) return;
    setChecking(true);
    setError(null);
    try {
      const found = await doubtAbout(typed);
      if (found) setDoubt(found);
      else add(typed);
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setChecking(false);
    }
  }

  async function onSave() {
    setBusy(true);
    setError(null);
    try {
      // Include a food that was typed but not added, so an exclusion is never lost
      const found = food.trim() === '' ? null : await doubtAbout(food.trim());
      if (found) {
        setDoubt(found);
        setBusy(false);
        return;
      }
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
            onChangeText={(text) => {
              setFood(text);
              setDoubt(null);
            }}
            placeholder="e.g. mushroom"
            maxLength={100}
            inputProps={{ autoCapitalize: 'none', returnKeyType: 'done', onSubmitEditing: addFood }}
          />
          <SecondaryButton label="Add" onPress={addFood} disabled={food.trim() === '' || checking} />
        </View>
        {doubt ? (
          <View style={styles.doubt} accessibilityLiveRegion="polite">
            {doubt.group ? (
              <>
                <Text style={styles.body}>
                  {doubt.group.label} is a food group. Pick the group to leave out every food that contains it, not just
                  foods with the word in their name.
                </Text>
                <SecondaryButton
                  label={`Leave out the ${doubt.group.label.toLowerCase()} group`}
                  onPress={() => {
                    const { value } = doubt.group!;
                    if (!draft.exclude_group.includes(value)) {
                      setDraft({ ...draft, exclude_group: [...draft.exclude_group, value] });
                    }
                    setFood('');
                    setDoubt(null);
                  }}
                />
              </>
            ) : (
              <>
                <Text style={styles.body}>
                  No food is called “{doubt.food}”, so adding it may leave nothing out.
                  {doubt.suggestions.length > 0 ? ' Did you mean:' : ' Check the spelling, or try a simpler name.'}
                </Text>
                {doubt.suggestions.map((name) => (
                  <SecondaryButton key={name} label={capitalise(name)} onPress={() => add(name)} />
                ))}
              </>
            )}
            <TextButton label={`Add “${doubt.food}” anyway`} onPress={() => add(doubt.food)} />
          </View>
        ) : null}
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
    body: { ...typography.body, color: colors.onBackground },
    doubt: { gap: spacing.sm },
    foodRow: { flexDirection: 'row', alignItems: 'center' },
    food: { ...typography.body, color: colors.onBackground, flex: 1 },
    muted: { ...typography.bodySmall, color: colors.onSurfaceMuted },
  });
}
