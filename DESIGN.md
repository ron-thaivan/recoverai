# RecoverAI design system

World: a detailing-product label. The page reads like the bottle on a detailer's shelf: a product name, directions for use, a warnings box and fine print. Chosen 2026-12-07 to replace the earlier midnight/serif look, which read as AI-made.

## Color (Committed strategy)

| Token | Value | Job |
|---|---|---|
| `--stock` | #f2f4f0 | Page ground, cool bottle-white (not cream) |
| `--paper` | #ffffff | Inner panels: the facts table, thread, warnings |
| `--ink` | #111411 | All type, print rules, primary buttons, one dark section |
| `--ink-soft` | #454c45 | Secondary text (8.6:1 on stock) |
| `--lime` | #c8ef3a | The print band: hero, price section, outbound bubble, selection |
| `--lime-wash` | #eef9cd | Selected rows, draft boxes |
| `--signal` | #ff5a1f | Only "went quiet" / "waiting" flags and focus rings; ink text on it |
| `--hair` | #c9cec6 | Hairlines inside panels |

## Type

Self-hosted Sofia Sans family (OFL), in `assets/fonts/`:
- Display: Sofia Sans Extra Condensed 800–900, uppercase, line-height .86–.95, max 6rem.
- Labels and buttons: Sofia Sans Semi Condensed 700.
- Text: Sofia Sans 400–500. Tabular figures for prices and day counts.

## Shape and rules

Square corners (2px on buttons). 3px ink rules frame panels and separate sections; 1px ink lines divide rows. Depth only on the facts panel: an offset, soft shadow. No side stripes, no pills, no gradients, no glass.

## Motion

GSAP 3.15 (standard no-charge license), ScrollTrigger and SplitText, vendored in `assets/vendor/`.
- Hero entrance once: headline lines rise from masks, copy follows, the facts panel wipes down, rows print in.
- Section headings: lines rise from masks when they reach the reader (once).
- One pinned moment, "One price, one week" (desktop): a day marker scrubs Monday to Sunday, the thread ages, the orange stamp lands, the draft and outcome appear.
- UI: ease-out `cubic-bezier(0.23, 1, 0.32, 1)`, 160–300ms; buttons lift 2px on hover and press to .97.
- Reduced motion: nothing moves, everything is visible.

## Components

`.btn-primary` (ink), `.btn-ghost` (outlined), `.btn-light` (white on ink); `.text-link` with a redrawn underline; `.facts` table with expanding rows; `.warn-box` with an ink title bar; FAQ `details` with animated height.
