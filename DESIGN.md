---
name: EATOFALL
description: Safe calorie and macro targets, and a day of meals from your own pantry.
colors:
  slate: "#4A6580"
  slate-light: "#A9C2DA"
  slate-mist: "#DCE5EE"
  slate-deep-container: "#324A61"
  sage: "#8FAE9A"
  sage-light: "#A7C4B0"
  sage-mist: "#DFEAE2"
  sage-deep-container: "#2E4336"
  paper: "#F7F5F1"
  paper-white: "#FFFFFF"
  paper-shade: "#EDEAE4"
  slate-ink: "#1E2A35"
  ink-muted: "#55616E"
  hairline: "#C6CCD2"
  night: "#131A21"
  night-surface: "#1B242D"
  night-raised: "#26313B"
  night-text: "#E6EAEE"
  night-muted: "#A5B0BB"
  night-hairline: "#3D4955"
  error: "#B3261E"
  error-light: "#F2B8B5"
  protein: "#A65A47"
  protein-light: "#E3A493"
  carbs: "#8A6820"
  carbs-light: "#DDBF7E"
  fat: "#72619A"
  fat-light: "#BBAAD8"
typography:
  display:
    fontFamily: "Plus Jakarta Sans"
    fontSize: "48sp"
    fontWeight: 700
    lineHeight: "56sp"
    letterSpacing: "-0.5"
    fontFeature: "tnum"
  headline:
    fontFamily: "Plus Jakarta Sans"
    fontSize: "28sp"
    fontWeight: 700
    lineHeight: "36sp"
    letterSpacing: "-0.25"
  title:
    fontFamily: "Plus Jakarta Sans"
    fontSize: "20sp"
    fontWeight: 600
    lineHeight: "28sp"
  title-small:
    fontFamily: "Plus Jakarta Sans"
    fontSize: "16sp"
    fontWeight: 600
    lineHeight: "24sp"
  body:
    fontFamily: "Plus Jakarta Sans"
    fontSize: "16sp"
    fontWeight: 400
    lineHeight: "24sp"
  body-small:
    fontFamily: "Plus Jakarta Sans"
    fontSize: "14sp"
    fontWeight: 400
    lineHeight: "20sp"
  label:
    fontFamily: "Plus Jakarta Sans"
    fontSize: "14sp"
    fontWeight: 600
    lineHeight: "20sp"
    letterSpacing: "0.1"
  caption:
    fontFamily: "Plus Jakarta Sans"
    fontSize: "12sp"
    fontWeight: 500
    lineHeight: "16sp"
    letterSpacing: "0.2"
    fontFeature: "tnum"
rounded:
  sm: "8dp"
  md: "12dp"
  lg: "16dp"
  xl: "24dp"
  full: "999dp"
spacing:
  xs: "4dp"
  sm: "8dp"
  md: "12dp"
  lg: "16dp"
  xl: "24dp"
  xxl: "32dp"
  xxxl: "48dp"
components:
  button-primary:
    backgroundColor: "{colors.slate}"
    textColor: "{colors.paper-white}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "12dp 24dp"
    height: "48dp"
  card:
    backgroundColor: "{colors.paper-white}"
    rounded: "{rounded.lg}"
    padding: "24dp"
  chip-selected:
    backgroundColor: "{colors.slate-mist}"
    textColor: "{colors.slate-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    height: "48dp"
---

# Design System: EATOFALL

<!-- Source of truth for values: app/src/theme/tokens.ts. Change a value there and here together. -->

## Overview
**Creative North Star: "The Calm Kitchen Notebook"**

EATOFALL should feel like a well-kept notebook on a clean bench: quiet slate and sage on warm paper, generous space, and one clear thing to do on each screen. The numbers (calories, protein, carbs, fat) are the heroes; everything else steps back so they read at a glance.

The feel is clean, concise and flowing. Screens share one rhythm of spacing, one type family and one set of shapes, so moving between Today, Pantry and a meal feels like turning pages rather than switching apps. It follows Material 3 for structure and Android behaviour (system Back, navigation bar, snackbars) and expresses the brand through colour roles, type and shape.

Rejected: loud "fitness app" energy (neon, gradients, streak confetti), pure black dark mode, cards inside cards, and warning-red guilt around calories.

**Key Characteristics:**
- Muted slate blue for action, sage for "good news", warm off-white paper.
- Dark mode in deep blue-grey, designed as its own scheme, never an invert.
- Big, tabular numbers; calm labels around them.
- Flat, rounded cards on a tinted background; no shadows needed to separate them.

## Colors
Palette "Slate & sage": calm and grown-up, with a hint of fresh food.

### Primary
- **Slate** (#4A6580 light / #A9C2DA dark): the one main action per screen, selected states, links and progress toward target. Text on it is white in light mode and deep slate (#132A3F) in dark mode.
- **Slate Mist** (#DCE5EE light / #324A61 dark): selected chips, highlighted rows, quiet containers.

### Secondary
- **Sage** (#8FAE9A light / #A7C4B0 dark): positive highlights such as "on target", "saved" and "done". A fill with dark text on it (#1A2B20), never a text colour on the light background.
- **Sage Mist** (#DFEAE2 light / #2E4336 dark): soft success banners and badges.

### Neutral
- **Paper** (#F7F5F1): light background. **Paper White** (#FFFFFF): cards. **Paper Shade** (#EDEAE4): inputs, tracks.
- **Slate Ink** (#1E2A35): main text in light mode. **Ink Muted** (#55616E): secondary text.
- **Night** (#131A21): dark background. **Night Surface** (#1B242D): cards. **Night Raised** (#26313B): inputs, tracks. **Night Text** (#E6EAEE) and **Night Muted** (#A5B0BB).

### Macros
Each macro has one colour everywhere it appears (labels, bars, rings), muted so the set feels like one family:
- **Protein:** terracotta (#A65A47 light / #E3A493 dark)
- **Carbs:** wheat (#8A6820 light / #DDBF7E dark)
- **Fat:** plum (#72619A light / #BBAAD8 dark)

### Named Rules
**The Labelled Colour Rule.** A macro colour never appears without its name or initial beside it; colour supports the label, it never replaces it.

**The AA Everywhere Rule.** Every text colour meets 4.5:1 on the backgrounds it sits on, in both themes. `app/src/theme/contrast.test.ts` enforces this, so a palette change that fails it does not ship.

**The Calm Block Rule.** An unsafe goal is blocked in plain slate and ink with a safe suggestion in a sage container. Red is for real errors (failed save, no connection), not for the user's body or goal.

### Alternatives to try later
Kept for comparison; swapping means replacing the hex values in `app/src/theme/tokens.ts` and re-running the contrast tests.
- **Dusty blue & sand:** main #5B7C99, accent #D9B98C. Soft and cosy, like a cookbook.
- **Deep navy & mist:** main #2F4858, accent #7FA7A6. The most minimal; strongest in dark mode.

## Typography
**Font:** Plus Jakarta Sans (Google Fonts, loaded with `@expo-google-fonts/plus-jakarta-sans`), with the system sans as fallback. Friendly, open and very legible at small sizes, with clear figures for numbers. Each weight is its own font file on Android, so choose weight through `fonts.regular / medium / semiBold / bold`, not `fontWeight`.

### Hierarchy
- **Display** (Bold, 48/56, tabular figures): the daily calorie number. Numbers only, one per screen.
- **Headline** (Bold, 28/36): screen titles.
- **Title** (SemiBold, 20/28): card and section titles.
- **Title Small** (SemiBold, 16/24): meal names, list item titles.
- **Body** (Regular, 16/24): default reading text.
- **Body Small** (Regular, 14/20): supporting text.
- **Label** (SemiBold, 14/20): buttons, tabs, chips.
- **Caption** (Medium, 12/16, tabular figures): grams, units, timestamps. The smallest size allowed.

**The Scale With The Phone Rule.** Sizes are sp and font scaling stays on; every screen must still work at Android's 1.3× text size.

## Layout
- 4dp grid: 4, 8, 12, 16, 24, 32, 48.
- Screen padding 24dp; 24dp between sections, 8 to 12dp within a group.
- Single column on phones. Edge-to-edge with system bar insets applied.
- Touch targets at least 48×48dp, 8dp apart.

## Elevation & Depth
Flat with tonal layering: cards are a lighter (light mode) or raised (dark mode) surface on the tinted background. No drop shadows on cards. Bottom sheets and dialogs may use Material's standard elevation.

**The One Layer Rule.** Never put a card inside a card. Group inside a card with spacing and hairlines (#C6CCD2 / #3D4955).

## Shapes
Softly rounded throughout: 8dp for chips and inputs, 12dp for buttons, 16dp for cards, 24dp for bottom sheet tops, fully round for pills and progress-bar ends. No sharp corners and no border-plus-radius outlines on cards.

## Components
- **Primary button:** filled Slate, white label, 12dp radius, 48dp tall. One per screen.
- **Secondary actions:** Material tonal (Slate Mist) or text buttons.
- **Cards:** Paper White / Night Surface, 16dp radius, 24dp padding, no shadow, no border.
- **Chips:** 8dp radius, 48dp touch height; selected chips use Slate Mist.
- **Macro display:** name + grams in Caption, coloured by macro, with a thin rounded bar when progress is shown.
- **Feedback:** snackbars for transient messages; dialogs only for choices that must interrupt.
- **Motion:** gentle and quick: 150ms for presses and toggles, 250ms for expanding cards and sheets, 350ms for screen transitions, Material standard easing (0.2, 0, 0, 1). No bounce. When Android's "Remove animations" is on, cut or crossfade instead.

## Do's and Don'ts
### Do:
- **Do** take every colour, size, radius and spacing value from `app/src/theme` (`useTheme()`).
- **Do** keep one primary (Slate) action per screen.
- **Do** show calories in Display with tabular figures, and macros with both name and colour.
- **Do** design and check dark mode for every screen.
- **Do** use Australian English in all UI text.

### Don't:
- **Don't** hard-code hex values or font sizes in screens.
- **Don't** use pure black (#000000) or pure white text on pure black.
- **Don't** nest cards or add drop shadows to cards.
- **Don't** go below 12sp text or 48dp touch targets.
- **Don't** use red, warning icons or guilt language for an unsafe goal; explain and offer a safe option.
- **Don't** design for exactly two users (for example, a hard-coded two-person switcher).
