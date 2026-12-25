// Batches: what has been cooked ahead, which meals the portions are for, and
// which to freeze. Tapping the recipe opens it with amounts for every portion.

import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import * as api from '../api';
import type { Batch } from '../api';
import { Notice } from '../components/Notice';
import { RecipeRow } from '../components/RecipeRow';
import { Screen } from '../components/Screen';
import { TextButton } from '../components/TextButton';
import { needsFreezing, portionLabel } from '../logic/batch';
import { formatAuDate } from '../logic/profileForm';
import { messageFrom } from '../state/AccountContext';
import { useToday } from '../state/useToday';
import { useTheme, type Theme } from '../theme';

export function BatchesScreen() {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const today = useToday();
  const [batches, setBatches] = useState<Batch[] | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setBatches(await api.getBatches(today));
      setError(null);
    } catch (e) {
      setError(messageFrom(e));
    }
  }, [today]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onRemove(batch_id: number) {
    setRemoving(true);
    try {
      await api.deleteBatch(batch_id);
      setConfirming(null);
      await load();
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setRemoving(false);
    }
  }

  return (
    <Screen title="Batches" back>
      {error ? <Notice kind="error" text={error} actionLabel="Try again" onAction={load} /> : null}
      {batches === null ? (
        error ? null : <ActivityIndicator color={theme.colors.primary} />
      ) : batches.length === 0 ? (
        <Text style={styles.body}>
          Nothing set aside. Open a recipe and choose Batch cook to make it once for several meals.
        </Text>
      ) : (
        batches.map(({ batch_id, cooked_on, recipe, portions }) => (
          <View key={batch_id} style={styles.batch}>
            <RecipeRow
              recipe={recipe}
              label={`${portions.length} ${portions.length === 1 ? 'portion' : 'portions'}`}
              note={`Cooked ${formatAuDate(cooked_on)}. Open for the full amounts.`}
              servings={portions.length}
            />
            <View style={styles.portions}>
              {portions.map((p) => (
                <View key={`${p.eat_on} ${p.slot} ${p.position}`} style={styles.portion} accessible>
                  <Text style={[styles.body, styles.fill, p.eat_on < today && styles.past]}>{portionLabel(p)}</Text>
                  {p.eat_on < today ? (
                    <Text style={styles.muted}>Past</Text>
                  ) : needsFreezing(recipe, cooked_on, p.eat_on) ? (
                    <Text style={styles.freeze}>Freeze this one</Text>
                  ) : null}
                </View>
              ))}
              {confirming === batch_id ? (
                <View style={styles.confirm}>
                  <Text style={styles.body}>
                    Remove this batch? Its coming portions go too. Days you’ve already planned keep their meals.
                  </Text>
                  <View style={styles.buttons}>
                    <TextButton label="Yes, remove it" onPress={() => void onRemove(batch_id)} disabled={removing} />
                    <TextButton label="Keep it" onPress={() => setConfirming(null)} disabled={removing} />
                  </View>
                </View>
              ) : (
                <View style={styles.buttons}>
                  <TextButton
                    label="Remove batch"
                    accessibilityLabel={`Remove the ${recipe.name} batch`}
                    onPress={() => setConfirming(batch_id)}
                  />
                </View>
              )}
            </View>
          </View>
        ))
      )}
    </Screen>
  );
}

function makeStyles({ colors, typography, spacing }: Theme) {
  return StyleSheet.create({
    batch: { gap: spacing.md },
    portions: { paddingHorizontal: spacing.lg, gap: spacing.sm },
    portion: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    fill: { flex: 1 },
    past: { color: colors.onSurfaceMuted },
    confirm: { gap: spacing.xs, paddingTop: spacing.sm },
    // Lines the words up with the text above, not the button's padding
    buttons: { flexDirection: 'row', marginLeft: -spacing.md },
    body: { ...typography.body, color: colors.onBackground },
    muted: { ...typography.bodySmall, color: colors.onSurfaceMuted },
    freeze: { ...typography.label, color: colors.onBackground }, // not the link colour: it isn’t a button
  });
}
