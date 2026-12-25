import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../../theme';

type IconName = keyof typeof Ionicons.glyphMap;

/** A tab's icon: filled when selected, outlined when not. */
const tabIcon =
  (selected: IconName, normal: IconName) =>
  ({ focused, color, size }: { focused: boolean; color: unknown; size: number }) => (
    // The colours set in screenOptions below are always hex strings
    <Ionicons name={focused ? selected : normal} size={size} color={color as string} />
  );

export default function TabsLayout() {
  const { colors, typography, spacing, touchTarget } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.onSurfaceMuted,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.outline,
          // Room for the icon and a label in our font, above the phone's navigation bar
          height: touchTarget + spacing.lg + insets.bottom,
        },
        tabBarLabelStyle: { fontFamily: typography.caption.fontFamily, fontSize: typography.caption.fontSize, lineHeight: typography.caption.lineHeight },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: tabIcon('today', 'today-outline') }} />
      <Tabs.Screen name="pantry" options={{ title: 'Pantry', tabBarIcon: tabIcon('basket', 'basket-outline') }} />
      <Tabs.Screen name="saved" options={{ title: 'Saved', tabBarIcon: tabIcon('bookmark', 'bookmark-outline') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: tabIcon('settings', 'settings-outline') }} />
    </Tabs>
  );
}
