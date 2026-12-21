import { Pressable, StyleSheet, Text, TextInput, type TextInputProps, View, type KeyboardTypeOptions } from 'react-native';

import { useTheme, type Theme } from '../theme';

interface Props {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  /** Shown inside the box when it's empty, e.g. "DD/MM/YYYY". */
  placeholder?: string;
  /** Shown after the box, e.g. "kg". */
  unit?: string;
  /** If given, the unit becomes a button (e.g. tap "kg" to switch to lb). */
  onUnitPress?: () => void;
  /** What the unit button does, for screen readers, e.g. "Switch to pounds". */
  unitPressLabel?: string;
  keyboardType?: KeyboardTypeOptions;
  maxLength?: number;
  /** Anything else React Native's TextInput accepts, e.g. secureTextEntry. */
  inputProps?: TextInputProps;
}

/** A labelled text box with an optional unit after it. */
export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  unit,
  onUnitPress,
  unitPressLabel,
  keyboardType,
  maxLength,
  inputProps,
}: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        <TextInput
          {...inputProps}
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.colors.onSurfaceMuted}
          keyboardType={keyboardType}
          maxLength={maxLength}
          accessibilityLabel={unit ? `${label} in ${unit}` : label}
        />
        {unit && onUnitPress ? (
          <Pressable
            onPress={onUnitPress}
            accessibilityRole="button"
            accessibilityLabel={unitPressLabel}
            android_ripple={{ color: theme.colors.primary }}
            style={styles.unitButton}
          >
            <Text style={styles.unitButtonText}>{unit} ⇄</Text>
          </Pressable>
        ) : unit ? (
          <Text style={styles.unit}>{unit}</Text>
        ) : null}
      </View>
    </View>
  );
}

function makeStyles({ colors, typography, spacing, radius, touchTarget }: Theme) {
  return StyleSheet.create({
    field: { gap: spacing.sm, flex: 1, minWidth: 0 },
    label: { ...typography.label, color: colors.onSurfaceMuted },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    input: {
      ...typography.body,
      flex: 1,
      minWidth: 0, // lets three boxes share a narrow row
      minHeight: touchTarget,
      paddingHorizontal: spacing.md,
      borderRadius: radius.sm,
      backgroundColor: colors.surfaceVariant,
      color: colors.onBackground,
    },
    unit: { ...typography.body, color: colors.onSurfaceMuted },
    unitButton: {
      minHeight: touchTarget,
      minWidth: touchTarget,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: spacing.md,
      borderRadius: radius.sm,
      backgroundColor: colors.primaryContainer,
      overflow: 'hidden',
    },
    unitButtonText: { ...typography.label, color: colors.onPrimaryContainer },
  });
}
