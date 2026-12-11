import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';

import { fonts } from './tokens';

/** The font files to load at start-up, keyed by the names in `fonts`. */
export const fontAssets = {
  [fonts.regular]: PlusJakartaSans_400Regular,
  [fonts.medium]: PlusJakartaSans_500Medium,
  [fonts.semiBold]: PlusJakartaSans_600SemiBold,
  [fonts.bold]: PlusJakartaSans_700Bold,
};
