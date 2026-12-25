import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { activeTimers, clockText, nameForScreen, remaining, type Timer } from '../logic/timers';
import { useNow, useTimers } from '../state/TimersContext';
import { useTheme, type Theme } from '../theme';
import { AddTime } from './AddTime';
import { IconButton } from './IconButton';
import { SecondaryButton } from './SecondaryButton';

interface Props {
  /** The recipe on screen. A timer from another one also shows its recipe. */
  recipeId: number;
  onOpen: (timer: Timer) => void;
}

/** Every timer that hasn't ended, soonest first. Tap one to go back to its step. */
export function TimerTray({ recipeId, onOpen }: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { timers, pause, resume, add, remove } = useTimers();
  const now = useNow(timers.some((timer) => timer.ends_at !== null));
  /** The timer whose options are showing, and the order of the rows when they opened. */
  const [options, setOptions] = useState<{ id: string; order: string[] } | null>(null);
  let active = activeTimers(timers, now);
  const openId = active.some((timer) => timer.id === options?.id) ? options!.id : null;
  if (options && openId) {
    // Adding time doesn't move the rows while you're tapping. They sort again when you close it.
    const place = (timer: Timer) => (options.order.includes(timer.id) ? options.order.indexOf(timer.id) : active.length);
    active = [...active].sort((a, b) => place(a) - place(b));
  }
  if (active.length === 0) return null;

  return (
    <View style={[styles.tray, openId !== null && styles.trayOpen]}>
      <ScrollView keyboardShouldPersistTaps="handled">
        {active.map((timer, index) => {
          const paused = timer.paused_ms !== null;
          const open = timer.id === openId;
          const left = clockText(remaining(timer, now));
          return (
            <View key={timer.id} style={index > 0 && styles.divider}>
              <View style={styles.row}>
                <Pressable
                  onPress={() => onOpen(timer)}
                  accessibilityRole="button"
                  accessibilityLabel={`${timer.name}, ${timer.recipe.name}, ${left} left${paused ? ', paused' : ''}`}
                  accessibilityHint="Goes to its step"
                  android_ripple={{ color: theme.colors.primary }}
                  style={styles.main}
                >
                  <Text style={[styles.clock, paused && styles.clockPaused]}>{left}</Text>
                  <View style={styles.words}>
                    <Text style={styles.name}>{nameForScreen(timer)}</Text>
                    {paused || timer.recipe.recipe_id !== recipeId ? (
                      <Text style={styles.detail} numberOfLines={1}>
                        {[paused ? 'Paused' : null, timer.recipe.recipe_id !== recipeId ? timer.recipe.name : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
                <IconButton
                  icon={paused ? 'play' : 'pause'}
                  label={`${paused ? 'Resume' : 'Pause'} ${timer.name}`}
                  color={theme.colors.onPrimaryContainer}
                  onPress={() => (paused ? resume(timer.id) : pause(timer.id))}
                />
                <IconButton
                  icon={open ? 'chevron-down' : 'ellipsis-horizontal'}
                  label={`${open ? 'Hide' : 'Show'} options for ${timer.name}`}
                  color={theme.colors.onPrimaryContainer}
                  onPress={() => setOptions(open ? null : { id: timer.id, order: active.map((t) => t.id) })}
                />
              </View>
              {open ? (
                <View style={styles.options}>
                  <AddTime quiet name={timer.name} onAdd={(minutes) => add(timer.id, minutes)} />
                  <SecondaryButton
                    quiet
                    label="Cancel timer"
                    accessibilityLabel={`Cancel ${timer.name}`}
                    onPress={() => {
                      setOptions(null);
                      remove(timer.id);
                    }}
                  />
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

function makeStyles({ colors, typography, spacing, touchTarget }: Theme) {
  return StyleSheet.create({
    // About three timers tall; more scroll. The step above always keeps some room.
    tray: { maxHeight: touchTarget * 4, backgroundColor: colors.primaryContainer },
    trayOpen: { maxHeight: touchTarget * 6 },
    divider: { borderTopWidth: 1, borderTopColor: colors.outline },
    row: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.sm },
    main: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: touchTarget + spacing.sm,
      paddingLeft: spacing.xl,
      paddingVertical: spacing.xs,
    },
    clock: { ...typography.title, color: colors.onPrimaryContainer, minWidth: spacing.xxxl + spacing.md },
    clockPaused: { fontFamily: typography.body.fontFamily },
    words: { flex: 1 },
    name: { ...typography.label, color: colors.onPrimaryContainer },
    detail: { ...typography.bodySmall, color: colors.onPrimaryContainer },
    options: { paddingHorizontal: spacing.xl, paddingVertical: spacing.sm, gap: spacing.sm },
  });
}
