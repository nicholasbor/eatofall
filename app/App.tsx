import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ProfileScreen } from './src/screens/ProfileScreen';
import { fontAssets, useTheme } from './src/theme';
import { restoreThemePreference } from './src/theme/useThemePreference';

export default function App() {
  const theme = useTheme();
  const [fontsLoaded] = useFonts(fontAssets);

  // Apply the saved Light / Dark / Match phone choice once at start-up.
  useEffect(() => {
    restoreThemePreference().catch(() => undefined);
  }, []);

  // Show the plain background until Plus Jakarta Sans has loaded, so text
  // never flashes in the system font.
  if (!fontsLoaded) {
    return <View style={{ flex: 1, backgroundColor: theme.colors.background }} />;
  }

  // SafeAreaProvider tells screens how much room the status bar and the
  // navigation bar take, so content isn't drawn underneath them.
  // M1 has one screen; navigation between screens arrives in M4.
  return (
    <SafeAreaProvider>
      <ProfileScreen />
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
    </SafeAreaProvider>
  );
}
