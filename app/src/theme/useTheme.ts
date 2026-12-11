import { useColorScheme } from 'react-native';

import { darkTheme, lightTheme, type Theme } from './tokens';

/**
 * Returns the light or dark theme to match the phone's system setting.
 * (A "hook" is a React function that components call while rendering; this
 * one re-renders the screen when the user switches Android to dark mode.)
 */
export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? darkTheme : lightTheme;
}
