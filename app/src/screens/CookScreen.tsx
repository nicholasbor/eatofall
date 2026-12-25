// Cooking (docs/product-spec.md, screen 5): one large step at a time. The step
// is saved on the phone each time it changes, so you can leave and come back.

import { useKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomBar } from '../components/BottomBar';
import { IconButton } from '../components/IconButton';
import { Notice } from '../components/Notice';
import { PrimaryButton } from '../components/PrimaryButton';
import { Screen } from '../components/Screen';
import { SecondaryButton } from '../components/SecondaryButton';
import { StepTimers } from '../components/StepTimers';
import { TimerTray } from '../components/TimerTray';
import { NOT_STARTED, type Cooking } from '../logic/cooking';
import { capitalise, formatGrams, gramsForServings } from '../logic/recipes';
import { ingredientsByStep } from '../logic/stepIngredients';
import type { Timer } from '../logic/timers';
import { useAccount } from '../state/AccountContext';
import { useTimers } from '../state/TimersContext';
import { useCooking } from '../state/useCooking';
import { loadCooking, saveCooking } from '../storage/cookingStorage';
import { useTheme, type Theme } from '../theme';

/** Finish sits where Next was. A tap this soon after Next is a double tap, not a wish to finish. */
const DOUBLE_TAP_MS = 700;

export function CookScreen({ recipeId }: { recipeId: number }) {
  const theme = useTheme();
  const { userId } = useAccount();
  const { cooking, change, forget } = useCooking(recipeId);
  const { timers, stopRecipe } = useTimers();

  function finish() {
    forget();
    router.dismissAll(); // back to the tab you came from
  }

  function askThenFinish() {
    const running = timers.filter((timer) => timer.recipe.recipe_id === recipeId).length;
    if (running === 0) return finish();
    Alert.alert(
      running === 1 ? 'Keep the timer running?' : 'Keep the timers running?',
      running === 1 ? '1 timer for this recipe hasn’t ended yet.' : `${running} timers for this recipe haven’t ended yet.`,
      [
        { text: 'Go back', style: 'cancel' },
        {
          text: running === 1 ? 'Stop it' : 'Stop them',
          onPress: () => {
            stopRecipe(recipeId);
            finish();
          },
        },
        { text: running === 1 ? 'Keep it' : 'Keep them', onPress: finish },
      ],
      { cancelable: true },
    );
  }

  /** Goes to a timer's step, which may be in another recipe, or one you've finished. */
  async function openTimer(timer: Timer) {
    const { recipe, servings, step } = timer;
    if (recipe.recipe_id === recipeId) {
      change((now) => ({ ...now, session: now.session && { ...now.session, step } }));
      return;
    }
    const there = await loadCooking(userId, recipe.recipe_id).catch(() => NOT_STARTED);
    await saveCooking(userId, recipe.recipe_id, { ...there, session: { recipe, servings, ...there.session, step } });
    router.push({ pathname: '/cook/[id]', params: { id: String(recipe.recipe_id) } });
  }

  if (!cooking) {
    return (
      <Screen title="Cooking" back>
        <ActivityIndicator color={theme.colors.primary} />
      </Screen>
    );
  }
  if (!cooking.session) {
    return (
      <Screen title="Cooking" back>
        <Notice
          kind="info"
          text="Open the recipe and tap Start cooking."
          actionLabel="Open the recipe"
          onAction={() => router.replace({ pathname: '/recipe/[id]', params: { id: String(recipeId) } })}
        />
      </Screen>
    );
  }
  return (
    <Steps
      session={cooking.session}
      onStep={(step) => change((now) => ({ ...now, session: now.session && { ...now.session, step } }))}
      onFinish={askThenFinish}
      onTimer={openTimer}
    />
  );
}

interface StepsProps {
  session: NonNullable<Cooking['session']>;
  onStep: (step: number) => void;
  onFinish: () => void;
  onTimer: (timer: Timer) => void;
}

function Steps({ session: { recipe, servings, step: savedStep }, onStep, onFinish, onTimer }: StepsProps) {
  useKeepAwake(); // the phone doesn't dim or lock while this screen is open
  const theme = useTheme();
  const styles = makeStyles(theme);
  const insets = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [showAll, setShowAll] = useState(false);

  const total = recipe.steps.length;
  const step = Math.min(savedStep, total - 1);
  const last = step === total - 1;
  const byStep = useMemo(() => ingredientsByStep(recipe), [recipe]);

  // With the list open, the phone's Back button closes it instead of leaving
  useEffect(() => {
    if (!showAll) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      setShowAll(false);
      return true; // handled here
    });
    return () => listener.remove();
  }, [showAll]);

  // A new step, or opening the list, starts at the top
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [step, showAll]);

  const changedAt = useRef(0);
  function goTo(next: number) {
    changedAt.current = Date.now();
    // From the list, the step's text is new on screen, which screen readers don't read out by themselves
    if (showAll) AccessibilityInfo.announceForAccessibility(`Step ${next + 1}. ${recipe.steps[next]}`);
    setShowAll(false);
    onStep(next);
  }
  function finish() {
    if (Date.now() - changedAt.current > DOUBLE_TAP_MS) onFinish();
  }

  return (
    <View style={styles.screen}>
      <View style={[styles.top, { paddingTop: insets.top + theme.spacing.sm }]}>
        <View style={styles.topRow}>
          <IconButton icon="close" label="Leave cooking" color={theme.colors.onBackground} onPress={() => router.back()} />
          <View style={styles.fill} />
          <Pressable
            onPress={() => setShowAll(!showAll)}
            accessibilityRole="button"
            accessibilityLabel={`Step ${step + 1} of ${total}. ${showAll ? 'Hide' : 'See'} all steps`}
            accessibilityState={{ expanded: showAll }}
            android_ripple={{ color: theme.colors.primaryContainer }}
            style={styles.allSteps}
          >
            <Text style={styles.count}>
              Step {step + 1} of {total}
            </Text>
            <Text style={styles.link}>{showAll ? 'Hide steps' : 'All steps'}</Text>
          </Pressable>
        </View>
        {/* Decoration: the words above say the same thing */}
        <View style={styles.progress} importantForAccessibility="no-hide-descendants">
          {recipe.steps.map((_, index) => (
            <View key={index} style={[styles.segment, index <= step && styles.segmentDone]} />
          ))}
        </View>
      </View>

      <TimerTray
        recipeId={recipe.recipe_id}
        onOpen={(timer) => {
          setShowAll(false);
          onTimer(timer);
        }}
      />

      <ScrollView ref={scroll} style={styles.fill} contentContainerStyle={styles.content}>
        <Text style={styles.recipeName}>{recipe.name}</Text>
        {showAll ? (
          <View>
            {recipe.steps.map((text, index) => (
              <Pressable
                key={index}
                onPress={() => goTo(index)}
                accessibilityRole="button"
                accessibilityLabel={`Step ${index + 1}. ${text}`}
                accessibilityState={{ selected: index === step }}
                android_ripple={{ color: theme.colors.primaryContainer }}
                style={[styles.listStep, index === step && styles.listStepCurrent]}
              >
                <Text style={styles.listNumber}>{index + 1}</Text>
                <View style={styles.fill}>
                  <Text style={styles.listText}>{text}</Text>
                  {index === step ? <Text style={styles.listHere}>You’re here</Text> : null}
                </View>
              </Pressable>
            ))}
          </View>
        ) : (
          <>
            {/* Screen readers read each new step out */}
            <Text style={styles.instruction} accessibilityLiveRegion="polite">
              {recipe.steps[step]}
            </Text>
            <StepTimers
              key={step}
              recipe={recipe}
              servings={servings}
              step={step}
              ingredient={byStep[step][0]?.ingredient.name ?? null}
            />
            {byStep[step].length > 0 ? (
              <View style={styles.panel}>
                <Text style={styles.panelTitle} accessibilityRole="header">
                  For this step
                </Text>
                {byStep[step].map(({ ingredient, inTotal }) => (
                  <View key={ingredient.food_id} style={styles.ingredient} accessible>
                    <Text style={[styles.ingredientName, styles.fill]}>{capitalise(ingredient.name)}</Text>
                    <Text style={styles.ingredientAmount}>
                      {formatGrams(gramsForServings(ingredient.grams, recipe.servings, servings))}
                      {inTotal ? ' in total' : ''}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      <BottomBar>
        <View style={styles.buttons}>
          <View style={styles.backButton}>
            <SecondaryButton
              quiet
              large
              label="Back"
              onPress={() => (step === 0 ? router.back() : goTo(step - 1))}
            />
          </View>
          <View style={styles.nextButton}>
            <PrimaryButton
              large
              label={last ? 'Finish cooking' : 'Next step'}
              onPress={() => (last ? finish() : goTo(step + 1))}
            />
          </View>
        </View>
      </BottomBar>
    </View>
  );
}

function makeStyles({ colors, typography, spacing, radius, touchTarget }: Theme) {
  return StyleSheet.create({
    fill: { flex: 1 },
    screen: { flex: 1, backgroundColor: colors.background },
    top: { paddingHorizontal: spacing.xl, paddingBottom: spacing.sm, gap: spacing.sm },
    topRow: { flexDirection: 'row', alignItems: 'center', marginLeft: -spacing.md },
    allSteps: { minHeight: touchTarget, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    count: { ...typography.bodySmall, color: colors.onSurfaceMuted },
    link: { ...typography.label, color: colors.primary },
    progress: { flexDirection: 'row', gap: spacing.xs },
    segment: { flex: 1, height: spacing.xs, borderRadius: radius.full, backgroundColor: colors.outline },
    segmentDone: { backgroundColor: colors.primary },
    content: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.xl, gap: spacing.lg },
    recipeName: { ...typography.body, color: colors.onSurfaceMuted },
    instruction: { ...typography.instruction, color: colors.onBackground },
    panel: {
      marginTop: spacing.sm,
      padding: spacing.lg,
      gap: spacing.sm,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
    },
    panelTitle: { ...typography.bodySmall, color: colors.onSurfaceMuted },
    ingredient: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md },
    ingredientName: { ...typography.body, color: colors.onBackground },
    ingredientAmount: { ...typography.titleSmall, color: colors.onBackground },
    listStep: {
      flexDirection: 'row',
      gap: spacing.md,
      minHeight: touchTarget,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
      marginHorizontal: -spacing.lg,
      borderRadius: radius.lg,
      overflow: 'hidden',
    },
    listStepCurrent: { backgroundColor: colors.surface },
    listNumber: { ...typography.titleSmall, color: colors.primary, minWidth: spacing.lg },
    listText: { ...typography.body, color: colors.onBackground },
    listHere: { ...typography.label, color: colors.primary, marginTop: spacing.xs },
    buttons: { flexDirection: 'row', gap: spacing.sm },
    backButton: { flex: 1 },
    nextButton: { flex: 2 },
  });
}
