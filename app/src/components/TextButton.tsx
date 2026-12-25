import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme, type Theme } from '../theme';

interface Props {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** For screen readers, when the words need more around them: "Swap lunch". */
  accessibilityLabel?: string;
}

/** The quietest action: words only (DESIGN.md, "Secondary actions"). Still 48dp tall to tap. */
export function TextButton({ label, onPress, disabled, accessibilityLabel }: Props) {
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
      style={styles.button}
    >
      <Text style={[styles.label, disabled && styles.disabled]}>{label}</Text>
    </Pressable>
  );
}

function makeStyles({ colors, typography, spacing, touchTarget }: Theme) {
  return StyleSheet.create({
    button: { minHeight: touchTarget, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
    label: { ...typography.label, color: colors.primary },
    disabled: { color: colors.onSurfaceMuted },
  });
}
