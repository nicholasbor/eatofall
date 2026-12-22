import { StyleSheet, Text, View } from 'react-native';

import type { Macros } from '../logic/macros';
import { useTheme, type Theme } from '../theme';

/** Protein, carbs and fat in grams, each named as well as coloured (DESIGN.md). */
export function MacroRow({ macros }: { macros: Macros }) {
  const { colors, ...theme } = useTheme();
  const styles = makeStyles({ colors, ...theme });
  return (
    <View style={styles.row}>
      <Text style={[styles.text, { color: colors.protein }]}>Protein {Math.round(macros.protein_g)} g</Text>
      <Text style={[styles.text, { color: colors.carbs }]}>Carbs {Math.round(macros.carbs_g)} g</Text>
      <Text style={[styles.text, { color: colors.fat }]}>Fat {Math.round(macros.fat_g)} g</Text>
    </View>
  );
}

function makeStyles({ typography, spacing }: Theme) {
  return StyleSheet.create({
    row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.xs },
    text: { ...typography.caption },
  });
}
