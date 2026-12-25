// Meal detail (docs/product-spec.md, screen 5): tick off the ingredients you
// have, for the servings you choose, then start cooking.

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import * as api from '../api';
import type { Recipe } from '../api';
import { BottomBar } from '../components/BottomBar';
import { IconButton } from '../components/IconButton';
import { MacroTiles } from '../components/MacroTiles';
import { Notice } from '../components/Notice';
import { PrimaryButton } from '../components/PrimaryButton';
import { RecipeHeader } from '../components/RecipeHeader';
import { Screen } from '../components/Screen';
import { SecondaryButton } from '../components/SecondaryButton';
import { TickRow } from '../components/TickRow';
import { readyText, toggleHave, untickedText } from '../logic/cooking';
import { capitalise, formatGrams, gramsForServings, MAX_SERVINGS } from '../logic/recipes';
import { messageFrom, useAccount } from '../state/AccountContext';
import { useCooking } from '../state/useCooking';
import { loadCooking } from '../storage/cookingStorage';
import { loadCachedRecipe } from '../storage/planStorage';
import { useTheme, type Theme } from '../theme';

interface Props {
  recipeId: number;
  /** Left out, it's the servings you were cooking for, or 1. */
  initialServings?: number;
}

/** The recipe on this phone: from today's plan, or from cooking it earlier. */
async function loadRecipeOnPhone(userId: string, recipeId: number): Promise<Recipe | null> {
  const planned = await loadCachedRecipe(userId, recipeId).catch(() => null);
  return planned ?? (await loadCooking(userId, recipeId).catch(() => null))?.session?.recipe ?? null;
}

export function RecipeScreen({ recipeId, initialServings }: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const insets = useSafeAreaInsets();
  const { userId } = useAccount();
  const { cooking, change } = useCooking(recipeId);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [chosenServings, setChosenServings] = useState(initialServings ?? null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // A double tap would open two cooking screens. Ready again when you come back.
  const opening = useRef(false);
  useFocusEffect(
    useCallback(() => {
      opening.current = false;
    }, []),
  );

  const load = useCallback(async () => {
    setError(null);
    try {
      setRecipe(await api.getRecipe(recipeId));
    } catch (e) {
      // Recipes kept on the phone still open with no internet
      const offline = e instanceof api.ApiError && e.code === 'network';
      const onPhone = offline ? await loadRecipeOnPhone(userId, recipeId) : null;
      if (onPhone) setRecipe(onPhone);
      else setError(messageFrom(e));
    }
  }, [recipeId, userId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function mark(changes: Partial<Pick<Recipe, 'liked' | 'saved'>>) {
    if (!recipe) return;
    setSaving(true);
    try {
      setRecipe(await api.markRecipe(recipe.recipe_id, { liked: recipe.liked, saved: recipe.saved, ...changes }));
      setError(null);
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setSaving(false);
    }
  }

  if (!recipe || !cooking) {
    return (
      <Screen title="Recipe" back>
        {error ? (
          <Notice kind="error" text={error} actionLabel="Try again" onAction={load} />
        ) : (
          <ActivityIndicator color={theme.colors.primary} />
        )}
      </Screen>
    );
  }

  const session = cooking.session;
  const servings = chosenServings ?? session?.servings ?? 1;
  function setServings(next: number) {
    setChosenServings(next);
    if (session) change((now) => ({ ...now, session: now.session && { ...now.session, servings: next } }));
  }

  function cook(step: number) {
    if (!recipe || opening.current) return;
    opening.current = true;
    change((now) => ({ ...now, session: { step, servings, recipe } }));
    router.push({ pathname: '/cook/[id]', params: { id: String(recipe.recipe_id) } });
  }

  const total = recipe.ingredients.length;
  const ready = recipe.ingredients.filter((ingredient) => cooking.have.includes(ingredient.food_id)).length;
  const unticked = untickedText(ready, total);

  return (
    <View style={styles.screen}>
      {/* Stays put while the page scrolls, so the clock always has the green behind it */}
      <View style={[styles.statusBar, { height: insets.top }]} />
      <ScrollView contentContainerStyle={styles.content}>
        <RecipeHeader recipe={recipe} saving={saving} onMark={mark} />
        <View style={styles.padded}>
          {error ? <Notice kind="error" text={error} /> : null}
          <MacroTiles macros={recipe.nutrition} />
        </View>

        <View>
          <View style={[styles.headingRow, styles.padded]}>
            <View style={styles.heading}>
              <Text style={styles.title} accessibilityRole="header">
                Ingredients
              </Text>
              <Text style={styles.muted} accessibilityLiveRegion="polite">
                {readyText(ready, total)}
              </Text>
            </View>
            <View style={styles.servings}>
              <IconButton
                icon="remove"
                label="Fewer servings"
                disabled={servings <= 1}
                onPress={() => setServings(servings - 1)}
              />
              <Text style={styles.body} accessibilityLiveRegion="polite">
                {servings} {servings === 1 ? 'serving' : 'servings'}
              </Text>
              <IconButton
                icon="add"
                label="More servings"
                disabled={servings >= MAX_SERVINGS}
                onPress={() => setServings(servings + 1)}
              />
            </View>
          </View>
          {recipe.ingredients.map((ingredient) => (
            <TickRow
              key={ingredient.food_id}
              name={capitalise(ingredient.name)}
              amount={formatGrams(gramsForServings(ingredient.grams, recipe.servings, servings))}
              ticked={cooking.have.includes(ingredient.food_id)}
              onToggle={() => change((now) => toggleHave(now, ingredient.food_id))}
            />
          ))}
          <Text style={[styles.muted, styles.padded]}>
            Tap an ingredient when you have it. Weigh ingredients raw, before cooking.
          </Text>
        </View>

        <View style={styles.padded}>
          <Text style={styles.title} accessibilityRole="header">
            Steps
          </Text>
          {recipe.steps.map((step, index) => (
            <View key={index} style={styles.step}>
              <Text style={styles.stepNumber}>{index + 1}</Text>
              <Text style={[styles.body, styles.fill]}>{step}</Text>
            </View>
          ))}
        </View>

        <View style={styles.padded}>
          <SecondaryButton
            quiet
            label="Batch cook"
            onPress={() => router.push({ pathname: '/batch/[id]', params: { id: String(recipe.recipe_id) } })}
          />
        </View>
      </ScrollView>

      <BottomBar>
        {unticked ? <Text style={styles.unticked}>{unticked}</Text> : null}
        {session ? (
          <>
            <PrimaryButton label={`Resume cooking, step ${session.step + 1}`} onPress={() => cook(session.step)} />
            <SecondaryButton quiet label="Start again from step 1" onPress={() => cook(0)} />
          </>
        ) : (
          <PrimaryButton label="Start cooking" onPress={() => cook(0)} />
        )}
      </BottomBar>
    </View>
  );
}

function makeStyles({ colors, typography, spacing }: Theme) {
  return StyleSheet.create({
    fill: { flex: 1 },
    screen: { flex: 1, backgroundColor: colors.background },
    statusBar: { backgroundColor: colors.header },
    content: { gap: spacing.xl, paddingBottom: spacing.xl },
    padded: { paddingHorizontal: spacing.xl, gap: spacing.md },
    headingRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.md },
    heading: { flexGrow: 1 },
    title: { ...typography.title, color: colors.onBackground },
    body: { ...typography.body, color: colors.onBackground },
    muted: { ...typography.bodySmall, color: colors.onSurfaceMuted },
    servings: { flexDirection: 'row', alignItems: 'center', marginRight: -spacing.md },
    step: { flexDirection: 'row', gap: spacing.md },
    stepNumber: { ...typography.titleSmall, color: colors.primary, minWidth: spacing.lg },
    unticked: { ...typography.bodySmall, color: colors.onSurfaceMuted, textAlign: 'center' },
  });
}
