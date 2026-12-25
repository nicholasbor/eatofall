import {
  SchibstedGrotesk_400Regular,
  SchibstedGrotesk_500Medium,
  SchibstedGrotesk_600SemiBold,
  SchibstedGrotesk_700Bold,
} from '@expo-google-fonts/schibsted-grotesk';

import { fonts } from './tokens';

/** The font files to load at start-up, keyed by the names in `fonts`. */
export const fontAssets = {
  [fonts.regular]: SchibstedGrotesk_400Regular,
  [fonts.medium]: SchibstedGrotesk_500Medium,
  [fonts.semiBold]: SchibstedGrotesk_600SemiBold,
  [fonts.bold]: SchibstedGrotesk_700Bold,
};
