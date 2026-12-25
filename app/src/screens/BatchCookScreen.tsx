// Batch cook (docs/product-spec.md, "Batch cooking"): choose the days and
// meals a recipe's portions are for, with the food safety warnings.

import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import * as api from '../api';
import type { Batch, Recipe, Slot } from '../api';
import { Card } from '../components/Card';
import { MultiChipGroup } from '../components/MultiChipGroup';
import { Notice } from '../components/Notice';
import { PrimaryButton } from '../components/PrimaryButton';
import { Screen } from '../components/Screen';
import { batchWarnings, dayChoices, MAX_PORTIONS, slotsInDay, type Portion } from '../logic/batch';
import { dailyTarget } from '../logic/profile';
import { capitalise } from '../logic/recipes';
import { longDate } from '../logic/today';
import { messageFrom, useAccount } from '../state/AccountContext';
import { useToday } from '../state/useToday';
import { useTheme, type Theme } from '../theme';

export function BatchCookScreen({ recipeId }: { recipeId: number }) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const today = useToday();
  const { account } = useAccount();
  const [loaded, setLoaded] = useState<{ recipe: Recipe; batches: Batch[] } | null>(null);
  const [chosen, setChosen] = useState<Portion[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [recipe, batches] = await Promise.all([api.getRecipe(recipeId), api.getBatches(today)]);
      setLoaded({ recipe, batches });
    } catch (e) {
      setError(messageFrom(e));
    }
  }, [recipeId, today]);

  useEffect(() => {
    void load();
  }, [load]);

  function toggle(eat_on: string, slot: Slot) {
    const isSame = (p: Portion) => p.eat_on === eat_on && p.slot === slot;
    setChosen((old) =>
      old.some(isSame)
        ? old.filter((p) => !isSame(p))
        : // Kept in date order, so the warnings read in order too
          [...old, { eat_on, slot }].sort((a, b) => a.eat_on.localeCompare(b.eat_on)),
    );
  }

  async function onSave() {
    setSaving(true);
    setError(null);
    try {
      await api.createBatch(recipeId, today, chosen);
      router.replace('/batches');
    } catch (e) {
      setError(messageFrom(e));
      setSaving(false);
    }
  }

  if (!loaded) {
    return (
      <Screen title="Batch cook" back>
        {error ? (
          <Notice kind="error" text={error} actionLabel="Try again" onAction={load} />
        ) : (
          <ActivityIndicator color={theme.colors.primary} />
        )}
      </Screen>
    );
  }

  const { recipe, batches } = loaded;
  const target = account.profile ? dailyTarget(account.profile, today) : null;
  const slots = slotsInDay(account.settings.meals_per_day, account.settings.snacks_per_day);
  const warnings = batchWarnings(recipe, today, chosen, target?.ok ? target.target_kcal : null);
  const tooMany = chosen.length > MAX_PORTIONS;

  return (
    <Screen title="Batch cook" subtitle={recipe.name} back>
      <Text style={styles.body}>Cook it today, then choose the meals each portion is for.</Text>
      <Card>
        {dayChoices(today, slots, batches).map(({ date, free, taken }) => (
          <View key={date} style={styles.day}>
            <MultiChipGroup
              label={longDate(date)}
              options={free.map((slot) => ({ value: slot, label: capitalise(slot) }))}
              selected={chosen.filter((p) => p.eat_on === date).map((p) => p.slot)}
              onToggle={(slot) => toggle(date, slot as Slot)}
            />
            {taken.length > 0 ? (
              <Text style={styles.muted}>
                {taken.join(', ')} already {taken.length === 1 ? 'has a batch portion' : 'have batch portions'}.
              </Text>
            ) : null}
          </View>
        ))}
      </Card>

      <View style={styles.summary} accessibilityLiveRegion="polite">
        <Text style={styles.count}>
          {chosen.length === 0
            ? 'Choose at least one meal.'
            : `${chosen.length} ${chosen.length === 1 ? 'portion' : 'portions'}`}
        </Text>
        {warnings.map((text) => (
          <Text key={text} style={styles.body}>
            {text}
          </Text>
        ))}
        {tooMany ? <Text style={styles.body}>A batch can have up to {MAX_PORTIONS} portions.</Text> : null}
      </View>

      {error ? <Notice kind="error" text={error} /> : null}
      <PrimaryButton
        label={saving ? 'Saving' : 'Save batch'}
        onPress={() => void onSave()}
        disabled={saving || chosen.length === 0 || tooMany}
      />
    </Screen>
  );
}

function makeStyles({ colors, typography, spacing }: Theme) {
  return StyleSheet.create({
    day: { gap: spacing.xs },
    summary: { gap: spacing.md },
    count: { ...typography.titleSmall, color: colors.onBackground },
    body: { ...typography.body, color: colors.onBackground },
    muted: { ...typography.bodySmall, color: colors.onSurfaceMuted },
  });
}
