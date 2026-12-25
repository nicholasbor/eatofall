import { router, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Recipe } from '../api';
import { formatKcal } from '../logic/targetMessages';
import { useTheme, type Theme } from '../theme';
import { IconButton } from './IconButton';

interface Props {
  recipe: Recipe;
  /** Turns the heart and bookmark off while a tap is being saved. */
  saving: boolean;
  onMark: (change: Partial<Pick<Recipe, 'liked' | 'saved'>>) => void;
}

/** The block of green at the top of a recipe: its name, calories, like and save. */
export function RecipeHeader({ recipe, saving, onMark }: Props) {
  const { colors, dark, ...theme } = useTheme();
  const styles = makeStyles({ colors, dark, ...theme });

  // The clock and battery sit on the green, so they're white while this screen
  // is showing. The function returned runs when you leave, and puts them back.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle(dark ? 'light' : 'dark');
    }, [dark]),
  );

  const facts = [recipe.prep_minutes ? `${recipe.prep_minutes}\u00a0min` : null, recipe.cuisine].filter(Boolean);
  return (
    <View style={styles.header}>
      <View style={styles.buttons}>
        <IconButton icon="arrow-back" label="Back" color={colors.onHeader} onPress={() => router.back()} />
        <View style={styles.fill} />
        <IconButton
          icon={recipe.liked ? 'heart' : 'heart-outline'}
          label={recipe.liked ? 'Unlike' : 'Like'}
          selected={recipe.liked}
          disabled={saving}
          color={colors.onHeader}
          onPress={() => onMark({ liked: !recipe.liked })}
        />
        <IconButton
          icon={recipe.saved ? 'bookmark' : 'bookmark-outline'}
          label={recipe.saved ? 'Remove from saved' : 'Save'}
          selected={recipe.saved}
          disabled={saving}
          color={colors.onHeader}
          onPress={() => onMark({ saved: !recipe.saved })}
        />
      </View>
      <Text style={styles.name} accessibilityRole="header">
        {recipe.name}
      </Text>
      <Text style={styles.facts}>
        <Text style={styles.kcal}>{formatKcal(recipe.nutrition.kcal)}</Text>
        {`  ${['kcal per serving', ...facts].join(' · ')}`}
      </Text>
    </View>
  );
}

function makeStyles({ colors, typography, spacing, radius }: Theme) {
  return StyleSheet.create({
    fill: { flex: 1 },
    header: {
      backgroundColor: colors.header,
      paddingTop: spacing.sm,
      paddingBottom: spacing.xl,
      paddingHorizontal: spacing.xl,
      borderBottomLeftRadius: radius.xl,
      borderBottomRightRadius: radius.xl,
    },
    // Lines the icons up with the text, not the edge of their 48dp buttons
    buttons: { flexDirection: 'row', marginHorizontal: -spacing.md, marginBottom: spacing.sm },
    name: { ...typography.headline, color: colors.onHeader, marginBottom: spacing.sm },
    kcal: { ...typography.headline, color: colors.onHeader },
    facts: { ...typography.bodySmall, lineHeight: typography.headline.lineHeight, color: colors.onHeader },
  });
}
