import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme, type Theme } from '../theme';

interface Props {
  name: string;
  amount: string;
  ticked: boolean;
  onToggle: () => void;
}

/** One ingredient. Tapping anywhere on the row ticks it as "I have it". */
export function TickRow({ name, amount, ticked, onToggle }: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: ticked }}
      accessibilityLabel={`${name}, ${amount}`}
      accessibilityHint="Ticks it as an ingredient you have"
      android_ripple={{ color: theme.colors.primaryContainer }}
      style={styles.row}
    >
      <Ionicons
        name={ticked ? 'checkmark-circle' : 'ellipse-outline'}
        size={theme.typography.headline.fontSize}
        color={ticked ? theme.colors.primary : theme.colors.onSurfaceMuted}
      />
      <Text style={[styles.name, ticked && styles.nameTicked]}>{name}</Text>
      <Text style={styles.amount}>{amount}</Text>
    </Pressable>
  );
}

function makeStyles({ colors, typography, spacing, touchTarget }: Theme) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: touchTarget,
      paddingVertical: spacing.xs,
      paddingHorizontal: spacing.xl,
    },
    name: { ...typography.body, color: colors.onBackground, flex: 1 },
    nameTicked: { color: colors.onSurfaceMuted },
    amount: { ...typography.titleSmall, color: colors.onBackground },
  });
}
