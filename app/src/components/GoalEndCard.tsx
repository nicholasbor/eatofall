import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import * as api from '../api';
import type { GoalEnd } from '../logic/goalEnd';
import type { IsoDate } from '../logic/target';
import { formatKcal } from '../logic/targetMessages';
import { messageFrom, useAccount } from '../state/AccountContext';
import { useTheme, type Theme } from '../theme';
import { Card } from './Card';
import { Notice } from './Notice';
import { PrimaryButton } from './PrimaryButton';
import { SecondaryButton } from './SecondaryButton';

/** Shown on Today when a fat-loss goal is over: hold this weight, or set a new goal. */
export function GoalEndCard({ end, today }: { end: GoalEnd; today: IsoDate }) {
  const styles = makeStyles(useTheme());
  const { setAccount } = useAccount();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSwitch() {
    setSaving(true);
    setError(null);
    try {
      setAccount(await api.saveProfile(end.maintenance, today)); // the card goes once the new goal is in
    } catch (e) {
      setError(messageFrom(e));
      setSaving(false);
    }
  }

  return (
    <Card title={end.reason === 'reached' ? 'You’ve reached your goal weight' : 'Your goal date has passed'}>
      <Text style={styles.body}>
        Maintenance holds your current weight, at about {formatKcal(end.maintenance_kcal)} kcal a day. Or set a new goal
        in your profile.
      </Text>
      {error ? <Notice kind="error" text={error} /> : null}
      <PrimaryButton
        label={saving ? 'Switching to Maintenance' : 'Switch to Maintenance'}
        onPress={onSwitch}
        disabled={saving}
      />
      <SecondaryButton label="Set a new goal" onPress={() => router.push('/profile')} />
    </Card>
  );
}

function makeStyles({ colors, typography }: Theme) {
  return StyleSheet.create({ body: { ...typography.body, color: colors.onBackground } });
}
