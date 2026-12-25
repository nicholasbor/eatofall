import { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { MealPlan, Nutrition } from '../api';
import { BAR_GAP, sizeParts } from '../logic/dayBar';
import type { Macros } from '../logic/macros';
import { slotLabel } from '../logic/recipes';
import { formatKcal } from '../logic/targetMessages';
import { useTheme, type Theme } from '../theme';
import { mealColour } from '../theme/mealColour';

interface Props {
  /** Today's target; null while the goal isn't safe, so there is nothing to compare with. */
  target: Nutrition | null;
  plan: MealPlan | null;
}

/** The top of Today: planned calories against the target, the day bar and each macro. */
export function DaySummary({ target, plan }: Props) {
  const styles = makeStyles(useTheme());
  if (!plan) {
    return target ? (
      <View style={styles.group}>
        <Calories number={target.kcal} caption="kcal target for today" />
        <MacroProgress planned={null} target={target} />
      </View>
    ) : null;
  }
  return (
    <View style={styles.group}>
      <Calories
        number={plan.totals.kcal}
        caption={target ? `of ${formatKcal(target.kcal)} kcal planned` : 'kcal planned'}
      />
      <DayBar plan={plan} />
      <MacroProgress planned={plan.totals} target={target} />
    </View>
  );
}

function Calories({ number, caption }: { number: number; caption: string }) {
  const styles = makeStyles(useTheme());
  return (
    // `accessible` makes a screen reader read both lines as one
    <View accessible>
      {/* Shrinks rather than wraps when the phone's text size is large */}
      <Text style={styles.hero} numberOfLines={1} adjustsFontSizeToFit>
        {formatKcal(number)}
      </Text>
      <Text style={styles.caption}>{caption}</Text>
    </View>
  );
}

function DayBar({ plan }: { plan: MealPlan }) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const snacks = plan.meals.filter((m) => m.slot === 'snack').length;
  const parts = sizeParts(
    plan.meals.map((m) => ({ slot: m.slot, position: m.position, kcal: m.recipe.nutrition.kcal })),
    width,
    theme.typography.caption.fontSize * fontScale,
  );
  const spoken = plan.meals
    .map((m) => `${slotLabel(m.slot, m.position, snacks)} ${formatKcal(m.recipe.nutrition.kcal)}`)
    .join(', ');
  return (
    <View
      // The phone tells us how wide the bar is once it's on screen
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={styles.bar}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Calories by meal: ${spoken}`}
    >
      {parts.map((part) => (
        <View key={`${part.slot} ${part.position}`} style={{ width: part.width }}>
          <View style={[styles.part, { backgroundColor: mealColour(part.slot, theme.colors) }]} />
          <Text style={styles.partLabel} numberOfLines={1} ellipsizeMode="clip">
            {part.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const MACROS: { key: keyof Macros; name: string; colour: 'protein' | 'carbs' | 'fat' }[] = [
  { key: 'protein_g', name: 'Protein', colour: 'protein' },
  { key: 'carbs_g', name: 'Carbs', colour: 'carbs' },
  { key: 'fat_g', name: 'Fat', colour: 'fat' },
];

/** Planned against target for each macro. With only one of the two, shows just that one. */
function MacroProgress({ planned, target }: { planned: Macros | null; target: Macros | null }) {
  const { colors, ...theme } = useTheme();
  const styles = makeStyles({ colors, ...theme });
  // Three in a row; on a narrow phone or with large text, two and then one
  const { width, fontScale } = useWindowDimensions();
  const columnWidth = width / fontScale < 340 ? '40%' : 0;
  return (
    <View style={styles.macros}>
      {MACROS.map(({ key, name, colour }) => {
        const main = Math.round((planned ?? target)![key]);
        const goal = planned && target ? Math.round(target[key]) : null;
        const share = goal ? Math.min(1, main / goal) : 0;
        return (
          <View
            key={key}
            style={[styles.macro, { flexBasis: columnWidth }]}
            accessible
            accessibilityLabel={goal === null ? `${name}, ${main} grams` : `${name}, ${main} of ${goal} grams planned`}
          >
            <Text style={[styles.macroName, { color: colors[colour] }]}>{name}</Text>
            <Text style={[styles.macroName, { color: colors[colour] }]}>
              <Text style={styles.macroAmount}>{main}</Text>
              {goal === null ? ' g' : ` / ${goal} g`}
            </Text>
            {goal === null ? null : (
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${share * 100}%`, backgroundColor: colors[colour] }]} />
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

function makeStyles({ colors, typography, spacing, radius }: Theme) {
  return StyleSheet.create({
    group: { gap: spacing.lg },
    hero: { ...typography.hero, color: colors.onBackground },
    caption: { ...typography.body, color: colors.onSurfaceMuted },
    bar: { flexDirection: 'row', gap: BAR_GAP },
    part: { height: spacing.xxxl + spacing.xs, borderRadius: radius.xs },
    partLabel: { ...typography.caption, color: colors.onSurfaceMuted, marginTop: spacing.xs },
    macros: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
    macro: { flexGrow: 1 },
    macroName: { ...typography.bodySmall },
    macroAmount: { ...typography.title, fontFamily: typography.headline.fontFamily },
    track: {
      height: spacing.xs,
      marginTop: spacing.xs,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceVariant,
      overflow: 'hidden',
    },
    fill: { height: spacing.xs },
  });
}
