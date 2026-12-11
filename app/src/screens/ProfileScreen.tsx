// Profile setup (docs/product-spec.md, screen 2): body metrics and goal in,
// daily calorie and macro target out. Unsafe goals are blocked before saving.
//
// All the maths and parsing live in src/logic; this file only shows them.

import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChipGroup, type ChipOption } from '../components/ChipGroup';
import { PrimaryButton } from '../components/PrimaryButton';
import { TextField } from '../components/TextField';
import type { ActivityLevel, Sex } from '../logic/energy';
import { defaultMacros } from '../logic/macros';
import {
  EMPTY_FORM,
  formatAuDate,
  parseProfileForm,
  profileToForm,
  profileToTargetInput,
  switchUnits,
  type ProfileForm,
} from '../logic/profileForm';
import { calcTarget, type GoalType, type IsoDate } from '../logic/target';
import { formatKcal, missingFieldsMessage, targetErrorMessage } from '../logic/targetMessages';
import { formatWeight, type UnitSystem } from '../logic/units';
import { loadProfile, saveProfile } from '../storage/profileStorage';
import { useTheme, type Theme } from '../theme';

const UNIT_OPTIONS: ChipOption<UnitSystem>[] = [
  { value: 'metric', label: 'Metric (kg, cm)' },
  { value: 'imperial', label: 'Imperial (lb, ft)' },
];

const SEX_OPTIONS: ChipOption<Sex>[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
];

const ACTIVITY_OPTIONS: ChipOption<ActivityLevel>[] = [
  { value: 'sedentary', label: 'Sedentary', hint: 'Desk job, little exercise' },
  { value: 'light', label: 'Lightly active', hint: '1–3 sessions a week' },
  { value: 'moderate', label: 'Moderately active', hint: '3–5 sessions a week' },
  { value: 'very', label: 'Very active', hint: '6–7 sessions a week' },
];

const GOAL_OPTIONS: ChipOption<GoalType>[] = [
  { value: 'lose_fat', label: 'Lose fat', hint: 'Reach a goal weight by a date' },
  { value: 'recomposition', label: 'Body recomposition', hint: 'Small deficit, high protein, with weights training' },
  { value: 'maintenance', label: 'Maintenance', hint: 'Keep your weight steady' },
];

/** Today on the phone's own calendar, as 'YYYY-MM-DD'. */
function todayIso(): IsoDate {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function ProfileScreen() {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const insets = useSafeAreaInsets();

  // useState keeps a value between renders. Calling setForm stores a new
  // value and React re-draws the screen with it.
  const [form, setForm] = useState<ProfileForm>(EMPTY_FORM);
  const [status, setStatus] = useState<'loading' | 'editing' | 'saved' | 'saveFailed'>('loading');

  // useEffect runs after the first draw. The empty [] means "only once", so
  // this loads the saved profile when the screen opens.
  useEffect(() => {
    loadProfile()
      .then((saved) => {
        if (saved) setForm(profileToForm(saved));
        setStatus(saved ? 'saved' : 'editing');
      })
      .catch(() => setStatus('editing'));
  }, []);

  /** Changes one field. `K extends keyof ProfileForm` ties the value's type to the field's. */
  function update<K extends keyof ProfileForm>(field: K, value: ProfileForm[K]) {
    setForm((current) => ({ ...current, [field]: value }));
    setStatus('editing');
  }

  // useMemo re-runs the calculation only when the form changes.
  const parsed = useMemo(() => parseProfileForm(form), [form]);
  const result = useMemo(
    () => (parsed.ok ? calcTarget(profileToTargetInput(parsed.profile, todayIso())) : null),
    [parsed],
  );

  async function onSave() {
    if (!parsed.ok || !result?.ok) return; // the button is disabled, but check anyway
    try {
      await saveProfile(parsed.profile);
      setStatus('saved');
    } catch {
      setStatus('saveFailed');
    }
  }

  if (status === 'loading') return <View style={styles.screen} />;

  const units = form.units;
  const weightUnit = units === 'metric' ? 'kg' : 'lb';

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + theme.spacing.xl, paddingBottom: insets.bottom + theme.spacing.xxl },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.headline}>Your profile</Text>

      <View style={styles.card}>
        <Text style={styles.title}>About you</Text>
        <ChipGroup label="Units" options={UNIT_OPTIONS} selected={units} onSelect={(u) => {
            setForm(switchUnits(form, u));
            setStatus('editing');
          }}
        />
        <ChipGroup
          label="Sex (the calorie formula differs)"
          options={SEX_OPTIONS}
          selected={form.sex}
          onSelect={(v) => update('sex', v)}
        />
        <TextField
          label="Date of birth"
          value={form.birth_date}
          onChangeText={(t) => update('birth_date', t)}
          placeholder="DD/MM/YYYY"
          keyboardType="numbers-and-punctuation"
        />
        {units === 'metric' ? (
          <TextField
            label="Height"
            value={form.height_cm}
            onChangeText={(t) => update('height_cm', t)}
            unit="cm"
            keyboardType="decimal-pad"
          />
        ) : (
          <View style={styles.row}>
            <TextField
              label="Height"
              value={form.height_ft}
              onChangeText={(t) => update('height_ft', t)}
              unit="ft"
              keyboardType="number-pad"
            />
            <TextField
              label=" "
              value={form.height_in}
              onChangeText={(t) => update('height_in', t)}
              unit="in"
              keyboardType="number-pad"
            />
          </View>
        )}
        <TextField
          label="Current weight"
          value={form.weight}
          onChangeText={(t) => update('weight', t)}
          unit={weightUnit}
          keyboardType="decimal-pad"
        />
        <ChipGroup
          label="Activity level"
          options={ACTIVITY_OPTIONS}
          selected={form.activity}
          onSelect={(v) => update('activity', v)}
          vertical
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Your goal</Text>
        <ChipGroup label="Goal" options={GOAL_OPTIONS} selected={form.goal} onSelect={(v) => update('goal', v)} vertical />
        {form.goal === 'lose_fat' ? (
          <>
            <TextField
              label="Goal weight"
              value={form.goal_weight}
              onChangeText={(t) => update('goal_weight', t)}
              unit={weightUnit}
              keyboardType="decimal-pad"
            />
            <TextField
              label="Goal date"
              value={form.goal_date}
              onChangeText={(t) => update('goal_date', t)}
              placeholder="DD/MM/YYYY"
              keyboardType="numbers-and-punctuation"
            />
          </>
        ) : null}
      </View>

      {/* The result: a target, the reasons it's blocked, or what's missing. */}
      {!parsed.ok ? (
        <Text style={styles.body}>{missingFieldsMessage(parsed.fields)}</Text>
      ) : result && !result.ok ? (
        // The Calm Block Rule (DESIGN.md): the block in plain ink, the safe option in sage.
        <>
          <View style={styles.card} accessibilityLiveRegion="polite">
            <Text style={styles.title}>This goal can’t be saved yet</Text>
            {result.errors.map((error) => (
              <Text key={error.code} style={styles.body}>
                {targetErrorMessage(error, units)}
              </Text>
            ))}
          </View>
          {result.errors.map((error) =>
            error.code === 'GOAL_DATE_TOO_SOON' && error.earliest_safe_date !== null ? (
              <Pressable
                key="safe-date"
                style={styles.suggestion}
                accessibilityRole="button"
                android_ripple={{ color: theme.colors.accent }}
                onPress={() => update('goal_date', formatAuDate(error.earliest_safe_date as IsoDate))}
              >
                <Text style={styles.suggestionText}>Use the earliest safe date, {formatAuDate(error.earliest_safe_date)}</Text>
              </Pressable>
            ) : null,
          )}
        </>
      ) : result && result.ok && parsed.ok ? (
        <View style={styles.card} accessibilityLiveRegion="polite">
          <Text style={styles.label}>Daily target</Text>
          <Text style={styles.display}>{formatKcal(result.target_kcal)}</Text>
          <Text style={styles.caption}>kcal a day</Text>
          <MacroRow theme={theme} macros={defaultMacros(result.target_kcal, parsed.profile.weight_kg, parsed.profile.goal.type)} />
          <Text style={styles.bodySmall}>
            {parsed.profile.goal.type === 'lose_fat' && result.weekly_change_kg !== undefined
              ? `About ${formatWeight(-result.weekly_change_kg, units)} a week, a deficit of ${formatKcal(
                  result.daily_deficit_kcal ?? 0,
                )} kcal a day.`
              : `Your range for this goal is ${formatKcal(result.goal_min_kcal)}–${formatKcal(result.goal_max_kcal)} kcal.`}{' '}
            You use about {formatKcal(result.range.tdee_kcal)} kcal a day.
          </Text>
        </View>
      ) : null}

      <PrimaryButton
        label={status === 'saved' ? 'Saved' : 'Save profile'}
        onPress={onSave}
        disabled={!result?.ok || status === 'saved'}
      />
      {status === 'saveFailed' ? (
        <Text style={styles.error}>Couldn’t save your profile. Please try again.</Text>
      ) : null}

      <Text style={styles.caption}>
        General guidance only. See a doctor if you’re pregnant, breastfeeding or managing a medical condition.
      </Text>
    </ScrollView>
  );
}

function MacroRow({ theme, macros }: { theme: Theme; macros: ReturnType<typeof defaultMacros> }) {
  const styles = makeStyles(theme);
  const { colors } = theme;
  return (
    <View style={styles.macroRow}>
      <Text style={[styles.caption, { color: colors.protein }]}>Protein {Math.round(macros.protein_g)} g</Text>
      <Text style={[styles.caption, { color: colors.carbs }]}>Carbs {Math.round(macros.carbs_g)} g</Text>
      <Text style={[styles.caption, { color: colors.fat }]}>Fat {Math.round(macros.fat_g)} g</Text>
    </View>
  );
}

function makeStyles({ colors, typography, spacing, radius, touchTarget }: Theme) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { paddingHorizontal: spacing.xl, gap: spacing.xl },
    headline: { ...typography.headline, color: colors.onBackground },
    card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.lg },
    suggestion: {
      minHeight: touchTarget,
      justifyContent: 'center',
      backgroundColor: colors.accentContainer,
      borderRadius: radius.md,
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.md,
      overflow: 'hidden',
    },
    suggestionText: { ...typography.label, color: colors.onAccentContainer },
    row: { flexDirection: 'row', gap: spacing.md },
    title: { ...typography.title, color: colors.onBackground },
    label: { ...typography.label, color: colors.onSurfaceMuted },
    display: { ...typography.display, color: colors.onBackground },
    body: { ...typography.body, color: colors.onBackground },
    bodySmall: { ...typography.bodySmall, color: colors.onSurfaceMuted },
    caption: { ...typography.caption, color: colors.onSurfaceMuted },
    macroRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
    error: { ...typography.bodySmall, color: colors.error },
  });
}
