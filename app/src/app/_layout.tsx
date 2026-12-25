// The root of the app. With Expo Router, every file in src/app is a screen's
// address: (tabs)/pantry.tsx is /pantry, recipe/[id].tsx is /recipe/7. The
// screens themselves live in src/screens; the files here only point at them.

import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Notice } from '../components/Notice';
import { SecondaryButton } from '../components/SecondaryButton';
import { TimesUp } from '../components/TimesUp';
import { AccountProvider, useAccountState } from '../state/AccountContext';
import { setUpAlarms } from '../state/timerAlarms';
import { TimersProvider } from '../state/TimersContext';
import { fontAssets, useTheme, type Theme } from '../theme';
import { restoreThemePreference } from '../theme/useThemePreference';

setUpAlarms();

export default function RootLayout() {
  const theme = useTheme();
  const [fontsLoaded] = useFonts(fontAssets);

  // Apply the saved Light / Dark / Match phone choice once at start-up.
  useEffect(() => {
    restoreThemePreference().catch(() => undefined);
  }, []);

  return (
    <SafeAreaProvider>
      {/* Wait for Schibsted Grotesk, so text never flashes in the system font. */}
      {fontsLoaded ? (
        <AccountProvider>
          <TimersProvider>
            <Screens />
            {/* Above every screen, wherever you are when a timer ends */}
            <TimesUp />
          </TimersProvider>
        </AccountProvider>
      ) : (
        <View style={makeStyles(theme).centre} />
      )}
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
    </SafeAreaProvider>
  );
}

function Screens() {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { state, reload, signOut } = useAccountState();

  if (state.status === 'loading') {
    return (
      <View style={styles.centre}>
        <ActivityIndicator color={theme.colors.primary} />
      </View>
    );
  }
  if (state.status === 'failed') {
    return (
      <View style={styles.centre}>
        <Notice kind="error" text={state.message} actionLabel="Try again" onAction={reload} />
        <SecondaryButton label="Sign out" onPress={() => void signOut().catch(() => undefined)} />
      </View>
    );
  }

  const signedIn = state.status === 'ready';
  const hasProfile = signedIn && state.account.profile !== null;

  // Stack.Protected only lets you reach its screens while `guard` is true.
  // When a guard changes (you sign in, or save your first profile), the router
  // moves to a screen that is allowed: sign-in, then set-up, then the tabs.
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }}>
      <Stack.Protected guard={hasProfile}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="weight" />
        <Stack.Screen name="preferences" />
        <Stack.Screen name="about" />
        <Stack.Screen name="scan" />
        <Stack.Screen name="recipe/[id]" />
        <Stack.Screen name="cook/[id]" />
        <Stack.Screen name="batch/[id]" />
        <Stack.Screen name="batches" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !hasProfile}>
        <Stack.Screen name="set-up" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
    </Stack>
  );
}

function makeStyles({ colors, spacing }: Theme) {
  return StyleSheet.create({
    centre: {
      flex: 1,
      justifyContent: 'center',
      gap: spacing.md,
      padding: spacing.xl,
      backgroundColor: colors.background,
    },
  });
}
