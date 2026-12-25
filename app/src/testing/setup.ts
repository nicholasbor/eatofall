// Runs before every test file (package.json, "jest.setupFiles"). Replaces the
// parts that need a real phone.

import { jest } from '@jest/globals';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// Icons and font files aren't needed to test behaviour.
jest.mock('@expo/vector-icons/Ionicons', () => {
  const Icon = () => null;
  Icon.glyphMap = {};
  return Icon;
});
jest.mock('../theme/fonts', () => ({ fontAssets: {} }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
// Screens are tested one at a time, so moving between them is only recorded.
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), navigate: jest.fn(), back: jest.fn(), dismissAll: jest.fn() },
  useIsFocused: () => true,
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
