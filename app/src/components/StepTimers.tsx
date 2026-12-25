import { useRef } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import type { Recipe } from '../api';
import { findTimes, type StepTime } from '../logic/stepTimes';
import { useTimers } from '../state/TimersContext';
import { useTheme, type Theme } from '../theme';
import { SecondaryButton } from './SecondaryButton';
import { TextButton } from './TextButton';

interface Props {
  recipe: Recipe;
  servings: number;
  step: number;
  /** The first ingredient the step names, which names the timer. */
  ingredient: string | null;
}

/** A second tap this soon is a double tap, not a wish for two timers. */
const DOUBLE_TAP_MS = 700;

/** "Start 12 min timer" for each time in a step. Nothing if it has none. */
export function StepTimers({ recipe, servings, step, ingredient }: Props) {
  const styles = makeStyles(useTheme());
  const { timers, allowed, start } = useTimers();
  const startedAt = useRef(0);
  const times = findTimes(recipe.steps[step]);
  if (times.length === 0) return null;

  function startOne({ seconds, label }: StepTime) {
    if (Date.now() - startedAt.current < DOUBLE_TAP_MS) return;
    startedAt.current = Date.now();
    start({ recipe, servings, step, ingredient, seconds, label });
  }

  return (
    <View style={styles.all}>
      {times.map((time) => {
        const running = timers.some(
          (timer) => timer.recipe.recipe_id === recipe.recipe_id && timer.step === step && timer.label === time.label,
        );
        return (
          <View key={time.label} style={styles.time}>
            <SecondaryButton
              large
              quiet={running}
              label={`Start ${running ? 'another ' : ''}${time.timer_label} timer`}
              onPress={() => startOne(time)}
            />
            {time.label !== time.timer_label ? (
              <Text style={styles.range}>The step says {time.label}. You can add time when it ends.</Text>
            ) : null}
          </View>
        );
      })}
      {allowed === false && timers.length > 0 ? (
        <View style={styles.off}>
          <Text style={styles.range}>Notifications are off, so timers only go off while EATOFALL is open.</Text>
          <View style={styles.settings}>
            <TextButton label="Open phone settings" onPress={() => void Linking.openSettings()} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function makeStyles({ colors, typography, spacing }: Theme) {
  return StyleSheet.create({
    all: { gap: spacing.md },
    time: { gap: spacing.xs },
    off: { alignItems: 'flex-start' },
    settings: { marginLeft: -spacing.md }, // lines its words up with the text above
    range: { ...typography.bodySmall, color: colors.onSurfaceMuted },
  });
}
