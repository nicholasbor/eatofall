import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme, type Theme } from '../theme';

interface Props {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}

/** A quieter action than the PrimaryButton (DESIGN.md: tonal, Slate Mist). */
export function SecondaryButton({ label, onPress, disabled }: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      android_ripple={{ color: theme.colors.primary }}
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
      backgroundColor: colors.primaryContainer,
      overflow: 'hidden',
    },
    disabled: { backgroundColor: colors.surfaceVariant },
    label: { ...typography.label, color: colors.onPrimaryContainer },
    labelDisabled: { color: colors.onSurfaceMuted },
  });
}
