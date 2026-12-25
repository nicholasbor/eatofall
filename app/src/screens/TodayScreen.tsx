// Today (docs/product-spec.md, screen 3): the day bar (planned calories and
// macros against the target), today's meals, and the choices that generate them.

import { router, useFocusEffect } from 'expo-router';
import { type ComponentRef, Fragment, useCallback, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import * as api from '../api';
import type { Batch, Flag, MealPlan, MealSource, Slot } from '../api';
import { Card } from '../components/Card';
import { ChipGroup, type ChipOption } from '../components/ChipGroup';
import { DaySummary } from '../components/DaySummary';
import { GoalEndCard } from '../components/GoalEndCard';
import { MealRow } from '../components/MealRow';
import { Notice } from '../components/Notice';
import { PrimaryButton } from '../components/PrimaryButton';
import { Screen } from '../components/Screen';
import { SecondaryButton } from '../components/SecondaryButton';
import { TextButton } from '../components/TextButton';
import { TextField } from '../components/TextField';
import { portionNote, portionsOn } from '../logic/batch';
import { goalEnd } from '../logic/goalEnd';
import { dailyTarget } from '../logic/profile';
import { capitalise, slotLabel } from '../logic/recipes';
import { findSavedPlan, PLANNING_TIME_MS } from '../logic/savedPlan';
import { blockedMessage, formatKcal } from '../logic/targetMessages';
import { longDate } from '../logic/today';
import { messageFrom, useAccount } from '../state/AccountContext';
import { useToday } from '../state/useToday';
import { cachePlan, clearCachedPlan, loadCachedPlan } from '../storage/planStorage';
import { useTheme, type Theme } from '../theme';

const SOURCES: ChipOption<MealSource>[] = [
  { value: 'pantry', label: 'My pantry' },
  { value: 'any', label: 'Any ingredients' },
];

/** Something the user should know: 'pantry_short' comes with a button to the pantry. */
interface Problem {
  kind: 'error' | 'offline' | 'pantry_short';
  message: string;
  /** The meal that couldn't be swapped, so the message can sit under it. */
  meal?: string;
}

/** Names one meal of the day: "snack 2". */
const mealKey = (meal: { slot: Slot; position: number }) => `${meal.slot} ${meal.position}`;

const STYLES: ChipOption<'any' | 'batch'>[] = [
  { value: 'any', label: 'Any' },
  { value: 'batch', label: 'Batch-friendly' },
];

/** Says which choices a swap will use, while they are out of sight. */
function swapsUse(source: MealSource, style: 'any' | 'batch', ideas: string): string {
  const choices = [
    source === 'pantry' ? 'your pantry' : 'any ingredients',
    style === 'batch' ? 'batch-friendly recipes' : null,
    ideas.trim() ? `“${ideas.trim()}”` : null,
  ];
  return `Swaps use ${choices.filter(Boolean).join(', ')}.`;
}

export function TodayScreen() {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const today = useToday();
  const { userId, account } = useAccount();

  // undefined = still loading; null = nothing generated for today yet
  const [plan, setPlan] = useState<MealPlan | null | undefined>(undefined);
  const [pantrySize, setPantrySize] = useState<number | null>(null);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [error, setError] = useState<Problem | null>(null);
  // What is being planned: the whole day, or the key of the meal being swapped
  const [planning, setPlanning] = useState<'day' | string | null>(null);
  // The connection dropped while planning, and we're looking for the saved plan
  const [checking, setChecking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [source, setSource] = useState<MealSource>('pantry');
  const [ideas, setIdeas] = useState('');
  const [style, setStyle] = useState<'any' | 'batch'>('any');
  // With meals already planned, the choices wait behind a button
  const [choosing, setChoosing] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const justToggled = useRef(false);
  const planHeading = useRef<ComponentRef<typeof Text>>(null);
  const swapLine = useRef<ComponentRef<typeof Text>>(null);
  const [batches, setBatches] = useState<Batch[]>([]);

  /** Shows the day's plan and keeps a copy on the phone. */
  const showPlan = useCallback(
    (newPlan: MealPlan | null) => {
      setPlan(newPlan);
      // Without the copy, only reading offline stops working
      (newPlan ? cachePlan(userId, newPlan) : clearCachedPlan()).catch(() => undefined);
    },
    [userId],
  );

  const load = useCallback(async () => {
    // The phone's copy shows straight away, until the real one arrives
    const cached = await loadCachedPlan(userId, today).catch(() => null);
    if (cached) setPlan((shown) => shown ?? cached);
    try {
      const [newPlan, pantry, newBatches] = await Promise.all([
        api.getMealPlan(today),
        api.getPantry(),
        api.getBatches(today),
      ]);
      showPlan(newPlan);
      setPantrySize(pantry.length);
      setBatches(newBatches);
      setError(null);
    } catch (e) {
      const offline = cached !== null && e instanceof api.ApiError && e.code === 'network';
      setError(
        offline
          ? { kind: 'offline', message: 'You’re offline. These are the meals saved on this phone.' }
          : { kind: 'error', message: messageFrom(e) },
      );
    }
  }, [today, userId, showPlan]);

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

  /** Plans the whole day, or finds a replacement for one meal of it. */
  async function onGenerate(meal?: { slot: Slot; position: number }) {
    const started = Date.now();
    const key = meal && mealKey(meal);
    setPlanning(key ?? 'day');
    setError(null);
    setFlags([]);
    try {
      const swap = meal && plan ? { plan_id: plan.plan_id, slot: meal.slot, position: meal.position } : undefined;
      const result = await api.generateMeals(
        today,
        { source, ideas: ideas.trim(), batch_friendly: style === 'batch' },
        swap,
      );
      setFlags(result.flags);
      setChoosing(false);
      showPlan(await api.getMealPlan(today));
    } catch (e) {
      const problem = e instanceof api.ApiError ? e : null;
      if (problem?.code === 'network') {
        await onDropped(started, key);
        return;
      }
      setFlags(problem?.flags ?? []);
      // The pantry can't reach the target: the message says what to add
      setError({
        kind: problem?.code === 'pantry_short' && source === 'pantry' ? 'pantry_short' : 'error',
        message: messageFrom(e),
        meal: key,
      });
    } finally {
      setPlanning(null);
    }
  }

  /** The backend may have finished without us, so look before calling it a failure. */
  async function onDropped(started: number, meal?: string) {
    setChecking(true);
    const check = await findSavedPlan(() => api.getMealPlan(today), {
      previousId: plan?.plan_id ?? null,
      until: started + PLANNING_TIME_MS,
    });
    setChecking(false);
    if (check.status === 'saved') {
      showPlan(check.plan);
      setChoosing(false);
    } else {
      const message =
        check.status === 'unknown'
          ? 'You’re offline, so we can’t tell if the new meals were saved. When you’re back online, pull down to refresh before planning again.'
          : 'The connection dropped before the new meals were ready. Please try again.';
      setError({ kind: 'error', message, meal });
    }
  }

  function choose(open: boolean) {
    justToggled.current = true;
    setChoosing(open);
  }

  /**
   * Runs once the choices, or the button that replaces them, are on screen.
   * Moves a screen reader there, because the button it was on has gone.
   */
  async function onToggled(line: ComponentRef<typeof Text> | null) {
    if (!justToggled.current) return;
    justToggled.current = false;
    if (line) AccessibilityInfo.sendAccessibilityEvent(line, 'focus');
    const still = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
    scroll.current?.scrollToEnd({ animated: !still });
  }

  const target = account.profile ? dailyTarget(account.profile, today) : null;
  const end = account.profile ? goalEnd(account.profile, today) : null;
  const plannedFor = plan?.plan_date === today ? plan : null;
  const portions = portionsOn(batches, today);
  // Set aside after today's meals were planned, so not part of them yet
  const waiting = portions.filter(
    (p) => !plannedFor?.meals.some((m) => m.batch?.batch_id === p.batch.batch_id && m.slot === p.slot),
  );
  const targetMoved = !!plannedFor && !!target?.ok && Math.abs(plannedFor.target.kcal - target.target_kcal) >= 10;
  const snackCount = plannedFor?.meals.filter((m) => m.slot === 'snack').length ?? 0;

  return (
    <Screen title={longDate(today)} quietTitle tab onRefresh={onRefresh} refreshing={refreshing} scrollRef={scroll}>
      {target?.ok ? (
        <DaySummary target={{ kcal: target.target_kcal, ...target.macros }} plan={plannedFor} />
      ) : end ? (
        <GoalEndCard end={end} today={today} />
      ) : (
        <Card title="Your goal needs an update">
          <Text style={styles.body}>
            Meals can’t be planned until it’s safe again.{' '}
            {target && account.profile ? blockedMessage(target.errors, account.profile.units) : null}
          </Text>
          <SecondaryButton label="Open my profile" onPress={() => router.push('/profile')} />
        </Card>
      )}

      {/* Above the meals, so it's seen before they are read */}
      {error?.kind === 'offline' ? <Notice text={error.message} /> : null}

      {/* With no safe target, the meals' own numbers still show */}
      {plannedFor && !target?.ok ? <DaySummary target={null} plan={plannedFor} /> : null}

      {plannedFor ? (
        <View>
          {plannedFor.meals.map((meal) => (
            // A Fragment groups the row and its message without adding a box around them
            <Fragment key={mealKey(meal)}>
              <MealRow
                recipe={meal.recipe}
                slot={meal.slot}
                label={slotLabel(meal.slot, meal.position, snackCount)}
                note={meal.batch ? portionNote(meal.recipe, meal.batch.cooked_on, today) : undefined}
                onSwap={target?.ok && !meal.batch ? () => void onGenerate(meal) : undefined}
                swapping={planning === mealKey(meal)}
                swapDisabled={planning !== null}
              />
              {error?.meal === mealKey(meal) ? (
                <View style={styles.underMeal}>
                  <ProblemNotice problem={error} />
                </View>
              ) : null}
            </Fragment>
          ))}
          {targetMoved ? (
            <Text style={styles.muted}>
              These meals were planned for {formatKcal(plannedFor.target.kcal)} kcal, before your target changed.
            </Text>
          ) : null}
        </View>
      ) : null}

      {waiting.length > 0 ? (
        <View>
          <Text style={[styles.title, styles.sectionTitle]} accessibilityRole="header">
            Batch portions for today
          </Text>
          {waiting.map((p) => (
            <MealRow
              key={`${p.batch.batch_id} ${p.slot}`}
              recipe={p.batch.recipe}
              slot={p.slot}
              label={capitalise(p.slot)}
              note={portionNote(p.batch.recipe, p.batch.cooked_on, today)}
            />
          ))}
          <Text style={styles.muted}>
            {plannedFor
              ? 'Not in today’s meals yet. Plan different meals to fit the rest of the day around them.'
              : 'The rest of the day will be planned around them.'}
          </Text>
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

      {error && error.kind !== 'offline' && !error.meal ? <ProblemNotice problem={error} /> : null}

      {planning ? (
        <View style={styles.working} accessibilityLiveRegion="polite">
          <ActivityIndicator color={theme.colors.primary} />
          <Text style={styles.workingText}>
            {checking
              ? 'The connection dropped. Checking if your meals were saved.'
              : planning !== 'day'
                ? 'Finding a different meal. The others stay as they are.'
                : 'Planning your meals. This can take up to a minute.'}
          </Text>
        </View>
      ) : plan === undefined ? (
        error ? (
          <SecondaryButton label="Try again" onPress={load} />
        ) : (
          <ActivityIndicator color={theme.colors.primary} />
        )
      ) : end ? null : plannedFor && !choosing ? ( // nothing to plan until the next goal is chosen
        <View style={styles.planAgain} onLayout={() => void onToggled(swapLine.current)}>
          <SecondaryButton label="Plan different meals" onPress={() => choose(true)} disabled={!target?.ok} quiet />
          {target?.ok ? (
            <Text ref={swapLine} style={styles.muted}>
              {swapsUse(source, style, ideas)}
            </Text>
          ) : null}
        </View>
      ) : (
        <View style={styles.planner} onLayout={() => void onToggled(planHeading.current)}>
          {plannedFor ? (
            <Text ref={planHeading} style={styles.title} accessibilityRole="header">
              Plan different meals
            </Text>
          ) : null}
          <ChipGroup label="Cook with" options={SOURCES} selected={source} onSelect={setSource} />
          {source === 'pantry' && pantrySize === 0 ? (
            <>
              <Text style={styles.body}>
                Your pantry is empty. Add the food you have at home, or cook with any ingredients.
              </Text>
              <PrimaryButton label="Add food to your pantry" onPress={() => router.navigate('/pantry')} />
            </>
          ) : (
            <>
              {source === 'any' ? (
                <Text style={styles.muted}>
                  Uses common supermarket ingredients, so you may need to shop. Your food preferences still apply.
                </Text>
              ) : null}
              {plannedFor ? <Text style={styles.muted}>Swapping a meal uses these choices too.</Text> : null}
              <ChipGroup label="Recipes" options={STYLES} selected={style} onSelect={setStyle} />
              {style === 'batch' ? (
                <Text style={styles.muted}>Lunches and dinners that keep and reheat well.</Text>
              ) : null}
              <TextField
                label="What do you feel like? (optional)"
                value={ideas}
                onChangeText={setIdeas}
                placeholder="e.g. tacos for dinner"
                maxLength={api.MAX_IDEAS_LENGTH}
                inputProps={{ returnKeyType: 'done' }}
              />
              <PrimaryButton
                label={plannedFor ? 'Generate new meals' : 'Generate today’s meals'}
                onPress={() => void onGenerate()}
                disabled={!target?.ok}
              />
            </>
          )}
          {plannedFor ? <TextButton label="Keep today’s meals" onPress={() => choose(false)} /> : null}
        </View>
      )}
    </Screen>
  );
}

function ProblemNotice({ problem }: { problem: Problem }) {
  return problem.kind === 'pantry_short' ? (
    <Notice
      text={problem.message}
      actionLabel="Add food to your pantry"
      onAction={() => router.navigate('/pantry')}
    />
  ) : (
    <Notice kind="error" text={problem.message} />
  );
}

function makeStyles({ colors, typography, spacing }: Theme) {
  return StyleSheet.create({
    body: { ...typography.body, color: colors.onBackground },
    title: { ...typography.title, color: colors.onBackground },
    muted: { ...typography.bodySmall, color: colors.onSurfaceMuted },
    sectionTitle: { paddingBottom: spacing.md },
    underMeal: { paddingBottom: spacing.lg },
    planAgain: { gap: spacing.md },
    planner: { gap: spacing.lg },
    working: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    workingText: { ...typography.body, color: colors.onBackground, flex: 1 },
  });
}
