import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme, type Theme } from '../theme';

interface Props {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Taller, with bigger text: for hands that are busy cooking. */
  large?: boolean;
  /** Less padding, for several short buttons in a row. */
  tight?: boolean;
  /** For screen readers, when the words need more around them. */
  accessibilityLabel?: string;
  /** Grey-green instead of mint, where the screen already has plenty of colour. */
  quiet?: boolean;
}

/** A quieter action than the PrimaryButton (DESIGN.md: tonal). */
export function SecondaryButton({ label, onPress, disabled, quiet, large, tight, accessibilityLabel }: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      android_ripple={{ color: theme.colors.primary }}
      style={[styles.button, large && styles.large, tight && styles.tight, quiet && styles.quiet, disabled && styles.disabled]}
    >
      <Text style={[styles.label, large && styles.labelLarge, quiet && styles.labelQuiet, disabled && styles.labelDisabled]}>{label}</Text>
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
    quiet: { backgroundColor: colors.surfaceVariant },
    tight: { paddingHorizontal: spacing.sm },
    large: { minHeight: touchTarget + spacing.lg },
    disabled: { backgroundColor: colors.surfaceVariant },
    label: { ...typography.label, color: colors.onPrimaryContainer },
    labelQuiet: { color: colors.primary },
    labelLarge: { ...typography.titleSmall },
    labelDisabled: { color: colors.onSurfaceMuted },
  });
}
