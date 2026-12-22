// Sign in (docs/product-spec.md, screen 1). There is no sign-up here on
// purpose: accounts are made in the Supabase dashboard, so strangers can't
// create one and spend the AI budget.

import { useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text } from 'react-native';

import * as api from '../api';
import { Card } from '../components/Card';
import { Notice } from '../components/Notice';
import { PrimaryButton } from '../components/PrimaryButton';
import { Screen } from '../components/Screen';
import { TextField } from '../components/TextField';
import { messageFrom } from '../state/AccountContext';
import { useTheme, type Theme } from '../theme';

export function SignInScreen() {
  const styles = makeStyles(useTheme());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canSubmit = email.trim() !== '' && password !== '' && !busy;

  async function onSubmit() {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      // On success the account loads and the app moves on by itself (app/_layout.tsx)
      await api.signIn(email, password);
    } catch (e) {
      setError(messageFrom(e));
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.fill} behavior="padding">
      <Screen title="EATOFALL" subtitle="Meals from your own pantry, matched to your target.">
        <Card title="Sign in">
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            inputProps={{ autoCapitalize: 'none', autoComplete: 'email', autoCorrect: false }}
          />
          <TextField
            label="Password"
            value={password}
            onChangeText={setPassword}
            inputProps={{
              secureTextEntry: true,
              autoCapitalize: 'none',
              autoComplete: 'current-password',
              returnKeyType: 'go',
              onSubmitEditing: onSubmit,
            }}
          />
          {error ? <Notice kind="error" text={error} /> : null}
          <PrimaryButton label={busy ? 'Signing in…' : 'Sign in'} onPress={onSubmit} disabled={!canSubmit} />
        </Card>
        <Text style={styles.hint}>Need an account or a new password? Ask the person who gave you the app.</Text>
      </Screen>
    </KeyboardAvoidingView>
  );
}

function makeStyles({ colors, typography }: Theme) {
  return StyleSheet.create({
    fill: { flex: 1, backgroundColor: colors.background },
    hint: { ...typography.bodySmall, color: colors.onSurfaceMuted },
  });
}
