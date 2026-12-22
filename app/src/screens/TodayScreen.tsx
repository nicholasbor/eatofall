// Today (docs/product-spec.md, screen 3): the daily target, today's meals and
// the button that generates them.

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import * as api from '../api';
import type { Flag, MealPlan } from '../api';
import { Card } from '../components/Card';
import { MacroRow } from '../components/MacroRow';
import { Notice } from '../components/Notice';
import { PrimaryButton } from '../components/PrimaryButton';
import { RecipeRow } from '../components/RecipeRow';
import { Screen } from '../components/Screen';
import { SecondaryButton } from '../components/SecondaryButton';
import { dailyTarget } from '../logic/profile';
import { capitalise, slotLabel } from '../logic/recipes';
import { formatKcal } from '../logic/targetMessages';
import { longDate } from '../logic/today';
import { messageFrom, useAccount } from '../state/AccountContext';
import { useToday } from '../state/useToday';
import { useTheme, type Theme } from '../theme';

export function TodayScreen() {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const today = useToday();
  const { account } = useAccount();

  // undefined = still loading; null = nothing generated for today yet
  const [plan, setPlan] = useState<MealPlan | null | undefined>(undefined);
  const [pantrySize, setPantrySize] = useState<number | null>(null);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [newPlan, pantry] = await Promise.all([api.getMealPlan(today), api.getPantry()]);
      setPlan(newPlan);
      setPantrySize(pantry.length);
      setError(null);
    } catch (e) {
      setError(messageFrom(e));
    }
  }, [today]);

  // Runs each time this tab is shown, so likes and pantry changes made elsewhere appear
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function onGenerate() {
    setGenerating(true);
    setError(null);
    setFlags([]);
    try {
      const result = await api.generateMeals(today);
      setFlags(result.flags);
      setPlan(await api.getMealPlan(today));
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setGenerating(false);
    }
  }

  const target = account.profile ? dailyTarget(account.profile, today) : null;
  const plannedFor = plan?.plan_date === today ? plan : null;
  const targetMoved = !!plannedFor && !!target?.ok && Math.abs(plannedFor.target.kcal - target.target_kcal) >= 10;
  const snackCount = plannedFor?.meals.filter((m) => m.slot === 'snack').length ?? 0;

  return (
    <Screen title="Today" subtitle={longDate(today)} tab onRefresh={onRefresh} refreshing={refreshing}>
      {target?.ok ? (
        <Card>
          <View>
            <Text style={styles.display}>{formatKcal(target.target_kcal)}</Text>
            <Text style={styles.caption}>kcal target</Text>
          </View>
          <MacroRow macros={target.macros} />
        </Card>
      ) : (
        <Card title="Your goal needs an update">
          <Text style={styles.body}>
            Your current goal doesn’t give a safe target for today. Check your weight, goal weight and date.
          </Text>
          <SecondaryButton label="Open my profile" onPress={() => router.push('/profile')} />
        </Card>
      )}

      {plannedFor ? (
        <View style={styles.meals}>
          <Text style={styles.title} accessibilityRole="header">
            Today’s meals
          </Text>
          {plannedFor.meals.map((meal) => (
            <RecipeRow
              key={`${meal.slot} ${meal.position}`}
              recipe={meal.recipe}
              label={slotLabel(meal.slot, meal.position, snackCount)}
            />
          ))}
          <View style={styles.total}>
            <Text style={styles.titleSmall}>Total {formatKcal(plannedFor.totals.kcal)} kcal</Text>
            <MacroRow macros={plannedFor.totals} />
          </View>
          {targetMoved ? (
            <Text style={styles.muted}>
              These meals were planned for {formatKcal(plannedFor.target.kcal)} kcal, before your target changed.
            </Text>
          ) : null}
        </View>
      ) : null}

      {flags.length > 0 ? (
        <View>
          <Text style={styles.muted}>Left out of today’s meals:</Text>
          {flags.map((flag) => (
            <Text key={flag.name} style={styles.muted}>
              {capitalise(flag.name)} ({flag.detail.charAt(0).toLowerCase() + flag.detail.slice(1)})
            </Text>
          ))}
        </View>
      ) : null}

      {error ? <Notice kind="error" text={error} /> : null}

      {generating ? (
        <View style={styles.working} accessibilityLiveRegion="polite">
          <ActivityIndicator color={theme.colors.primary} />
          <Text style={styles.workingText}>Planning your meals. This can take up to a minute.</Text>
        </View>
      ) : plan === undefined ? (
        error ? (
          <SecondaryButton label="Try again" onPress={load} />
        ) : (
          <ActivityIndicator color={theme.colors.primary} />
        )
      ) : pantrySize === 0 ? (
        <>
          <Text style={styles.body}>Add the food you have at home, and your meals will be made from it.</Text>
          <PrimaryButton label="Add food to your pantry" onPress={() => router.navigate('/pantry')} />
        </>
      ) : plannedFor ? (
        <SecondaryButton label="Plan different meals" onPress={onGenerate} disabled={!target?.ok} />
      ) : (
        <PrimaryButton label="Generate today’s meals" onPress={onGenerate} disabled={!target?.ok} />
      )}
    </Screen>
  );
}

function makeStyles({ colors, typography, spacing }: Theme) {
  return StyleSheet.create({
    display: { ...typography.display, color: colors.onBackground },
    caption: { ...typography.caption, color: colors.onSurfaceMuted },
    body: { ...typography.body, color: colors.onBackground },
    title: { ...typography.title, color: colors.onBackground },
    titleSmall: { ...typography.titleSmall, color: colors.onBackground },
    muted: { ...typography.bodySmall, color: colors.onSurfaceMuted },
    meals: { gap: spacing.md },
    total: { gap: spacing.xs, paddingHorizontal: spacing.lg, paddingTop: spacing.xs },
    working: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    workingText: { ...typography.body, color: colors.onBackground, flex: 1 },
  });
}
