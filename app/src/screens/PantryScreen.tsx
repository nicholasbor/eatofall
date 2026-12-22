// Pantry (docs/product-spec.md, screen 4): search for a food or scan its
// barcode, tap to add it, remove what has run out.

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import * as api from '../api';
import type { FoodSuggestion, PantryItem } from '../api';
import { IconButton } from '../components/IconButton';
import { Notice } from '../components/Notice';
import { Screen } from '../components/Screen';
import { SecondaryButton } from '../components/SecondaryButton';
import { TextField } from '../components/TextField';
import { capitalise, foodDetail } from '../logic/recipes';
import { messageFrom } from '../state/AccountContext';
import { useTheme, type Theme } from '../theme';

/** Wait this long after the last key press before searching. */
const SEARCH_DELAY_MS = 250;

export function PantryScreen() {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const [items, setItems] = useState<PantryItem[] | null>(null);
  const [query, setQuery] = useState('');
  /** null = no search has finished for what's typed now. */
  const [suggestions, setSuggestions] = useState<FoodSuggestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await api.getPantry());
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

  // Searches as you type. The function an effect returns runs before the next
  // one starts, so each new letter cancels the search for the old text.
  const typed = query.trim();
  useEffect(() => {
    setSuggestions(null);
    if (typed.length < 2) return;
    let current = true;
    const timer = setTimeout(() => {
      api
        .searchFoods(typed)
        .then((found) => {
          if (!current) return;
          setSuggestions(found);
          setError(null);
        })
        .catch((e) => {
          if (current) setError(messageFrom(e));
        });
    }, SEARCH_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [typed]);

  async function change(action: () => Promise<PantryItem[]>) {
    try {
      setItems(await action());
      setError(null);
    } catch (e) {
      setError(messageFrom(e));
    }
  }

  async function onAdd(food: FoodSuggestion) {
    setQuery('');
    await change(() => api.addPantryItem(food.food_id, food.name));
  }

  const inPantry = new Set(items?.map((i) => i.food_id));

  return (
    <Screen title="Pantry" tab>
      <View style={styles.search}>
        <TextField
          label="Add food"
          value={query}
          onChangeText={setQuery}
          placeholder="e.g. chicken breast or a brand"
          inputProps={{ autoCorrect: false, returnKeyType: 'search' }}
        />
        {suggestions && suggestions.length > 0 ? (
          <View style={styles.list}>
            {suggestions.map((food) => {
              const added = inPantry.has(food.food_id);
              const detail = foodDetail(food);
              return (
                <Pressable
                  key={food.food_id}
                  onPress={() => onAdd(food)}
                  disabled={added}
                  accessibilityRole="button"
                  accessibilityLabel={added ? `${food.name}, already in your pantry` : `Add ${food.name}`}
                  android_ripple={{ color: theme.colors.primaryContainer }}
                  style={styles.suggestion}
                >
                  <View style={styles.names}>
                    <Text style={styles.name}>{capitalise(food.name)}</Text>
                    {detail ? <Text style={styles.detail}>{detail}</Text> : null}
                  </View>
                  <Text style={added ? styles.detail : styles.add}>{added ? 'In pantry' : 'Add'}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        {suggestions?.length === 0 ? (
          <Text style={styles.detail}>No match for “{typed}”. Try a simpler name, without the brand.</Text>
        ) : null}
        {typed === '' ? <SecondaryButton label="Scan a barcode" onPress={() => router.push('/scan')} /> : null}
      </View>

      {error ? (
        <Notice
          kind="error"
          text={error}
          actionLabel={items === null ? 'Try again' : undefined}
          onAction={load}
        />
      ) : null}

      {items === null ? (
        error ? null : <ActivityIndicator color={theme.colors.primary} />
      ) : items.length === 0 ? (
        <Text style={styles.body}>
          Nothing here yet. Add what’s in your fridge, freezer and cupboards. About 10 foods gives a good variety of
          meals.
        </Text>
      ) : (
        <View style={styles.list}>
          {items.map((item) => (
            <View key={item.pantry_item_id} style={styles.item}>
              <Text style={[styles.name, styles.names]}>{capitalise(item.name)}</Text>
              <IconButton
                icon="close"
                label={`Remove ${item.name}`}
                onPress={() => change(() => api.removePantryItem(item.pantry_item_id))}
              />
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

function makeStyles({ colors, typography, spacing, radius, touchTarget }: Theme) {
  return StyleSheet.create({
    search: { gap: spacing.sm },
    list: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden', paddingVertical: spacing.xs },
    suggestion: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: touchTarget,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
    },
    item: { flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.lg, paddingRight: spacing.xs },
    names: { flex: 1 },
    name: { ...typography.body, color: colors.onBackground },
    detail: { ...typography.bodySmall, color: colors.onSurfaceMuted },
    add: { ...typography.label, color: colors.primary },
    body: { ...typography.body, color: colors.onBackground },
  });
}
