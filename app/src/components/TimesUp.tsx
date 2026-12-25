import { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  AppState,
  KeyboardAvoidingView,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { endedAgo, finishedTimers, MINUTE, nameForScreen } from '../logic/timers';
import { VIBRATION } from '../state/timerAlarms';
import { useNow, useTimers } from '../state/TimersContext';
import { useTheme, type Theme } from '../theme';
import { AddTime } from './AddTime';
import { PrimaryButton } from './PrimaryButton';

/** Covers any screen when a timer ends, and stays until each one gets Done or more time. */
export function TimesUp() {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const insets = useSafeAreaInsets();
  const { timers, add, remove } = useTimers();
  const now = useNow(timers.some((timer) => timer.ends_at !== null));
  const finished = finishedTimers(timers, now);

  // Buzz once for each end. The sound comes from the alarm (timerAlarms.ts).
  const announced = useRef(new Set<string>());
  useEffect(() => {
    const fresh = finished.filter((timer) => !announced.current.has(`${timer.id} ${timer.ends_at}`));
    if (fresh.length === 0) return;
    fresh.forEach((timer) => announced.current.add(`${timer.id} ${timer.ends_at}`));
    AccessibilityInfo.announceForAccessibility(`Time’s up. ${fresh.map((timer) => timer.name).join('. ')}`);
    // Not for one that ended while the app was closed: the phone buzzed then
    const justNow = fresh.some((timer) => now - timer.ends_at! < MINUTE / 6);
    if (justNow && AppState.currentState === 'active') Vibration.vibrate(VIBRATION);
  });

  return (
    <Modal
      visible={finished.length > 0}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      // The phone's Back button does nothing here, so a timer is never lost by accident
      onRequestClose={() => undefined}
    >
      <KeyboardAvoidingView behavior="padding" style={styles.scrim}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + theme.spacing.xl }]}>
          <Text style={styles.title} accessibilityRole="header">
            Time’s up
          </Text>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.list}>
            {finished.map((timer) => (
              <View key={timer.id} style={styles.timer}>
                <View>
                  <Text style={styles.name}>{nameForScreen(timer)}</Text>
                  <Text style={styles.detail}>{timer.recipe.name}</Text>
                  <Text style={styles.detail}>
                    {[`The step says ${timer.label}`, endedAgo(timer, now) ? `ended ${endedAgo(timer, now)}` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                <Text style={styles.detail}>Not ready yet? Add time from now.</Text>
                <AddTime name={timer.name} onAdd={(minutes) => add(timer.id, minutes)} />
                <PrimaryButton
                  large
                  label="Done"
                  accessibilityLabel={`Done with ${timer.name}`}
                  onPress={() => {
                    Vibration.cancel();
                    remove(timer.id);
                  }}
                />
              </View>
            ))}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function makeStyles({ colors, typography, spacing, radius }: Theme) {
  return StyleSheet.create({
    scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
    sheet: {
      maxHeight: '90%',
      paddingTop: spacing.xl,
      gap: spacing.lg,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      backgroundColor: colors.background,
    },
    title: { ...typography.headline, color: colors.onBackground, paddingHorizontal: spacing.xl },
    list: { paddingHorizontal: spacing.xl, gap: spacing.md },
    timer: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface },
    name: { ...typography.title, color: colors.onBackground },
    detail: { ...typography.bodySmall, color: colors.onSurfaceMuted },
  });
}
