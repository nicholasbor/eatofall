// Saved recipes (docs/product-spec.md, screen 6).

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import * as api from '../api';
import type { Recipe } from '../api';
import { Notice } from '../components/Notice';
import { RecipeRow } from '../components/RecipeRow';
import { Screen } from '../components/Screen';
import { messageFrom } from '../state/AccountContext';
import { useTheme, type Theme } from '../theme';

export function SavedScreen() {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRecipes(await api.getSavedRecipes());
      setError(null);
    } catch (e) {
      setError(messageFrom(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return (
    <Screen title="Saved recipes" tab>
      {error ? <Notice kind="error" text={error} actionLabel="Try again" onAction={load} /> : null}
      {recipes === null ? (
        error ? null : <ActivityIndicator color={theme.colors.primary} />
      ) : recipes.length === 0 ? (
        <Text style={styles.body}>
          Like or save a meal and it will show here. Your favourites are used again on later days when you have the
          ingredients.
        </Text>
      ) : (
        <View style={styles.list}>
          {recipes.map((recipe) => (
            <RecipeRow key={recipe.recipe_id} recipe={recipe} />
          ))}
        </View>
      )}
    </Screen>
  );
}

function makeStyles({ colors, typography, spacing }: Theme) {
  return StyleSheet.create({
    list: { gap: spacing.md },
    body: { ...typography.body, color: colors.onBackground },
  });
}
