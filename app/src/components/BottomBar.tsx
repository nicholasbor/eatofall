import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme, type Theme } from '../theme';

/** Buttons that stay at the bottom of the screen, above the phone's navigation bar. */
export function BottomBar({ children }: { children: ReactNode }) {
  const styles = makeStyles(useTheme());
  const { bottom } = useSafeAreaInsets();
  return <View style={[styles.bar, { paddingBottom: bottom + styles.bar.paddingTop }]}>{children}</View>;
}

function makeStyles({ colors, spacing }: Theme) {
  return StyleSheet.create({
    bar: {
      paddingTop: spacing.md,
      paddingHorizontal: spacing.xl,
      gap: spacing.sm,
      backgroundColor: colors.background,
      borderTopWidth: 1,
      borderTopColor: colors.outline,
    },
  });
}
