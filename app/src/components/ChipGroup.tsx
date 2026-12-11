import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme, type Theme } from '../theme';

export interface ChipOption<T extends string> {
  value: T;
  label: string;
  /** Optional second line, e.g. "1–3 sessions a week". */
  hint?: string;
}

interface Props<T extends string> {
  label: string;
  options: ChipOption<T>[];
  selected: T | null;
  onSelect: (value: T) => void;
  /** Stack the chips one per row (for options with hints). */
  vertical?: boolean;
}

/**
 * A row of choice chips where exactly one can be picked, like radio buttons.
 * `<T extends string>` is a "generic": the component works for any set of
 * string values (sexes, goals, activity levels) and keeps their exact type.
 */
export function ChipGroup<T extends string>({ label, options, selected, onSelect, vertical }: Props<T>) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text style={styles.label}>{label}</Text>
      <View style={vertical ? styles.column : styles.row}>
        {options.map((option) => {
          const isSelected = option.value === selected;
          return (
            <Pressable
              key={option.value}
              onPress={() => onSelect(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: isSelected }}
              style={[styles.chip, vertical && styles.chipVertical, isSelected && styles.chipSelected]}
            >
              <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>{option.label}</Text>
              {option.hint ? (
                <Text style={[styles.hint, isSelected && styles.chipTextSelected]}>{option.hint}</Text>
              ) : null}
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
    column: { gap: spacing.sm },
    chip: {
      minHeight: touchTarget,
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: colors.surfaceVariant,
    },
    chipVertical: { alignSelf: 'stretch' },
    chipSelected: { backgroundColor: colors.primaryContainer },
    chipText: { ...typography.label, color: colors.onBackground },
    chipTextSelected: { color: colors.onPrimaryContainer },
    hint: { ...typography.bodySmall, color: colors.onSurfaceMuted },
  });
}
