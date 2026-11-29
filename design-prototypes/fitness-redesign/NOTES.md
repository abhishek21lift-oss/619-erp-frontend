# Fitness Testing redesign — approved visual direction

Status: **approved visual direction**, mockups only. No product source changed. Next step is an
implementation plan; no code lands before the plan is approved.

Compare in a browser: `preview.html` (concept), `options.html` (nine variants and trade-offs),
`step1.html` and `step4.html` (interactive). `before-step1.png` is the current UI.

## What was approved

1. **Rail — numbered path.** Seven circles on one connector. Completed steps are rose-tinted
   checks; the active step is 4 px larger, filled with its chapter colour and ringed at 14%
   opacity; future steps are white with a neutral border and their number.
2. **Colour — warm→cool chapters.** One accent per chapter, in wizard order:

   | Step | Chapter | Accent |
   |---|---|---|
   | 1 | Blood pressure | `#A33757` brand rose |
   | 2 | Anthropometric | `#D95F7A` coral |
   | 3 | Body composition | `#FF9500` amber |
   | 4 | Cardio | `#30B0C7` teal |
   | 5 | Strength | `#4A9FE0` sky |
   | 6 | Endurance | `#5856D6` indigo |
   | 7 | Flexibility | `#34C759` green |

   Green, amber and red **do not label a step's status**. They stay semantic: `#34C759` good /
   `#FF9500` caution / `#FF3B30` out of range. Chapter 3 and 7 use the same hues as status only
   because they sit in an ordered ramp, never next to a pass/fail verdict in the same component.
3. **Density — two tiers.** The reading that matters is a hero: label 11.5 px, value 36 px/700,
   unit 12 px, chips underneath. Supporting vitals compress into a two-up row (9–12 px padding,
   14–15 px values, an optional micro-tag). One hero per card; never two competing numbers.

## Component rules

- **Section card:** white, 1 px `rgba(60,60,67,.10)`, radius 24 px, 28 px padding, accent carried
  by the icon tile and focus ring only. Reuse `src/components/ui/form/FormSection.tsx`.
- **Inputs:** filled `#F2F2F7`, no border, radius 12 px, 42 px tall, focus = white + accent border
  + 4 px 10% ring. Read-only values (client, assessment number) are text, not disabled inputs.
- **Chips:** accent at 10% background, 6 px dot, 12 px/600 text, chip ink `color-mix(accent 58%,
  black)`. The rating chip names the status in words; colour never carries it alone.
- **Test picker:** two columns on desktop, one on mobile. Icons are neutral `#F2F2F7` until a card
  is selected; the chosen card gets a teal border, 5% tint, 3 px ring and a filled radio.
- **Rail labels:** 10.5 px, two lines allowed. Active label is ink/650; done labels are muted.
  The active node repeats no text beyond its own label.
- **Mobile rail:** labels hidden; `Step N of 7` and the section name sit above the dot strip.
  Node flexes to fill the width; connector margin keeps the line on the dot centre.
- **Top bar:** 44 px back circle, title 30 px, one context line. No dark hero.
- **Dock:** one glass bar, Back + Save draft + Next on desktop; Back + Next on mobile, clear of the
  bottom nav. Existing action behaviour only; no new actions.

## Tokens to add in product CSS

Add next to the existing brand tokens in `src/app/globals.css`; do not fork the palette.

```css
--muted-2: #6e6e73;
--soft: #f2f2f7;
--soft-2: #e9e9ee;
--step-1: #a33757; --step-2: #d95f7a; --step-3: #ff9500;
--step-4: #30b0c7; --step-5: #4a9fe0; --step-6: #5856d6; --step-7: #34c759;
```

## Implementation map (after plan approval)

- `src/components/pt-os/shared/StepperTimeline.tsx` → numbered-path rail; keep the same props and
  step model, add `done` / `active` / `upcoming` state and per-step accent.
- `src/app/(chrome)/pt-os/assessment/page.tsx` → chapter accents, hero/support layout, dock.
- `StepBloodPressure.tsx` → BP hero + RHR/SpO₂ support row; fields and validation unchanged.
- `StepCardio.tsx` → neutral picker icons, teal selected state, recovery-HR hero + result support.
- `StepAnthropometric.tsx` → the 16-field density test; target a two-column field grid, hero for
  the headline measure, support row for the rest.
- Tests: update stepper/vitals DOM assertions, add one rail-state test per state and one picker
  selected-state test; reuse existing Vitest setup.

## Limits

- Sample values are invented. The YMCA rating shown (104 bpm → above average, women 26–35) is
  illustrative; no VO₂ max is claimed for the YMCA test.
- Only steps 1 and 4 are mocked. Steps 2, 3, 5, 6 and 7 carry risk that the density rules have not
  been exercised against their real field sets.
- Contrast was tightened manually (`--muted-2` at 6e6e73, chip ink at 58% accent) and not audited
  with axe. Verify in the implementation with the existing a11y checks.
- Click-to-jump on the rail is shown as inert in the mockup; whether completed steps are navigable
  must be confirmed against the wizard's current guard rules before implementation.
