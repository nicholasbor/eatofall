import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet } from 'react-native';

import { useTheme, type Theme } from '../theme';

interface Props {
  icon: keyof typeof Ionicons.glyphMap;
  /** What it does, for screen readers. */
  label: string;
  onPress: () => void;
  /** For on/off buttons such as Like. */
  selected?: boolean;
  disabled?: boolean;
  /** For buttons on a coloured background. */
  color?: string;
}

/** A 48dp icon button. */
export function IconButton({ icon, label, onPress, selected, disabled, color: ownColor }: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const color = ownColor ?? (selected ? theme.colors.primary : theme.colors.onSurfaceMuted);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled: !!disabled }}
      android_ripple={{ color: theme.colors.primaryContainer, borderless: true }}
      style={styles.button}
    >
      <Ionicons name={icon} size={theme.typography.headline.fontSize - theme.spacing.xs} color={color} />
    </Pressable>
  );
}

function makeStyles({ touchTarget }: Theme) {
  return StyleSheet.create({
    button: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  });
}
