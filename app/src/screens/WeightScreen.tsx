// Weight log: today's weigh-in, what it does to the daily target, and the
// weigh-ins so far. A weigh-in always saves, even when the goal is no longer
// safe at the new weight; planning meals then waits until the goal is changed.

import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import * as api from '../api';
import type { WeighIn } from '../api';
import { Card } from '../components/Card';
import { GoalEndCard } from '../components/GoalEndCard';
import { Notice } from '../components/Notice';
import { PrimaryButton } from '../components/PrimaryButton';
import { Screen } from '../components/Screen';
import { SecondaryButton } from '../components/SecondaryButton';
import { TextField } from '../components/TextField';
import { goalEnd } from '../logic/goalEnd';
import { dailyTarget } from '../logic/profile';
import { formatAuDate } from '../logic/profileForm';
import { blockedMessage, formatKcal } from '../logic/targetMessages';
import { formatWeight } from '../logic/units';
import { readWeighIn, withChanges } from '../logic/weightLog';
import { messageFrom, useAccount } from '../state/AccountContext';
import { useToday } from '../state/useToday';
import { useTheme, type Theme } from '../theme';

export function WeightScreen() {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const today = useToday();
  const { account, setAccount } = useAccount();
  const [weights, setWeights] = useState<WeighIn[] | null>(null);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setWeights(await api.getWeights());
    } catch (e) {
      setError(messageFrom(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const { profile } = account;
  if (!profile) return null; // the app only opens this screen once there is a profile
  const { units } = profile;
  const unit = units === 'metric' ? 'kg' : 'lb';

  async function onSave() {
    const weight_kg = readWeighIn(text, units);
    if (weight_kg === null) {
      setError(`Enter your weight in ${unit}, such as ${units === 'metric' ? '80.5' : '177.5'}.`);
      return;
    }
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const result = await api.logWeight(weight_kg, today);
      setWeights(result.weights);
      setAccount(result.account);
      setText('');
      setSaved(true);
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setSaving(false);
    }
  }

  const target = dailyTarget(profile, today);
  const end = goalEnd(profile, today);
  const weighedToday = weights?.[0]?.logged_on === today;

  return (
    <Screen title="Weight log" back>
      <Card title="Today’s weight">
        <TextField
          label="Weight"
          value={text}
          onChangeText={setText}
          unit={unit}
          keyboardType="decimal-pad"
          maxLength={6}
          inputProps={{ returnKeyType: 'done', onSubmitEditing: () => void onSave() }}
        />
        {weighedToday && !saved ? (
          <Text style={styles.muted}>You’ve weighed in today. Saving again replaces it.</Text>
        ) : null}
        {error ? <Notice kind="error" text={error} /> : null}
        {saved && target.ok ? (
          <Notice text={`Saved. Your daily target is ${formatKcal(target.target_kcal)} kcal.`} />
        ) : null}
        {saved && !target.ok ? <Notice text="Saved." /> : null}
        <PrimaryButton
          label={saving ? 'Saving' : 'Save weight'}
          onPress={() => void onSave()}
          disabled={saving || text.trim() === ''}
        />
      </Card>

      {end ? (
        <GoalEndCard end={end} today={today} />
      ) : target.ok ? null : (
        <Card title="Your goal needs an update">
          <Notice
            text={`Meals can’t be planned until it’s safe again. ${blockedMessage(target.errors, units)}`}
            actionLabel="Change my goal"
            onAction={() => router.push('/profile')}
          />
        </Card>
      )}

      {weights ? (
        <Card title="Weigh-ins">
          {weights.length === 0 ? <Text style={styles.muted}>Nothing logged yet.</Text> : null}
          {withChanges(weights, units).map((w) => (
            <View key={w.logged_on} style={styles.row} accessible>
              <View style={styles.fill}>
                <Text style={styles.body}>{formatAuDate(w.logged_on)}</Text>
                {w.change ? <Text style={styles.muted}>{w.change}</Text> : null}
              </View>
              <Text style={styles.weight}>{formatWeight(w.weight_kg, units)}</Text>
            </View>
          ))}
        </Card>
      ) : error ? (
        <SecondaryButton label="Load my weigh-ins" onPress={() => void load()} />
      ) : (
        <ActivityIndicator color={theme.colors.primary} />
      )}
    </Screen>
  );
}

function makeStyles({ colors, typography, spacing }: Theme) {
  return StyleSheet.create({
    fill: { flex: 1 },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    body: { ...typography.body, color: colors.onBackground },
    muted: { ...typography.bodySmall, color: colors.onSurfaceMuted },
    weight: { ...typography.titleSmall, color: colors.onBackground, fontVariant: ['tabular-nums'] },
  });
}
