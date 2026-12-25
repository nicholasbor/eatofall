import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme, type Theme } from '../theme';

interface Props {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Taller, with bigger text: for hands that are busy cooking. */
  large?: boolean;
  /** For screen readers, when the words need more around them. */
  accessibilityLabel?: string;
}

/** The one main action on a screen (DESIGN.md: filled green, 48dp tall). */
export function PrimaryButton({ label, onPress, disabled, large, accessibilityLabel }: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      android_ripple={{ color: theme.colors.primaryContainer }}
      style={[styles.button, large && styles.large, disabled && styles.disabled]}
    >
      <Text style={[styles.label, large && styles.labelLarge, disabled && styles.labelDisabled]}>{label}</Text>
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
    large: { minHeight: touchTarget + spacing.lg },
    disabled: { backgroundColor: colors.surfaceVariant },
    label: { ...typography.label, color: colors.onPrimary },
    labelLarge: { ...typography.titleSmall },
    labelDisabled: { color: colors.onSurfaceMuted },
  });
}
