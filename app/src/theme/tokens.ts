/**
 * EATOFALL design tokens: the one place to change colours, fonts, spacing,
 * corner radii and motion. DESIGN.md (repo root) describes how to use them.
 *
 * Palette: "Slate & sage" (chosen 11 Dec 2026). Alternatives to try later are
 * listed in DESIGN.md. To try one, replace the hex values in `lightColors`
 * and `darkColors` below; screens read colours by role, so nothing else
 * should need to change.
 *
 * Every text/background pair here is checked for WCAG AA contrast in
 * contrast.test.ts, so a palette swap that hurts readability fails the tests.
 */

/** Colour roles, named after Material 3 roles so they map onto Android conventions. */
export type ColorScheme = {
  /** Screen background. */
  background: string;
  /** Main text on `background` and `surface`. */
  onBackground: string;
  /** Cards and sheets that sit on the background. */
  surface: string;
  /** Quieter areas: input fields, progress tracks, chips at rest. */
  surfaceVariant: string;
  /** Secondary text: hints, units, captions. */
  onSurfaceMuted: string;
  /** Hairlines and input borders. Decorative only, never the sole signal. */
  outline: string;

  /** Slate blue: the one main action per screen, selected states, links. */
  primary: string;
  onPrimary: string;
  /** Soft slate tint for selected chips and highlighted rows. */
  primaryContainer: string;
  onPrimaryContainer: string;

  /** Sage: positive highlights (on target, saved, done). A fill, not a text colour. */
  accent: string;
  onAccent: string;
  accentContainer: string;
  onAccentContainer: string;

  /** Errors and blocked (unsafe) targets. */
  error: string;
  onError: string;

  /** Macro colours, the same everywhere a macro appears (text, bars, rings). */
  protein: string;
  carbs: string;
  fat: string;
};

export const lightColors: ColorScheme = {
  background: '#F7F5F1', // warm off-white
  onBackground: '#1E2A35', // slate ink, not pure black
  surface: '#FFFFFF',
  surfaceVariant: '#EDEAE4',
  onSurfaceMuted: '#55616E',
  outline: '#C6CCD2',

  primary: '#4A6580', // slate blue
  onPrimary: '#FFFFFF',
  primaryContainer: '#DCE5EE',
  onPrimaryContainer: '#1F3347',

  accent: '#8FAE9A', // sage
  onAccent: '#1A2B20',
  accentContainer: '#DFEAE2',
  onAccentContainer: '#25392C',

  error: '#B3261E',
  onError: '#FFFFFF',

  protein: '#A65A47', // muted terracotta
  carbs: '#8A6820', // muted wheat
  fat: '#72619A', // muted plum
};

export const darkColors: ColorScheme = {
  background: '#131A21', // deep blue-grey, not pure black
  onBackground: '#E6EAEE',
  surface: '#1B242D',
  surfaceVariant: '#26313B',
  onSurfaceMuted: '#A5B0BB',
  outline: '#3D4955',

  primary: '#A9C2DA',
  onPrimary: '#132A3F',
  primaryContainer: '#324A61',
  onPrimaryContainer: '#D6E3F0',

  accent: '#A7C4B0',
  onAccent: '#15261B',
  accentContainer: '#2E4336',
  onAccentContainer: '#D3E6D8',

  error: '#F2B8B5',
  onError: '#601410',

  protein: '#E3A493',
  carbs: '#DDBF7E',
  fat: '#BBAAD8',
};

/**
 * Plus Jakarta Sans. On Android each weight is a separate font file, so pick
 * the weight through `fontFamily` (e.g. fonts.semiBold), not `fontWeight`.
 * The names match the keys loaded in fonts.ts.
 */
export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semiBold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
} as const;

export type TextStyleToken = {
  fontFamily: string;
  /** In sp: React Native scales it with Android's font-size setting. */
  fontSize: number;
  lineHeight: number;
  letterSpacing?: number;
  /** Lines numbers up in columns so totals don't jiggle as they change. */
  fontVariant?: ['tabular-nums'];
};

/**
 * Type scale, mapped to Material 3 roles. Body text starts at 16 and nothing
 * goes below 12, for readability.
 */
export const typography = {
  /** The big calorie number on the daily target. Numbers only. */
  display: { fontFamily: fonts.bold, fontSize: 48, lineHeight: 56, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  /** Screen titles. */
  headline: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 36, letterSpacing: -0.25 },
  /** Section and card titles. */
  title: { fontFamily: fonts.semiBold, fontSize: 20, lineHeight: 28 },
  /** Meal names, list item titles. */
  titleSmall: { fontFamily: fonts.semiBold, fontSize: 16, lineHeight: 24 },
  /** Default reading text. */
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  /** Supporting text. */
  bodySmall: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  /** Buttons, tabs, chips. */
  label: { fontFamily: fonts.semiBold, fontSize: 14, lineHeight: 20, letterSpacing: 0.1 },
  /** Macro grams, units, timestamps. */
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.2, fontVariant: ['tabular-nums'] },
} satisfies Record<string, TextStyleToken>;

/** Spacing in dp, on a 4dp grid. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

/** Corner radii in dp. */
export const radius = {
  sm: 8, // chips, inputs
  md: 12, // buttons
  lg: 16, // cards
  xl: 24, // bottom sheets
  full: 999, // pills, avatars, progress ends
} as const;

/** Material 3's minimum touch target, in dp. */
export const touchTarget = 48;

/** Gentle motion. Skip animation when the system "Remove animations" setting is on. */
export const motion = {
  durationShort: 150, // ms: presses, toggles
  durationMedium: 250, // ms: cards expanding, sheets
  durationLong: 350, // ms: screen transitions
  /** Material 3 standard easing, as cubic-bezier control points. */
  easingStandard: [0.2, 0, 0, 1] as const,
} as const;

export type Theme = {
  dark: boolean;
  colors: ColorScheme;
  fonts: typeof fonts;
  typography: typeof typography;
  spacing: typeof spacing;
  radius: typeof radius;
  touchTarget: number;
  motion: typeof motion;
};

const shared = { fonts, typography, spacing, radius, touchTarget, motion };

export const lightTheme: Theme = { dark: false, colors: lightColors, ...shared };
export const darkTheme: Theme = { dark: true, colors: darkColors, ...shared };
