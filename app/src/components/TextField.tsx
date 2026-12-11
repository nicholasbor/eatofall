import { StyleSheet, Text, TextInput, View, type KeyboardTypeOptions } from 'react-native';

import { useTheme, type Theme } from '../theme';

interface Props {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  /** Shown inside the box when it's empty, e.g. "DD/MM/YYYY". */
  placeholder?: string;
  /** Shown after the box, e.g. "kg". */
  unit?: string;
  keyboardType?: KeyboardTypeOptions;
}

/** A labelled text box with an optional unit after it. */
export function TextField({ label, value, onChangeText, placeholder, unit, keyboardType }: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.colors.onSurfaceMuted}
          keyboardType={keyboardType}
          accessibilityLabel={unit ? `${label} in ${unit}` : label}
        />
        {unit ? <Text style={styles.unit}>{unit}</Text> : null}
      </View>
    </View>
  );
}

function makeStyles({ colors, typography, spacing, radius, touchTarget }: Theme) {
  return StyleSheet.create({
    field: { gap: spacing.sm, flex: 1 },
    label: { ...typography.label, color: colors.onSurfaceMuted },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    input: {
      ...typography.body,
      flex: 1,
      minHeight: touchTarget,
      paddingHorizontal: spacing.md,
      borderRadius: radius.sm,
      backgroundColor: colors.surfaceVariant,
      color: colors.onBackground,
    },
    unit: { ...typography.body, color: colors.onSurfaceMuted },
  });
}
