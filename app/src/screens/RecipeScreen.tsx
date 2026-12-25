// Meal detail (docs/product-spec.md, screen 5): ingredients for the servings
// you choose, steps, nutrition per serving, like, save and batch cook.

import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import * as api from '../api';
import type { Recipe } from '../api';
import { Card } from '../components/Card';
import { IconButton } from '../components/IconButton';
import { MacroRow } from '../components/MacroRow';
import { Notice } from '../components/Notice';
import { Screen } from '../components/Screen';
import { SecondaryButton } from '../components/SecondaryButton';
import { capitalise, formatGrams, gramsForServings, MAX_SERVINGS } from '../logic/recipes';
import { formatKcal } from '../logic/targetMessages';
import { messageFrom, useAccount } from '../state/AccountContext';
import { loadCachedRecipe } from '../storage/planStorage';
import { useTheme, type Theme } from '../theme';

interface Props {
  recipeId: number;
  initialServings?: number;
}

export function RecipeScreen({ recipeId, initialServings = 1 }: Props) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { userId } = useAccount();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [servings, setServings] = useState(initialServings);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRecipe(await api.getRecipe(recipeId));
    } catch (e) {
      // Today's recipes are kept on the phone, so they still open with no internet
      const offline = e instanceof api.ApiError && e.code === 'network';
      const cached = offline ? await loadCachedRecipe(userId, recipeId).catch(() => null) : null;
      if (cached) setRecipe(cached);
      else setError(messageFrom(e));
    }
  }, [recipeId, userId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function mark(change: Partial<Pick<Recipe, 'liked' | 'saved'>>) {
    if (!recipe) return;
    setSaving(true);
    try {
      setRecipe(await api.markRecipe(recipe.recipe_id, { liked: recipe.liked, saved: recipe.saved, ...change }));
      setError(null);
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setSaving(false);
    }
  }

  if (!recipe) {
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

  const facts = [recipe.cuisine, recipe.prep_minutes ? `${recipe.prep_minutes} min` : null].filter(Boolean).join(' · ');

  return (
    <Screen title={recipe.name} subtitle={facts} back>
      <Card>
        <View style={styles.topRow}>
          <View style={styles.fill}>
            <Text style={styles.display}>{formatKcal(recipe.nutrition.kcal)}</Text>
            <Text style={styles.caption}>kcal per serving</Text>
          </View>
          <IconButton
            icon={recipe.liked ? 'heart' : 'heart-outline'}
            label={recipe.liked ? 'Unlike' : 'Like'}
            selected={recipe.liked}
            disabled={saving}
            onPress={() => mark({ liked: !recipe.liked })}
          />
          <IconButton
            icon={recipe.saved ? 'bookmark' : 'bookmark-outline'}
            label={recipe.saved ? 'Remove from saved' : 'Save'}
            selected={recipe.saved}
            disabled={saving}
            onPress={() => mark({ saved: !recipe.saved })}
          />
        </View>
        <MacroRow macros={recipe.nutrition} />
      </Card>
      {error ? <Notice kind="error" text={error} /> : null}

      <Card title="Ingredients">
        <View style={styles.servings}>
          <Text style={[styles.body, styles.fill]} accessibilityLiveRegion="polite">
            {servings} {servings === 1 ? 'serving' : 'servings'}
          </Text>
          <IconButton
            icon="remove"
            label="Fewer servings"
            disabled={servings <= 1}
            onPress={() => setServings(servings - 1)}
          />
          <IconButton
            icon="add"
            label="More servings"
            disabled={servings >= MAX_SERVINGS}
            onPress={() => setServings(servings + 1)}
          />
        </View>
        {recipe.ingredients.map((ingredient) => (
          <View key={ingredient.food_id} style={styles.ingredient}>
            <Text style={[styles.body, styles.fill]}>{capitalise(ingredient.name)}</Text>
            <Text style={styles.amount}>
              {formatGrams(gramsForServings(ingredient.grams, recipe.servings, servings))}
            </Text>
          </View>
        ))}
        <Text style={styles.muted}>Weigh ingredients raw, before cooking.</Text>
      </Card>

      <Card title="Steps">
        {recipe.steps.map((step, index) => (
          <View key={index} style={styles.step}>
            <Text style={styles.stepNumber}>{index + 1}</Text>
            <Text style={[styles.body, styles.fill]}>{step}</Text>
          </View>
        ))}
      </Card>

      <SecondaryButton
        label="Batch cook"
        onPress={() => router.push({ pathname: '/batch/[id]', params: { id: String(recipe.recipe_id) } })}
      />
    </Screen>
  );
}

function makeStyles({ colors, typography, spacing }: Theme) {
  return StyleSheet.create({
    fill: { flex: 1 },
    topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    display: { ...typography.display, color: colors.onBackground },
    caption: { ...typography.caption, color: colors.onSurfaceMuted },
    body: { ...typography.body, color: colors.onBackground },
    muted: { ...typography.bodySmall, color: colors.onSurfaceMuted },
    servings: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    ingredient: { flexDirection: 'row', gap: spacing.md },
    amount: { ...typography.titleSmall, color: colors.onBackground, fontVariant: ['tabular-nums'] },
    step: { flexDirection: 'row', gap: spacing.md },
    stepNumber: { ...typography.titleSmall, color: colors.primary, minWidth: spacing.lg },
  });
}
