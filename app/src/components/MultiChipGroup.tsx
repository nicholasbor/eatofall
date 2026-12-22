import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme, type Theme } from '../theme';
import type { ChipOption } from './ChipGroup';

interface Props {
  label: string;
  options: ChipOption<string>[];
  selected: string[];
  onToggle: (value: string) => void;
}

/** Chips where any number can be picked, like checkboxes. */
export function MultiChipGroup({ label, options, selected, onToggle }: Props) {
  const styles = makeStyles(useTheme());
  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        {options.map((option) => {
          const checked = selected.includes(option.value);
          return (
            <Pressable
              key={option.value}
              onPress={() => onToggle(option.value)}
              accessibilityRole="checkbox"
              accessibilityLabel={`${label}: ${option.label}`}
              accessibilityState={{ checked }}
              style={[styles.chip, checked && styles.chipSelected]}
            >
              <Text style={[styles.text, checked && styles.textSelected]}>
                {checked ? '✓ ' : ''}
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function makeStyles({ colors, typography, spacing, radius, touchTarget }: Theme) {
  return StyleSheet.create({
    group: { gap: spacing.sm },
    label: { ...typography.label, color: colors.onSurfaceMuted },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    chip: {
      minHeight: touchTarget,
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      borderRadius: radius.sm,
      backgroundColor: colors.surfaceVariant,
    },
    chipSelected: { backgroundColor: colors.primaryContainer },
    text: { ...typography.label, color: colors.onBackground },
    textSelected: { color: colors.onPrimaryContainer },
  });
}
