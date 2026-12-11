import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';

import { formatWeight } from './src/logic/units';
import { fontAssets, useTheme, type Theme } from './src/theme';

export default function App() {
  const theme = useTheme();
  const [fontsLoaded] = useFonts(fontAssets);
  const styles = makeStyles(theme);

  // Show the plain background until Plus Jakarta Sans has loaded, so text
  // never flashes in the system font.
  if (!fontsLoaded) {
    return <View style={styles.screen} />;
  }

  // Placeholder screen that shows the theme; real screens replace it.
  return (
    <View style={styles.screen}>
      <Text style={styles.headline}>EATOFALL</Text>
      <View style={styles.card}>
        <Text style={styles.label}>Today's target</Text>
        <Text style={styles.display}>2,150</Text>
        <Text style={styles.caption}>kcal</Text>
        <View style={styles.macroRow}>
          <Text style={[styles.caption, { color: theme.colors.protein }]}>Protein 160 g</Text>
          <Text style={[styles.caption, { color: theme.colors.carbs }]}>Carbs 215 g</Text>
          <Text style={[styles.caption, { color: theme.colors.fat }]}>Fat 70 g</Text>
        </View>
      </View>
      <Text style={styles.body}>Example weight: {formatWeight(80, 'metric')}</Text>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
    </View>
  );
}

function makeStyles({ colors, typography, spacing, radius }: Theme) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
      padding: spacing.xl,
      paddingTop: spacing.xxxl * 2,
      gap: spacing.xl,
    },
    headline: { ...typography.headline, color: colors.onBackground },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      padding: spacing.xl,
      gap: spacing.xs,
    },
    label: { ...typography.label, color: colors.onSurfaceMuted },
    display: { ...typography.display, color: colors.onBackground },
    caption: { ...typography.caption, color: colors.onSurfaceMuted },
    macroRow: { flexDirection: 'row', gap: spacing.lg, marginTop: spacing.md },
    body: { ...typography.body, color: colors.onBackground },
  });
}
