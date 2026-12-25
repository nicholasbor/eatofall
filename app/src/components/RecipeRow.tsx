import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Recipe } from '../api';
import { formatKcal } from '../logic/targetMessages';
import { useTheme, type Theme } from '../theme';
import { MacroRow } from './MacroRow';
import { TextButton } from './TextButton';

interface Props {
  recipe: Recipe;
  /** e.g. "Breakfast" */
  label?: string;
  /** A line under the recipe, e.g. "Batch portion, cooked 25/12/2026." */
  note?: string;
  /** Opens the recipe with its amounts for this many people (1 if left out). */
  servings?: number;
  /** Shows a Swap button beside the recipe. */
  onSwap?: () => void;
  /** This meal is being swapped now. */
  swapping?: boolean;
  swapDisabled?: boolean;
}

/** One recipe in a list. Tapping it opens the full recipe. */
export function RecipeRow({ recipe, label, note, servings, onSwap, swapping, swapDisabled }: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  // Swap sits on top of the row, not inside it, so a screen reader finds both buttons
  return (
    <View style={styles.card}>
      <Pressable
        onPress={() =>
          router.push({
            pathname: '/recipe/[id]',
            params: { id: String(recipe.recipe_id), ...(servings ? { servings: String(servings) } : {}) },
          })
        }
        accessibilityRole="button"
        android_ripple={{ color: theme.colors.primaryContainer }}
        style={styles.row}
      >
        <View style={styles.text}>
          {label ? <Text style={styles.label}>{label}</Text> : null}
          <Text style={styles.name}>{recipe.name}</Text>
          <Text style={styles.meta}>
            {formatKcal(recipe.nutrition.kcal)} kcal
            {recipe.prep_minutes ? ` · ${recipe.prep_minutes} min` : ''}
          </Text>
          <MacroRow macros={recipe.nutrition} />
          {note ? <Text style={styles.meta}>{note}</Text> : null}
        </View>
        <Ionicons
          name="chevron-forward"
          size={theme.typography.title.fontSize}
          color={theme.colors.onSurfaceMuted}
          accessibilityElementsHidden
        />
      </Pressable>
      {onSwap ? (
        <View style={styles.swap}>
          {swapping ? (
            <ActivityIndicator color={theme.colors.primary} accessibilityLabel="Finding a different meal" />
          ) : (
            <TextButton
              label="Swap"
              accessibilityLabel={`Swap ${(label ?? recipe.name).toLowerCase()}`}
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
    card: {
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      overflow: 'hidden', // keeps the ripples inside the rounded corners
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
    // In the corner beside the label, where the row has nothing else
    swap: { position: 'absolute', top: 0, right: 0, minHeight: touchTarget, minWidth: touchTarget + spacing.lg, justifyContent: 'center' },
    text: { flex: 1, gap: spacing.xs },
    label: { ...typography.label, color: colors.onSurfaceMuted },
    name: { ...typography.titleSmall, color: colors.onBackground },
    meta: { ...typography.bodySmall, color: colors.onSurfaceMuted },
  });
}
