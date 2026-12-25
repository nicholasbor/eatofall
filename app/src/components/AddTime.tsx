import { useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';

import { MAX_ADD_MINUTES, parseMinutes } from '../logic/timers';
import { useTheme, type Theme } from '../theme';
import { Notice } from './Notice';
import { SecondaryButton } from './SecondaryButton';
import { TextField } from './TextField';

interface Props {
  /** Whose time it is, for screen readers. */
  name: string;
  onAdd: (minutes: number) => unknown;
  /** Grey-green buttons, where the background is already mint. */
  quiet?: boolean;
}

/** +1, +3 and +5 minutes, or your own number. */
export function AddTime({ name, onAdd, quiet }: Props) {
  const styles = makeStyles(useTheme());
  const [custom, setCustom] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);

  function addCustom() {
    const minutes = parseMinutes(custom ?? '');
    setInvalid(minutes === null);
    if (minutes === null) return;
    Keyboard.dismiss();
    setCustom(null);
    onAdd(minutes);
  }

  return (
    <View style={styles.all}>
      <View style={styles.row}>
        {[1, 3, 5].map((minutes) => (
          <View key={minutes} style={styles.button}>
            <SecondaryButton
              tight
              quiet={quiet}
              label={`+${minutes} min`}
              accessibilityLabel={`Add ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} to ${name}`}
              onPress={() => onAdd(minutes)}
            />
          </View>
        ))}
        <View style={styles.button}>
          <SecondaryButton
            tight
            quiet
            label="Custom"
            accessibilityLabel={`Add a custom time to ${name}`}
            onPress={() => {
              setCustom(custom === null ? '' : null);
              setInvalid(false);
            }}
          />
        </View>
      </View>
      {custom !== null ? (
        <View style={styles.custom}>
          <View style={styles.field}>
            <TextField
              label="Add"
              unit="minutes"
              value={custom}
              onChangeText={setCustom}
              keyboardType="number-pad"
              maxLength={3}
              inputProps={{ autoFocus: true, onSubmitEditing: addCustom, returnKeyType: 'done' }}
            />
          </View>
          <View style={styles.button}>
            <SecondaryButton quiet={quiet} label="Add time" onPress={addCustom} />
          </View>
        </View>
      ) : null}
      {invalid ? <Notice kind="error" text={`Type a whole number of minutes, from 1 to ${MAX_ADD_MINUTES}.`} /> : null}
    </View>
  );
}

function makeStyles({ spacing, touchTarget }: Theme) {
  return StyleSheet.create({
    all: { gap: spacing.sm },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    button: { flexGrow: 1, minWidth: touchTarget + spacing.lg },
    // On a small phone or with large text, the button moves below the box
    custom: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: spacing.sm },
    field: { flexGrow: 2, flexBasis: touchTarget * 3 },
  });
}
