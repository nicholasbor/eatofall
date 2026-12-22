import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme, type Theme } from '../theme';

/** A row that opens another screen. */
export function LinkRow({ label, hint, onPress }: { label: string; hint?: string; onPress: () => void }) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      android_ripple={{ color: theme.colors.primaryContainer }}
      style={styles.row}
    >
      <View style={styles.text}>
        <Text style={styles.label}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={theme.typography.title.fontSize} color={theme.colors.onSurfaceMuted} />
    </Pressable>
  );
}

function makeStyles({ colors, typography, spacing, touchTarget }: Theme) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
    text: { flex: 1 },
    label: { ...typography.titleSmall, color: colors.onBackground },
    hint: { ...typography.bodySmall, color: colors.onSurfaceMuted },
  });
}
