import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme, type Theme } from '../theme';

/** A rounded surface with an optional title. Never put one inside another (DESIGN.md). */
export function Card({ title, children }: { title?: string; children: ReactNode }) {
  const styles = makeStyles(useTheme());
  return (
    <View style={styles.card}>
      {title ? (
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

function makeStyles({ colors, typography, spacing, radius }: Theme) {
  return StyleSheet.create({
    card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.lg },
    title: { ...typography.title, color: colors.onBackground },
  });
}
