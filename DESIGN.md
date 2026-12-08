# RecoverAI design system

World: a detailing-product label in a warm espresso, walnut and linen palette. The page reads like the bottle on a detailer's shelf: a product name, directions for use, a warnings box and fine print. Chosen 2026-12-07 to replace the earlier midnight/serif look, which read as AI-made.

## Color (after Squarespace Scheduling, pinned by the founder 2026-12-07)

Warm, earthy grounds with white actions. Dark sections swap the contextual `--ink` / `--ink-soft` to light values; light panels inside them (facts table, thread, warnings box) swap back.

| Token | Value | Job |
|---|---|---|
| `--espresso` | #281e19 | Bar and hero ground |
| `--walnut` | #724d2f | "One price, one week" ground |
| `--pine` | #1e4c41 | Price band; "booked" green in the demo |
| `--espresso-deep` | #1a1310 | Footer |
| `--stock` | #f6f0ea | Linen page ground for light sections |
| `--paper` | #ffffff | Panels; primary buttons on dark grounds |
| `--ink-dark` / `--ink-soft-dark` | #1f1814 / #5c4d42 | Text on light grounds |
| `--ink-light` / `--ink-soft-light` | #f6f0ea / #d3c3b4 | Text on dark grounds |
| `--clay` / `--clay-light` | #d4a57f / #f0d3b8 | Accents on dark: wordmark, day marker, outbound bubble, selection |
| `--clay-wash` | #f5e8db | Selected rows, draft boxes |
| `--signal` / `--signal-ink` | #a85d3f / #7a3f28 | Muted terracotta, only for "went quiet" / "waiting" flags and focus rings on light grounds (clay-light rings on dark). No bright or neon accents anywhere (founder, 2026-12-07). |

## Type

Two cuts of one family, Barlow (OFL). Both are self-hosted in `assets/fonts/barlow-*.woff2`.

On 2026-12-07 the founder asked to replace Host Grotesk because it read as "AI". A light, tightly tracked neo-grotesque is the default look of AI-made landing pages.

Barlow's shapes come from California licence plates and highway signs. It reads like a car-care label rather than a software page.

The pairing follows real trade brands, checked with designlang:
- Griot's Garage sets Benton Sans Condensed Bold headings over regular Benton Sans.
- Housecall Pro sets a condensed gothic over a plain sans.

Usage:
- Display (`--font-display`): Barlow Semi Condensed 600 (700 for the wordmark and the stamp), sentence case.
  - Line-height 1.0–1.05, letter-spacing -0.01em, max 6rem.
  - Never use light weights or tight negative tracking.
- Text and UI (`--font-semi`, `--font-ui`): Barlow 400 for body, 500–600 for emphasis and sub-heads, letter-spacing 0.
- Labels and buttons: Barlow 500, uppercase, .72–.86rem, letter-spacing .05–.08em.
- Figures: tabular for prices and day counts.

## Shape and rules

Square corners (2px on buttons). 3px ink rules frame panels and separate sections; 1px ink lines divide rows. Depth only on the facts panel: an offset, soft shadow. No side stripes, no pills, no gradients, no glass.

## Motion

GSAP 3.15 (standard no-charge license), ScrollTrigger and SplitText, vendored in `assets/vendor/`.
- Hero entrance once: headline lines rise from masks, copy follows, the facts panel wipes down, rows print in.
- Section headings: lines rise from masks when they reach the reader (once).
- One pinned moment, "One price, one week" (desktop): a day marker scrubs Monday to Sunday, the thread ages, the terracotta stamp lands, the draft and outcome appear.
- UI: ease-out `cubic-bezier(0.23, 1, 0.32, 1)`, 160–300ms; buttons lift 2px on hover and press to .97.
- Reduced motion: nothing moves, everything is visible.

## Components

`.btn-primary` (ink), `.btn-ghost` (outlined), `.btn-light` (white on ink); `.text-link` with a redrawn underline; `.facts` table with expanding rows; `.warn-box` with an ink title bar; FAQ `details` with animated height.

## Demo (tool surface)

Calmer than the landing page (2026-12-07): a linen app bar, 1px hairline dividers instead of heavy rules, underline tabs, status shown as small text with a square mark (no badge boxes), a soft sand tint for the selected row, hairline-bordered buttons with no lift.
