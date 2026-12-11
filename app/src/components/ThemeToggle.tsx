import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet } from 'react-native';

import { THEME_LABELS, type ThemePreference } from '../logic/themePreference';
import { useTheme, type Theme } from '../theme';
import { useThemePreference } from '../theme/useThemePreference';

const ICONS: Record<ThemePreference, keyof typeof Ionicons.glyphMap> = {
  system: 'contrast-outline',
  light: 'sunny-outline',
  dark: 'moon-outline',
};

/**
 * A small, quiet icon button that cycles Match phone → Light → Dark.
 * Temporary home until there's a settings pop-up.
 */
export function ThemeToggle() {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { preference, cycle } = useThemePreference();
  return (
    <Pressable
      onPress={cycle}
      accessibilityRole="button"
      accessibilityLabel={`Theme: ${THEME_LABELS[preference]}. Tap to change.`}
      hitSlop={theme.spacing.sm}
      style={styles.button}
    >
      <Ionicons name={ICONS[preference]} size={theme.typography.title.fontSize} color={theme.colors.onSurfaceMuted} />
    </Pressable>
  );
}

function makeStyles({ touchTarget }: Theme) {
  return StyleSheet.create({
    button: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  });
}
