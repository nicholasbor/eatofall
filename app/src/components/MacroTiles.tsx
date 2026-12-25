import { StyleSheet, Text, View } from 'react-native';

import type { Macros } from '../logic/macros';
import { useTheme, type Theme } from '../theme';

/** Protein, carbs and fat per serving, one tile each. */
export function MacroTiles({ macros }: { macros: Macros }) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const tiles = [
    { name: 'Protein', grams: macros.protein_g, color: theme.colors.protein },
    { name: 'Carbs', grams: macros.carbs_g, color: theme.colors.carbs },
    { name: 'Fat', grams: macros.fat_g, color: theme.colors.fat },
  ];
  return (
    <View style={styles.row}>
      {tiles.map(({ name, grams, color }) => (
        <View key={name} style={styles.tile} accessible accessibilityLabel={`${name}, ${Math.round(grams)} grams per serving`}>
          <Text style={[styles.name, { color }]}>{name}</Text>
          <Text style={[styles.grams, { color }]}>{Math.round(grams)} g</Text>
        </View>
      ))}
    </View>
  );
}

function makeStyles({ colors, typography, spacing, radius }: Theme) {
  return StyleSheet.create({
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    tile: {
      flexGrow: 1,
      flexBasis: spacing.xxxl + spacing.xxl,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
    },
    name: { ...typography.bodySmall },
    grams: { ...typography.title },
  });
}
