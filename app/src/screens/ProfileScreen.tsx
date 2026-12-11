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
import { ThemeToggle } from '../components/ThemeToggle';
import { checkCustomTarget, customFormFrom, customKcal, type CustomForm } from '../logic/customTarget';
import type { ActivityLevel, Sex } from '../logic/energy';
import { defaultMacros, type Macros } from '../logic/macros';
import {
  EMPTY_FORM,
  formatAuDate,
  formatDateInput,
  parseProfileForm,
  profileToForm,
  profileToTargetInput,
  switchUnits,
  type ProfileForm,
} from '../logic/profileForm';
import { calcTarget, type GoalType, type IsoDate } from '../logic/target';
import {
  customErrorMessage,
  formatKcal,
  macroWarningMessage,
  missingFieldsMessage,
  targetErrorMessage,
} from '../logic/targetMessages';
import { formatWeight } from '../logic/units';
import { loadProfile, saveProfile } from '../storage/profileStorage';
import { useTheme, type Theme } from '../theme';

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

type TargetMode = 'suggested' | 'custom';
const TARGET_OPTIONS: ChipOption<TargetMode>[] = [
  { value: 'suggested', label: 'Suggested' },
  { value: 'custom', label: 'Set my own' },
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

  /** Tapping any unit (cm, kg, ft, lb) switches the whole form. */
  function toggleUnits() {
    setForm((current) => switchUnits(current, current.units === 'metric' ? 'imperial' : 'metric'));
    setStatus('editing');
  }

  /** Changes one macro box; calories are worked out from the macros on the next draw. */
  function updateCustom(field: keyof CustomForm, value: string) {
    if (!form.custom) return;
    update('custom', { ...form.custom, [field]: value });
  }

  // useMemo re-runs the calculation only when the form changes.
  const parsed = useMemo(() => parseProfileForm(form), [form]);
  const result = useMemo(
    () => (parsed.ok ? calcTarget(profileToTargetInput(parsed.profile, todayIso())) : null),
    [parsed],
  );

  const suggestedMacros: Macros | null =
    parsed.ok && result?.ok ? defaultMacros(result.target_kcal, parsed.profile.weight_kg, parsed.profile.goal.type) : null;
  const custom = useMemo(
    () => (parsed.ok && result?.ok && form.custom ? checkCustomTarget(form.custom, result, parsed.profile.weight_kg) : null),
    [parsed, result, form.custom],
  );
  // Safe to save: the goal passes, and a custom target (if any) passes too.
  const canSave = !!result?.ok && (form.custom === null || !!custom?.ok);

  function setTargetMode(mode: TargetMode) {
    if (mode === 'suggested') update('custom', null);
    else if (result?.ok && suggestedMacros && !form.custom) update('custom', customFormFrom(suggestedMacros));
  }

  async function onSave() {
    if (!parsed.ok || !canSave) return; // the button is disabled, but check anyway
    const profile = custom?.ok
      ? { ...parsed.profile, custom: { target_kcal: custom.target_kcal, macros: custom.macros } }
      : parsed.profile;
    try {
      await saveProfile(profile);
      setStatus('saved');
    } catch {
      setStatus('saveFailed');
    }
  }

  if (status === 'loading') return <View style={styles.screen} />;

  const units = form.units;
  const weightUnit = units === 'metric' ? 'kg' : 'lb';
  // Your own calories, worked out from your macros (null until all three are numbers).
  const ownKcal = form.custom ? customKcal(form.custom) : null;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + theme.spacing.xl, paddingBottom: insets.bottom + theme.spacing.xxl },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Text style={styles.headline}>Your profile</Text>
        <ThemeToggle />
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>About you</Text>
        <ChipGroup
          label="Sex"
          options={SEX_OPTIONS}
          selected={form.sex}
          onSelect={(v) => update('sex', v)}
        />
        <TextField
          label="Date of birth"
          value={form.birth_date}
          onChangeText={(t) => update('birth_date', formatDateInput(t))}
          placeholder="DD/MM/YYYY"
          keyboardType="number-pad"
          maxLength={10}
        />
        {units === 'metric' ? (
          <TextField
            label="Height"
            value={form.height_cm}
            onChangeText={(t) => update('height_cm', t)}
            unit="cm"
            onUnitPress={toggleUnits}
            unitPressLabel="Switch to feet, inches and pounds"
            keyboardType="decimal-pad"
          />
        ) : (
          <View style={styles.row}>
            <TextField
              label="Height"
              value={form.height_ft}
              onChangeText={(t) => update('height_ft', t)}
              unit="ft"
              onUnitPress={toggleUnits}
              unitPressLabel="Switch to centimetres and kilograms"
              keyboardType="number-pad"
            />
            <TextField
              label=" "
              value={form.height_in}
              onChangeText={(t) => update('height_in', t)}
              unit="in"
              onUnitPress={toggleUnits}
              unitPressLabel="Switch to centimetres and kilograms"
              keyboardType="number-pad"
            />
          </View>
        )}
        <TextField
          label="Current weight"
          value={form.weight}
          onChangeText={(t) => update('weight', t)}
          unit={weightUnit}
          onUnitPress={toggleUnits}
          unitPressLabel={units === 'metric' ? 'Switch to pounds, feet and inches' : 'Switch to kilograms and centimetres'}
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
              onUnitPress={toggleUnits}
              unitPressLabel={units === 'metric' ? 'Switch to pounds, feet and inches' : 'Switch to kilograms and centimetres'}
              keyboardType="decimal-pad"
            />
            <TextField
              label="Goal date"
              value={form.goal_date}
              onChangeText={(t) => update('goal_date', formatDateInput(t))}
              placeholder="DD/MM/YYYY"
              keyboardType="number-pad"
              maxLength={10}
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
      ) : result && result.ok && suggestedMacros ? (
        <View style={styles.card} accessibilityLiveRegion="polite">
          <ChipGroup
            label="Daily target"
            options={TARGET_OPTIONS}
            selected={form.custom ? 'custom' : 'suggested'}
            onSelect={setTargetMode}
          />
          {form.custom === null ? (
            <>
              <Text style={styles.display}>{formatKcal(result.target_kcal)}</Text>
              <Text style={styles.caption}>kcal a day</Text>
              <MacroRow theme={theme} macros={suggestedMacros} />
              <Text style={styles.bodySmall}>
                {form.goal === 'lose_fat' && result.weekly_change_kg !== undefined
                  ? `About ${formatWeight(-result.weekly_change_kg, units)} a week, a deficit of ${formatKcal(
                      result.daily_deficit_kcal ?? 0,
                    )} kcal a day.`
                  : `Your range for this goal is ${formatKcal(result.goal_min_kcal)}–${formatKcal(result.goal_max_kcal)} kcal.`}{' '}
                You use about {formatKcal(result.range.tdee_kcal)} kcal a day.
              </Text>
            </>
          ) : (
            <>
              {/* Calories always come from the macros, so they can't disagree. */}
              <Text style={styles.display}>{ownKcal === null ? '–' : formatKcal(ownKcal)}</Text>
              <Text style={styles.caption}>kcal a day, from your macros</Text>
              <View style={styles.row}>
                <TextField label="Protein" value={form.custom.protein_g} onChangeText={(t) => updateCustom('protein_g', t)} unit="g" keyboardType="decimal-pad" />
                <TextField label="Fat" value={form.custom.fat_g} onChangeText={(t) => updateCustom('fat_g', t)} unit="g" keyboardType="decimal-pad" />
                <TextField label="Carbs" value={form.custom.carbs_g} onChangeText={(t) => updateCustom('carbs_g', t)} unit="g" keyboardType="decimal-pad" />
              </View>
              <Text style={styles.bodySmall}>
                Protein and carbs are 4 kcal per gram, fat is 9. Safe range for you:{' '}
                {formatKcal(result.range.min_target_kcal)}–{formatKcal(result.range.ceiling_kcal)} kcal.
              </Text>
              {custom && !custom.ok
                ? custom.errors.map((error) => (
                    <Text key={error.code} style={styles.body}>
                      {customErrorMessage(error)}
                    </Text>
                  ))
                : null}
              {custom && custom.ok
                ? custom.warnings.map((warning) => (
                    <Text key={warning} style={styles.bodySmall}>
                      {macroWarningMessage(warning)}
                    </Text>
                  ))
                : null}
            </>
          )}
        </View>
      ) : null}

      <PrimaryButton
        label={status === 'saved' ? 'Saved' : 'Save profile'}
        onPress={onSave}
        disabled={!canSave || status === 'saved'}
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
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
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
