import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Recipe } from '../api';
import { formatKcal } from '../logic/targetMessages';
import { useTheme, type Theme } from '../theme';
import { MacroRow } from './MacroRow';

/** One recipe in a list. Tapping it opens the full recipe. `label` is e.g. "Breakfast". */
export function RecipeRow({ recipe, label }: { recipe: Recipe; label?: string }) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: String(recipe.recipe_id) } })}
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
      </View>
      <Ionicons
        name="chevron-forward"
        size={theme.typography.title.fontSize}
        color={theme.colors.onSurfaceMuted}
        accessibilityElementsHidden
      />
    </Pressable>
  );
}

function makeStyles({ colors, typography, spacing, radius }: Theme) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    text: { flex: 1, gap: spacing.xs },
    label: { ...typography.label, color: colors.onSurfaceMuted },
    name: { ...typography.titleSmall, color: colors.onBackground },
    meta: { ...typography.bodySmall, color: colors.onSurfaceMuted },
  });
}
