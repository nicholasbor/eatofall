import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme, type Theme } from '../theme';

interface Props {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}

/** The one main action on a screen (DESIGN.md: filled slate, 48dp tall). */
export function PrimaryButton({ label, onPress, disabled }: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      android_ripple={{ color: theme.colors.primaryContainer }}
      style={[styles.button, disabled && styles.disabled]}
    >
      <Text style={[styles.label, disabled && styles.labelDisabled]}>{label}</Text>
    </Pressable>
  );
}

function makeStyles({ colors, typography, spacing, radius, touchTarget }: Theme) {
  return StyleSheet.create({
    button: {
      minHeight: touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.xl,
      borderRadius: radius.md,
      backgroundColor: colors.primary,
      overflow: 'hidden', // keeps the ripple inside the rounded corners
    },
    disabled: { backgroundColor: colors.surfaceVariant },
    label: { ...typography.label, color: colors.onPrimary },
    labelDisabled: { color: colors.onSurfaceMuted },
  });
}
