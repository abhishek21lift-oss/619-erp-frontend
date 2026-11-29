---
target: fitness testing results dashboard
total_score: 20
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 3
target_identity: "file:/home/oem/Desktop/myptstudio/619-erp-frontend/src/components/pt-os/fitness-testing/FitnessDashboard.tsx"
target_fingerprint: "sha256:6216586227a53f5fe2aa0571d1403f6a810054b65af0ab126636abbe4e09cf0f"
target_path: /home/oem/Desktop/myptstudio/619-erp-frontend/src/components/pt-os/fitness-testing/FitnessDashboard.tsx
timestamp: 2026-11-11T19-39-06Z
slug: t-os-fitness-testing-fitnessdashboard-tsx-4739a7d0
---
# Fitness Testing results dashboard — critique

Method: dual-agent (A: ses_e33e54b57ffekvm2mE3WOm33Mk · B: ses_e33e54b56ffeYzOs6UjKgVWNuE)

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 2 | Partial state stated twice; no active bottom-nav tab; blank Body Comp tile gives no reason |
| 2 | Match System / Real World | 2 | "Obese" and "Hypertension Stage 1" delivered as flat facts; "33/83 pts" is framework internals |
| 3 | User Control and Freedom | 2 | Read-only; no route back to the unscored step or to one domain |
| 4 | Consistency and Standards | 1 | Three colour systems; card denominators ≠ ring denominator; "Needs Attention" vs "Needs attention" |
| 5 | Error Prevention | 3 | Read-only review with an explicit "Update Assessment" label |
| 6 | Recognition Rather Than Recall | 2 | Legend sits after the bars it explains; radar unlabelled; no in-place explanation of "40" |
| 7 | Flexibility and Efficiency | 2 | No per-domain drill-in, no compare-with-previous in this view |
| 8 | Aesthetic and Minimalist Design | 2 | Rainbow rail + 7 pastel cards + ring + radar + 6 vitals all compete |
| 9 | Error Recovery | 2 | A missing score and a measured zero are visually indistinguishable |
| 10 | Help and Documentation | 2 | One 11px band legend; no norm source, no "what to do next" |
| **Total** | | **20/40** | **Acceptable (50%, bottom of band)** |

## Design Specificity Verdict

**LLM assessment.** The data is authored for this product — K11 norms, the waist-iliac landmark, Asian BMI cut-offs, a fixed seven-step battery. The shell is not: `fitnessTheme.ts` states its own intent ("dressed like Apple Fitness: gradient squircles, one hue per fitness domain, an activity ring"), and the result is an Apple Fitness pastiche that any health app could ship unchanged.

It also breaks the direction already approved in `design-prototypes/fitness-redesign/NOTES.md`: "No dark hero" (the results view still opens with the full dark-navy `PageHero`), and "one hue per chapter, in wizard order" (results use a *different* seven-hue `domain` ramp, so Cardio is teal while you capture it and berry-pink when you read the verdict).

**Deterministic scan.** `impeccable detect` over `FitnessDashboard.tsx` + `assessment/page.tsx`, then the whole `fitness-testing/` directory (18 files): **0 findings, exit 0**. That is not a clean bill — the scanner has no rule for an unnamed radar SVG, a bare em dash, or colour-only band pills. Manual checks found what it cannot see.

**Visual overlays.** None. No frontend dev server was listening (3000 closed; 3001 is an unrelated static service), and rendering the page needs the API, auth and a clientId. No reliable overlay is available, so none is claimed.

## Overall Impression

The scoring engine is more thoughtful than the screen it feeds. Honest nulls, real norm tables, a screenshot that is genuinely attractive at a glance — and then a card that misreports a perfect flexibility score as 87%, a clinical warning styled identically to "Normal", and a fraction that breaks into three lines on the only viewport that matters. The biggest opportunity: stop decorating the verdict and start explaining it.

## What's Working

1. **Honest nulls end to end.** A skipped step stays `null` through `radarDataFromScores` into `connectNulls={false}`, so it renders as a gap, never a zero. Most apps get this wrong.
2. **The vital tile shape is right.** Label → value → norm label, three tiers of type, no chart needed. The norms are real product content, not filler.
3. **The a11y floor is above average.** Every tap target resolves to 44px (app-bar buttons use a `-6px` hit-area pseudo-element), `Button` ships a visible focus ring, the ring has `role="img"` with "Overall fitness score 40 of 100", and the history button's aria-label names the date.

## Priority Issues

### [P1] Card denominators and the ring denominator describe two different tests

**What.** Cards divide by the fixed `STEP_MAX` (`FitnessDashboard.tsx:213`); the ring uses the backend's measured `overallMax` (`:138`, `:203`). In the screenshot the six cards imply a 100-point scale while the ring says **33/83**. Worse, a step whose measured max is below its fixed max is under-reported: flexibility at 13 of a measured 13 points displays as **"13 / 15" = 87% "Optimal"** when it is actually 100%. And because `isComplete` demands `overallMax === 100` (`:138`), a client who scores all seven steps can still be told **"Partial assessment — 7 of 7 steps scored."**

**Why it matters.** This is a client-facing health report. It understates a perfect result, contradicts itself on one screen, and can brand a complete assessment incomplete. A trainer cannot defend those numbers in a conversation.

**Fix.** Carry the measured `max` per step in `FitnessScores` and render `points / measuredMax` on the card, with the fixed max only as a framework reference. Gate `isComplete` on coverage alone. Show the tier whenever a score exists, with "partial" as a qualifier rather than a replacement.

**Suggested command.** `/impeccable harden`

### [P1] Clinical risk is styled as background information

**What.** "Hypertension Stage 1" and "Obese" render in the same 11px grey as "Normal" and "High Normal" (`VitalTile`, `:85`). The app already owns the right primitives — `bpPill`, `bmiPill`, and `assessVitalsSafety()` which returns "rest 5–10 min and recheck" — and uses none of them here.

**Why it matters.** A 122/82 reading flagged Stage 1 is the single most consequential line on the page and it reads as a footnote. "Obese" as a bare label under a rainbow gradient rail is stigmatising in a product whose user is the person being labelled. This is the moment the member decides whether the product is on their side.

**Fix.** Use the amber caution treatment for any out-of-range vital, surface `assessVitalsSafety().reasons` as one banner above the tiles, and rewrite the BMI label as a range statement ("Above healthy range") with the number kept. Keep the clinical term available to the trainer behind a tooltip or in the report, not as the member-facing verdict.

**Suggested command.** `/impeccable clarify`

### [P1] The domain card breaks at 390px, and one card is empty

**What.** `grid-cols-2` + 28px padding + a 32px icon tile leaves ~113px of content width; "4 / 10" at 24px plus "Needs Attention" cannot fit, so the fraction wraps into three stacked lines with the slash orphaned. `BODY COMP.` renders a lone em dash and an empty bar with no label, no `aria-label`, and no reason (`:223-230`), while the radar still draws that axis.

**Why it matters.** This is the densest, most-scanned part of the screen and it is visibly broken on every screenshot. The empty card reads as a bug or a zero, not "not measured".

**Fix.** Make the stack deliberate: score on its own line at 20–22px, status below it, `whitespace-nowrap` on the fraction. Give the null card the words it needs — "Not measured · Body composition" — and a muted dash that is announced to screen readers.

**Suggested command.** `/impeccable layout`

### [P2] Three colour systems, and the ring colour means nothing

**What.** Chapter accents (wizard), `domain` hues (results), and `bandFill` status colours all coexist. The ring uses a fixed pink→orange→gold gradient by design (`ringStops`, comment at `:99`) — so a score of 40 draws an amber ring while the cards paint the same band red. The history pill uses `bandBg`/`bandInk` with the word "Score 38" and no tier, so its band is colour-only. Meanwhile the approved "no dark hero" top bar hasn't reached this screen.

**Why it matters.** A user learns the colour language on the cards and then reads a contradictory verdict at the top. Colour is doing three jobs at once, and one of them carries status alone.

**Fix.** One system: `chapterAccent` supplies identity, `bandFill` supplies status. Tint the ring arc with `bandFill(score)` and print the tier word under it. Put the tier word in the history pill. Retire the rainbow rail.

**Suggested command.** `/impeccable colorize`

### [P2] No wayfinding, and the verdict is three screens down

**What.** `/pt-os/assessment` is deliberately absent from `nav-config`, so no bottom-nav tab is active on this screen. On mobile the overall score sits below six stacked vital cards; "Back" and "Update Assessment" are the only exits, and neither addresses the unscored step.

**Why it matters.** The member or trainer lands in a deep task with no sense of place and no path to the thing the screen is complaining about (6 of 7).

**Fix.** Map the assessment suite under the Clients group so its tab lights up. Move the ring and the tier above the vital tiles on mobile, and turn the "6 of 7" line into a link back to the missing step.

**Suggested command.** `/impeccable layout`

## Persona Red Flags

**Jordan (first-timer).** Sees "Obese" and "Hypertension Stage 1" in the same grey as "Normal" and cannot tell whether the app is warning them or filing a fact. The largest number on the page, 40, has no verdict word next to it, while a tiny red pill in history does. Leaves believing the product judged them and told them nothing.

**Sam (accessibility).** The radar is an unlabelled `<svg>` with no `role`, `<title>` or text summary (`FitnessRadarChart.tsx:36-59`); the ring's aria-label duplicates the visible "40", so it is announced twice. The empty Body Comp tile says nothing at all. The ring's 0.9s sweep has no `useReducedMotion` guard.

**Casey (distracted mobile).** The fixed dock overlays the page — the final history card sits under it at 390px — and the primary verdict needs three swipes to reach. Three nowrap dock buttons total an estimated 282–300px against ~280px of usable width at 320px, so the smallest phones are the likeliest to clip.

## Minor Observations

- The partial state is printed twice in the same block: the sentence and the amber pill.
- Legend says "Needs attention"; `bandLabel` and the cards say "Needs Attention".
- "Fit" and "Optimal" share the same green bar, so the top two bands are visually identical.
- The gauge avatar and the history avatar are near-identical violet squircles for unrelated meanings.
- Legend sits *below* the cards it explains; it belongs above them or inline as axis labels.
- A recorded zero gets a 4px red sliver; a null gets an empty track. Semantically correct, visually indistinguishable.
- Card radius 18px here vs the approved 24px section card; title 21px vs the approved 30px.
- The radar's 9px ring numerals collide with the polygon at every width shown.

## Questions to Consider

1. If the approved direction says "no dark hero," were the seven wizard steps the only surface in scope — and should results inherit the same shell?
2. Is the product grading the client or grading the test battery? "13/13" and "13/15" change that conversation entirely.
3. What is a trainer supposed to *say* at the "Hypertension Stage 1" tile, and why doesn't the screen give them the words?
