---
name: EATOFALL
description: Safe calorie and macro targets, and a day of meals from your own pantry.
colors:
  bottle-green: "#22624A"
  bottle-green-light: "#8ECFAF"
  mint-mist: "#C6E2D2"
  mint-deep-container: "#2A5542"
  leaf: "#7DB592"
  leaf-light: "#A5E0C3"
  leaf-mist: "#D8EBDF"
  leaf-deep-container: "#234534"
  header: "#22624A"
  header-dark: "#1F4636"
  header-text-dark: "#E3F4EA"
  page: "#FBFCFA"
  panel: "#F1F5F1"
  panel-shade: "#E4EAE5"
  ink: "#17231D"
  ink-muted: "#55635B"
  hairline: "#D5DCD6"
  night: "#121815"
  night-surface: "#1A221D"
  night-raised: "#26302A"
  night-text: "#E8EEEA"
  night-muted: "#A3B1A9"
  night-hairline: "#313B35"
  error: "#B3261E"
  error-light: "#F2B8B5"
  protein: "#A04E3B"
  protein-light: "#E7A493"
  carbs: "#7F5F16"
  carbs-light: "#DDBF7E"
  fat: "#665491"
  fat-light: "#BDADDC"
  meal-breakfast: "#F0C95A"
  meal-breakfast-dark: "#E0BC55"
  meal-lunch: "#7DB592"
  meal-lunch-dark: "#5D9474"
  meal-dinner: "#22624A"
  meal-dinner-dark: "#A5E0C3"
  meal-snack: "#C9D8A4"
  meal-snack-dark: "#8C9C64"
typography:
  hero:
    fontFamily: "Schibsted Grotesk"
    fontSize: "64sp"
    fontWeight: 700
    lineHeight: "68sp"
    letterSpacing: "-2.5"
  display:
    fontFamily: "Schibsted Grotesk"
    fontSize: "48sp"
    fontWeight: 700
    lineHeight: "56sp"
    letterSpacing: "-1.5"
  headline:
    fontFamily: "Schibsted Grotesk"
    fontSize: "28sp"
    fontWeight: 700
    lineHeight: "34sp"
    letterSpacing: "-0.8"
  instruction:
    fontFamily: "Schibsted Grotesk"
    fontSize: "28sp"
    fontWeight: 500
    lineHeight: "38sp"
    letterSpacing: "-0.3"
  title:
    fontFamily: "Schibsted Grotesk"
    fontSize: "20sp"
    fontWeight: 600
    lineHeight: "28sp"
  title-small:
    fontFamily: "Schibsted Grotesk"
    fontSize: "16sp"
    fontWeight: 600
    lineHeight: "24sp"
  body:
    fontFamily: "Schibsted Grotesk"
    fontSize: "16sp"
    fontWeight: 400
    lineHeight: "24sp"
  body-small:
    fontFamily: "Schibsted Grotesk"
    fontSize: "14sp"
    fontWeight: 400
    lineHeight: "20sp"
  label:
    fontFamily: "Schibsted Grotesk"
    fontSize: "14sp"
    fontWeight: 600
    lineHeight: "20sp"
    letterSpacing: "0.1"
  caption:
    fontFamily: "Schibsted Grotesk"
    fontSize: "12sp"
    fontWeight: 500
    lineHeight: "16sp"
    letterSpacing: "0.2"
rounded:
  xs: "4dp"
  sm: "8dp"
  md: "8dp"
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
    backgroundColor: "{colors.bottle-green}"
    textColor: "#FFFFFF"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "12dp 24dp"
    height: "48dp"
  card:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.lg}"
    padding: "24dp"
  chip-selected:
    backgroundColor: "{colors.mint-mist}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    height: "48dp"
---

# Design System: EATOFALL

<!-- Source of truth for values: app/src/theme/tokens.ts. Change a value there and here together. -->

## Overview
**Creative North Star: "The Day Bar"**

The day's numbers come first. Today opens with the planned calories, one bar split by meal, and each macro against its target; the meals follow as a flat list. Everything else keeps the same plain confidence: big bold numbers, thin lines, bottle green for action and wattle yellow for warmth.

The feel is clean, concise and flowing. Screens share one rhythm of spacing, one type family and one set of shapes. The app follows Material 3 for structure and Android behaviour (system Back, navigation bar, snackbars) and expresses the brand through colour roles, type and shape.

Chosen by Nick on 25 Dec 2026, replacing "Slate & sage" with Plus Jakarta Sans.

Rejected: loud "fitness app" energy (neon, gradients, streak confetti), pure black dark mode, cards inside cards, and warning-red guilt around calories.

**Key Characteristics:**
- Bottle green for action, leaf green for "good news", a near-white page with a hint of green.
- Dark mode in deep green-grey, designed as its own scheme, never an invert.
- Very big, bold numbers; calm labels around them.
- Flat lists divided by hairlines on Today; flat, softly tinted cards for settings and forms. No shadows.

## Colors

### Primary
- **Bottle green** (#22624A light / #8ECFAF dark): the one main action per screen, selected states and links. Text on it is white in light mode and deep green (#0B3021) in dark mode.
- **Mint mist** (#C6E2D2 light / #2A5542 dark): selected chips, secondary buttons, highlighted rows.

- **Header** (#22624A light / #1F4636 dark): the block behind a recipe's name, with white (#E3F4EA in dark mode) text and icons. It stays dark in both modes, so the phone's status bar icons are white over it.

### Secondary
- **Leaf** (#7DB592 light / #A5E0C3 dark): positive highlights such as "on target", "saved" and "done". A fill with dark text on it, never a text colour on the light background.
- **Leaf mist** (#D8EBDF light / #234534 dark): soft success banners and the safe suggestion beside a blocked goal.

### Neutral
- **Page** (#FBFCFA): light background. **Panel** (#F1F5F1): cards. **Panel shade** (#E4EAE5): inputs, tracks, unselected chips.
- **Ink** (#17231D): main text in light mode. **Ink muted** (#55635B): secondary text.
- **Night** (#121815): dark background. **Night surface** (#1A221D): cards. **Night raised** (#26302A): inputs, tracks. **Night text** (#E8EEEA) and **Night muted** (#A3B1A9).

### Meals
Each meal has one colour in the day bar and on the small square beside its row. Fills only, never text.
- **Breakfast:** wattle (#F0C95A light / #E0BC55 dark)
- **Lunch:** leaf (#7DB592 light / #5D9474 dark)
- **Dinner:** bottle green (#22624A light / #A5E0C3 dark)
- **Snacks:** pale olive (#C9D8A4 light / #8C9C64 dark). Two or three snacks share it, so they are numbered.

### Macros
Each macro has one colour everywhere it appears (labels, bars, rings), muted so the set feels like one family:
- **Protein:** terracotta (#A04E3B light / #E7A493 dark)
- **Carbs:** wheat (#7F5F16 light / #DDBF7E dark)
- **Fat:** plum (#665491 light / #BDADDC dark)

### Named Rules
**The Labelled Colour Rule.** A macro or meal colour never appears without its name or initial beside it; colour supports the label, it never replaces it.

**The AA Everywhere Rule.** Every text colour meets 4.5:1 on the backgrounds it sits on, in both themes. `app/src/theme/contrast.test.ts` enforces this, so a palette change that fails it does not ship.

**The Calm Block Rule.** An unsafe goal is blocked in plain ink with a safe suggestion in a leaf mist container. Red is for real errors (failed save, no connection), not for the user's body or goal.

## Typography
**Font:** Schibsted Grotesk (Google Fonts, loaded with `@expo-google-fonts/schibsted-grotesk`), with the system sans as fallback. Sturdy and plain, with strong bold figures. Each weight is its own font file on Android, so choose weight through `fonts.regular / medium / semiBold / bold`, not `fontWeight`.

**No tabular figures.** In this font they also widen commas and full stops, so "2,108" would read "2 , 108".

### Hierarchy
- **Hero** (Bold, 64/68): the day's calories on Today. Numbers only, one per screen.
- **Display** (Bold, 48/56): big calorie numbers elsewhere. Numbers only.
- **Headline** (Bold, 28/34): screen titles.
- **Instruction** (Medium, 28/38): one cooking step at a time, readable from the bench.
- **Title** (SemiBold, 20/28): card and section titles.
- **Title Small** (SemiBold, 16/24): meal names, list item titles.
- **Body** (Regular, 16/24): default reading text.
- **Body Small** (Regular, 14/20): supporting text.
- **Label** (SemiBold, 14/20): buttons, tabs, chips.
- **Caption** (Medium, 12/16): grams, units, timestamps. The smallest size allowed.

**The Scale With The Phone Rule.** Sizes are sp and font scaling stays on; every screen must still work at Android's 1.3× text size.

## Layout
- 4dp grid: 4, 8, 12, 16, 24, 32, 48.
- Screen padding 24dp; 24dp between sections, 8 to 12dp within a group.
- Single column on phones. Edge-to-edge with system bar insets applied.
- Touch targets at least 48×48dp, 8dp apart.

## Elevation & Depth
Flat with tonal layering: cards are a slightly tinted (light mode) or raised (dark mode) surface on the tinted background. No drop shadows on cards. Bottom sheets and dialogs may use Material's standard elevation.

**The One Layer Rule.** Never put a card inside a card. Group inside a card with spacing and hairlines (#D5DCD6 / #313B35).

## Shapes
Softly rounded throughout: 4dp for the day bar and swatches, 8dp for chips, inputs and buttons, 16dp for cards, 24dp for bottom sheet tops, fully round for pills and progress-bar ends. No sharp corners and no border-plus-radius outlines on cards.

## Components
- **Day bar:** the planned day as one 52dp bar, split by calories with 3dp gaps. Labels sit under each part and shorten to an initial (B, S2) when the name doesn't fit.
- **Meal row:** colour square, name, meal and time, calories on the right with Swap below. Hairline above each row, no card.
- **Recipe header:** the Header colour from edge to edge with 24dp bottom corners, holding Back, Like, Save, the name in Headline and the calories.
- **Tick row:** an ingredient with a round tick box, its name and its amount. The whole row is the button. A ticked name goes muted, never crossed out, because you still need to read it.
- **Cooking step:** one step in Instruction, a segmented progress bar above it and a Panel of its ingredients below. Back and Next are 64dp tall and always in the same place.
- **Timer tray:** a Mint mist band under the cooking progress bar, one row per timer: time left, name, Pause and options. Soonest first, up to three and a half rows before it scrolls.
- **Time's up:** a sheet over any screen, with a Panel for each timer that has ended. +1, +3, +5 min and Custom sit above a 64dp Done. It stays until every timer has an answer.
- **Primary button:** filled Bottle green, white label, 8dp radius, 48dp tall. One per screen.
- **Secondary actions:** Material tonal (Mint mist) or text buttons. Use the quiet version (Panel shade with Bottle green text) on Today, where the day bar already brings the colour.
- **Cards:** Panel / Night surface, 16dp radius, 24dp padding, no shadow, no border.
- **Chips:** 8dp radius, 48dp touch height; selected chips use Mint mist.
- **Macro display:** name + grams in Caption, coloured by macro, with a thin rounded bar when progress is shown.
- **Feedback:** snackbars for transient messages; dialogs only for choices that must interrupt.
- **Motion:** gentle and quick: 150ms for presses and toggles, 250ms for expanding cards and sheets, 350ms for screen transitions, Material standard easing (0.2, 0, 0, 1). No bounce. When Android's "Remove animations" is on, cut or crossfade instead.

## Do's and Don'ts
### Do:
- **Do** take every colour, size, radius and spacing value from `app/src/theme` (`useTheme()`).
- **Do** keep one primary (Bottle green) action per screen.
- **Do** show calories in Hero or Display, and macros with both name and colour.
- **Do** design and check dark mode for every screen.
- **Do** use Australian English in all UI text.

### Don't:
- **Don't** hard-code hex values or font sizes in screens.
- **Don't** use pure black (#000000) or pure white text on pure black.
- **Don't** nest cards or add drop shadows to cards.
- **Don't** go below 12sp text or 48dp touch targets.
- **Don't** use red, warning icons or guilt language for an unsafe goal; explain and offer a safe option.
- **Don't** design for exactly two users (for example, a hard-coded two-person switcher).
