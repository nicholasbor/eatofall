---
name: design-taste-frontend
description: >-
  Design, build or critique distinctive websites, landing pages, product pages, portfolios
  and working web dashboards. Use for new frontend work, redesigns or generic AI-looking UI.
  Includes brief-specific art direction, plain language and a local responsive browser check.
  In this project: web pages only, never the React Native app screens in `app/`.
---

## EATOFALL rules

Added for this project. These rules win over everything below.

- Use automatically for EATOFALL web pages. Don't start it for app screens unless Nick asks for it by name.
- The approved look is "Day bar": bottle green and wattle yellow, with Schibsted Grotesk. Read `PRODUCT.md` and `DESIGN.md` first. Take every colour, font, size, radius and spacing value from `app/src/theme` (`useTheme()`). You may suggest a different colour, font or style, but list it separately from the other findings, say why it would help and what it would change, and never apply it until Nick agrees. A suggested text colour must meet 4.5:1 contrast in light and dark mode.
- Light and dark mode both matter equally. Keep one main action per screen, 48dp touch targets with 8dp between them, body text at 16sp or larger, nothing under 12sp, and layouts that survive 1.3× text.
- Safety blocks (calorie range, 18+, goal BMI) stay blocks. Never restyle or reword one into something the user can skip.
- UI text is in Australian English. Explain changes to Nick in plain English.
- This skill makes websites (HTML and CSS). Use its scripts only for a web page about EATOFALL, such as a download page. The app itself is React Native, so they can't build or check its screens. For an app screen, use only the critique and plain-language advice, or suggest `/ui-ux-pro-max` or `/impeccable`.
- On a web page, use the hex values and font named in `DESIGN.md` in place of the colours and fonts this skill draws, unless Nick has agreed to a suggestion.
- Build web pages outside `app/`. Don't commit `.taste-skill/` output.
- Never invent users, reviews, results or health claims.

# Taste Skill 2.6

Respect the brief, language, identity, stack, accessibility and behavior. Scope edits. Critique the biggest issue first.

## Direction

**Public opening.** Make the offer and next step clear in three seconds. Let one subject or typographic idea dominate. Group the words. Use [plain language](references/writing.md) and at most one short paragraph. Unless requested, move prices with terms, captions, choices and controls below. Keep text alternatives.

Study three peers beyond the opening and on phones when possible. Borrow a relationship. Close the references. Credit licensed work. Inspect supplied images and fonts with `node "<skill>/scripts/look.mjs" --assets <folder>`.

For new layouts run Node 22+ from the project. `<skill>` is this folder. Public English or German facts only. Omit names and shell syntax.

```sh
node "<skill>/scripts/style.mjs" <kind> "<trade, distinctive facts, desired action>"
```

Choose `site`, `product`, `place`, `portfolio`, `software` (marketing) or `dashboard` (tool). For supplied material add `--media photo|work|film|ui|model|data|type` and `--single` for one subject.

Keep about five fits. Drop conflicts. Repeat **once** with `--from id,id,... --start --type`. Add `--story` for full pages. For equally valid examples add `--pool N` with their count in brief order. For photos repeat `--image file.jpg` instead. In Chrome or Edge fit `--title "Heading"` or `--words labels.json`. Put `brand` outside `menu`.

Build the first viable draw. Keep its example, viewpoint, position, type, name treatment and action. Change only what fails the brief or a viewport. For requested alternatives use `--count 3 --sheet` with text. Photos need `--embed` for private copies.

Read the named guide. Remove empty slots. Recompose for phones. Without Node sketch both sizes. Fold crowded links with `menu.css` and deferred `menu.js`.

Use `.ts-button` where offered. For one control run `node "<skill>/scripts/button.mjs" "Label"`. Add `--href` for links.

## Build

**Full websites, landing pages and portfolios.** At least **eight distinct sections** including the opening unless asked for less. Count each tool or gallery once. Exclude navigation, breaks, notes, credits, dialogs and footer.

Adapt `sequence.txt`, `body.html` and `body.css`. Answer one new question with evidence each time. Explain the offer on first scroll. Change scale midway.

- **Software marketing.** Show one outcome. Put the live demo, labels and chart together below. For abstract art try `--light RRGGBB,RRGGBB` with fitted text and no media. See `--help`.
- **Portfolio.** Show role, work, credits and contact. Browse visually or by name. Change distance on project two.
- **Dashboard.** Start inside the task. Pair answers with evidence, edits with effects. Group labels, values and units at reading size. Explain blocks. Reconcile totals after filtering. For shares see `rates.mjs --help`. No section quota.
- **Interaction.** Start with a working example. Keep controls by results. For visual choices, preview the actual difference on each labeled button. Restore choices, focus and position. Carry a subject between sections. Animate the affected object. Check halfway and reverse. Keep native scroll, keys and touch. Reduced motion goes straight to the result.

## Finish

Link `font.css` and keep `OFL.txt`. Set real words. Adjust width and breaks before tightening. Check accents and gaps. Menu near 16px at native spacing. See `sign.mjs --help` for drawn names.

Use space. Skip decorative rules, invented marks, routine arrows, repeated giant names, accent italics, 01/02, eyebrows, uppercase mono labels, card trios, badges and glow. Serif for supplied identity or request only.

Use original or licensed assets. Take color from material or light. Reserve cream for visible surfaces. Avoid preset purple and neon. Use one-color icons. Match photo lighting. Keep illustration separate. Label samples and proposals. Never invent claims, commands, terms, features or success.

```sh
node "<skill>/scripts/look.mjs" index.html --kind <kind>
```

Trusted local HTML or loopback only. Add `--full` for complete sites. Inspect `.taste-skill/look/`. Regroup scattered text at quarter size. Check type, crops and wording at full size. Compare the weakest view to a peer and fix it.

Test the main action and keyboard return. For trusted offline HTML try `--task steps.json --motion task`. Skip submissions, external links and downloads. Report results and gaps.
