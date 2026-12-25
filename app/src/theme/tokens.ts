/**
 * EATOFALL design tokens: the one place to change colours, fonts, spacing,
 * corner radii and motion. DESIGN.md (repo root) describes how to use them.
 *
 * Palette: "Day bar" greens and wattle yellow (chosen 25 Dec 2026, replacing
 * "Slate & sage"). Screens read colours by role, so trying another palette
 * only means replacing the hex values in `lightColors` and `darkColors`.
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

  /** Bottle green: the one main action per screen, selected states, links. */
  primary: string;
  onPrimary: string;
  /** Soft green tint for selected chips and highlighted rows. */
  primaryContainer: string;
  onPrimaryContainer: string;
  /** The block of colour behind a recipe's name. Dark mode keeps it dark, so it never glares. */
  header: string;
  onHeader: string;
  /** Dims the screen behind "Time's up". */
  scrim: string;

  /** Leaf green: positive highlights (on target, saved, done). A fill, not a text colour. */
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

  /** Each meal's part of the day bar. Fills only, always beside the meal's name. */
  mealBreakfast: string;
  mealLunch: string;
  mealDinner: string;
  mealSnack: string;
};

export const lightColors: ColorScheme = {
  background: '#FBFCFA', // white with a hint of green
  onBackground: '#17231D', // green-black ink, not pure black
  surface: '#F1F5F1',
  surfaceVariant: '#E4EAE5',
  onSurfaceMuted: '#55635B',
  outline: '#D5DCD6',

  primary: '#22624A', // bottle green
  onPrimary: '#FFFFFF',
  primaryContainer: '#C6E2D2',
  onPrimaryContainer: '#143D2C',
  header: '#22624A',
  onHeader: '#FFFFFF',
  scrim: 'rgba(18, 24, 21, 0.6)',

  accent: '#7DB592', // leaf green
  onAccent: '#0F2A1C',
  accentContainer: '#D8EBDF',
  onAccentContainer: '#1B4030',

  error: '#B3261E',
  onError: '#FFFFFF',

  protein: '#A04E3B', // terracotta
  carbs: '#7F5F16', // wheat
  fat: '#665491', // plum

  mealBreakfast: '#F0C95A', // wattle
  mealLunch: '#7DB592',
  mealDinner: '#22624A',
  mealSnack: '#C9D8A4',
};

export const darkColors: ColorScheme = {
  background: '#121815', // deep green-grey, not pure black
  onBackground: '#E8EEEA',
  surface: '#1A221D',
  surfaceVariant: '#26302A',
  onSurfaceMuted: '#A3B1A9',
  outline: '#313B35',

  primary: '#8ECFAF',
  onPrimary: '#0B3021',
  primaryContainer: '#2A5542',
  onPrimaryContainer: '#D3EFDF',
  header: '#1F4636',
  onHeader: '#E3F4EA',
  scrim: 'rgba(0, 0, 0, 0.7)',

  accent: '#A5E0C3',
  onAccent: '#0B3021',
  accentContainer: '#234534',
  onAccentContainer: '#D3EFDF',

  error: '#F2B8B5',
  onError: '#601410',

  protein: '#E7A493',
  carbs: '#DDBF7E',
  fat: '#BDADDC',

  mealBreakfast: '#E0BC55',
  mealLunch: '#5D9474',
  mealDinner: '#A5E0C3',
  mealSnack: '#8C9C64',
};

/**
 * Schibsted Grotesk. On Android each weight is a separate font file, so pick
 * the weight through `fontFamily` (e.g. fonts.semiBold), not `fontWeight`.
 * The names match the keys loaded in fonts.ts.
 */
export const fonts = {
  regular: 'SchibstedGrotesk_400Regular',
  medium: 'SchibstedGrotesk_500Medium',
  semiBold: 'SchibstedGrotesk_600SemiBold',
  bold: 'SchibstedGrotesk_700Bold',
} as const;

export type TextStyleToken = {
  fontFamily: string;
  /** In sp: React Native scales it with Android's font-size setting. */
  fontSize: number;
  lineHeight: number;
  letterSpacing?: number;
};

/**
 * Type scale, mapped to Material 3 roles. Body text starts at 16 and nothing
 * goes below 12, for readability. No tabular figures: in this font they also
 * widen commas and full stops, so "2,108" would read "2 , 108".
 */
export const typography = {
  /** The day's calories on Today. Numbers only, one per screen. */
  hero: { fontFamily: fonts.bold, fontSize: 64, lineHeight: 68, letterSpacing: -2.5 },
  /** Big calorie numbers elsewhere. Numbers only. */
  display: { fontFamily: fonts.bold, fontSize: 48, lineHeight: 56, letterSpacing: -1.5 },
  /** Screen titles. */
  headline: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.8 },
  /** One cooking step at a time: read from the bench, at arm's length. */
  instruction: { fontFamily: fonts.medium, fontSize: 28, lineHeight: 38, letterSpacing: -0.3 },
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
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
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
  xs: 4, // day bar segments, swatches
  sm: 8, // chips, inputs
  md: 8, // buttons
  lg: 16, // cards
  xl: 24, // bottom sheets, the recipe header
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
