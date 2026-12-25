import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Recipe } from '../api';
import { formatKcal } from '../logic/targetMessages';
import { useTheme, type Theme } from '../theme';
import { MacroRow } from './MacroRow';

interface Props {
  recipe: Recipe;
  /** A line above the name, e.g. "4 portions" */
  label?: string;
  /** A line under the recipe, e.g. "Batch portion, cooked 25/12/2026." */
  note?: string;
  /** Opens the recipe with its amounts for this many people (1 if left out). */
  servings?: number;
}

/** One recipe in a list. Tapping it opens the full recipe. */
export function RecipeRow({ recipe, label, note, servings }: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme);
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
    </View>
  );
}

function makeStyles({ colors, typography, spacing, radius }: Theme) {
  return StyleSheet.create({
    card: {
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      overflow: 'hidden', // keeps the ripples inside the rounded corners
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
    text: { flex: 1, gap: spacing.xs },
    label: { ...typography.label, color: colors.onSurfaceMuted },
    name: { ...typography.titleSmall, color: colors.onBackground },
    meta: { ...typography.bodySmall, color: colors.onSurfaceMuted },
  });
}
