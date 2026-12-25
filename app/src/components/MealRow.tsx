import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Recipe, Slot } from '../api';
import { formatKcal } from '../logic/targetMessages';
import { useTheme, type Theme } from '../theme';
import { mealColour } from '../theme/mealColour';
import { TextButton } from './TextButton';

interface Props {
  recipe: Recipe;
  slot: Slot;
  /** e.g. "Snack 2" */
  label: string;
  /** A line under the meal, e.g. "Batch portion, cooked 25/12/2026." */
  note?: string;
  /** Shows a Swap button under the calories. */
  onSwap?: () => void;
  /** This meal is being swapped now. */
  swapping?: boolean;
  swapDisabled?: boolean;
}

/** One meal of the day, in Today's flat list. Tapping it opens the recipe. */
export function MealRow({ recipe, slot, label, note, onSwap, swapping, swapDisabled }: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const kcal = formatKcal(recipe.nutrition.kcal);
  const facts = recipe.prep_minutes ? `${label} · ${recipe.prep_minutes} min` : label;
  const minutes = recipe.prep_minutes ? `${recipe.prep_minutes} minutes` : null;
  const spoken = [`${label}: ${recipe.name}`, minutes, `${kcal} kcal`, note];
  // Swap sits on top of the row, not inside it, so a screen reader finds both buttons
  return (
    <View style={styles.box}>
      <Pressable
        onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: String(recipe.recipe_id) } })}
        accessibilityRole="button"
        accessibilityLabel={spoken.filter(Boolean).join(', ')}
        android_ripple={{ color: theme.colors.primaryContainer }}
        style={[styles.row, onSwap && styles.rowWithSwap]}
      >
        <View style={[styles.swatch, { backgroundColor: mealColour(slot, theme.colors) }]} />
        <View style={styles.text}>
          <Text style={styles.name}>{recipe.name}</Text>
          <Text style={[styles.meta, onSwap && styles.metaBesideSwap]}>{facts}</Text>
          {note ? <Text style={styles.meta}>{note}</Text> : null}
        </View>
        <Text style={styles.kcal}>{kcal}</Text>
      </Pressable>
      {onSwap ? (
        <View style={styles.swap}>
          {swapping ? (
            <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Finding a different meal" />
          ) : (
            <TextButton
              label="Swap"
              accessibilityLabel={`Swap ${label.toLowerCase()}`}
              onPress={onSwap}
              disabled={swapDisabled}
            />
          )}
        </View>
      ) : null}
    </View>
  );
}

function makeStyles({ colors, typography, spacing, radius, touchTarget }: Theme) {
  return StyleSheet.create({
    box: { borderTopWidth: 1, borderTopColor: colors.outline },
    row: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.md },
    // Room for the calories with a full-size Swap button below them
    rowWithSwap: { minHeight: typography.title.lineHeight + spacing.md + touchTarget - spacing.xs },
    swatch: { width: spacing.lg, height: spacing.lg, borderRadius: radius.xs, marginTop: spacing.xs },
    text: { flex: 1 },
    name: { ...typography.titleSmall, color: colors.onBackground },
    meta: { ...typography.bodySmall, color: colors.onSurfaceMuted },
    metaBesideSwap: { paddingRight: spacing.sm },
    kcal: { ...typography.title, fontFamily: typography.headline.fontFamily, color: colors.onBackground },
    // Lines the word up with the calories, not the button's padding
    swap: {
      position: 'absolute',
      right: -spacing.md,
      bottom: 0,
      minWidth: touchTarget + spacing.md,
      minHeight: touchTarget,
      justifyContent: 'center',
    },
  });
}
