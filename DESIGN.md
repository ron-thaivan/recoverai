# RecoverAI design system

World: a quiet, editorial page after the Squarespace Cimen template (pinned by the founder 2026-12-08): stone ground, black ink, white panels, a serif headline voice over a plain sans. The product content still reads like a detailing label (directions, a warnings box, fine print), but in Cimen's colours and type. Values were pulled from https://cimen-fluid-demo.squarespace.com/ with designlang and checked against the page's computed styles.

## Color (after Squarespace Cimen, pinned by the founder 2026-12-08)

Monochrome, like the template: 86% stone, black text and rules, white panels. One black band (the week scene) and a black footer; there the contextual `--ink` / `--ink-soft` swap to light values, and light panels inside them (thread, flag card) swap back. No accent colour: "went quiet" is a filled black square, "waiting" an outlined one.

| Token | Value | Job |
|---|---|---|
| `--stock` | #f2f1ec | Page ground, bar, hero, price band (Cimen's page colour) |
| `--paper` | #ffffff | Panels, form, facts table |
| `--ink-dark` / `--ink-soft-dark` | #000000 / #5e5e5e | Text and rules on stone. Cimen's grey is #767676; darkened to stay AA on stone |
| `--walnut` | #0e0e0e | "One price, one week" band |
| `--espresso` / `--espresso-deep` | #000000 | Footer, dark marks |
| `--ink-light` / `--ink-soft-light` | #f2f1ec / #b3b3b3 | Text on black |
| `--clay-light` / `--clay-wash` / `--sand` | #e6e4dd / #ebe9e3 / #e6e4dd | Outbound bubble, selected rows, draft boxes |
| `--hair` | #d4d2cb | Hairlines |
| `--signal` / `--signal-ink` | #000000 | Flags, the stamp, focus rings on light grounds (stone rings on black) |
| `--bad` | #973b2d | Form errors only |

Photography: one stand-in, the title page photograph (`assets/img/photo-f185411642-wide-*.jpg`): Harrycapta, CC BY-SA 4.0, via Wikimedia Commons, cropped below the tool label so no brand reads. Credited in the footer. Replace it with the founder's or a pilot shop's own photograph when one exists.

## Type

After Cimen: Playfair Display headings over Rubik text, both OFL variable fonts, self-hosted in `assets/fonts/` (`playfair-display-*`, `rubik-*`).
- Display (`--font-display`): Playfair Display 400, sentence case, letter-spacing 0, line-height about 1.18. Never bold.
- Text and UI (`--font-semi`, `--font-ui`): Rubik 400. Emphasis, sub-heads and buttons at 500; nothing heavier.
- Labels and buttons: sentence case, letter-spacing .01em, at least .8rem (13px). No uppercase tracking (Cimen uses none).
- Figures: lining and tabular for prices, counts and days (Playfair's default figures are old-style).

History: Host Grotesk (D19) and then Barlow (D24) were tried before; the founder chose this template match on 2026-12-08.

## Shape and rules

Square corners (2px on buttons). 1px black rules frame panels and separate sections, like Cimen's header line. Depth only on the facts panel: a soft shadow. No side stripes, no pills, no gradients, no glass.

## Motion

GSAP 3.15 (standard no-charge license), ScrollTrigger and SplitText, vendored in `assets/vendor/`.
- Title page (first screen, after the Squarespace templates): a full-bleed photograph of a polisher on glossy black paint under a 50% black overlay, with "RecoverAI" in Playfair Display in stone, sized by script to span the full content width, between a small top line and a ruled bottom line with a scroll cue. On load the photo settles from a slight zoom and the letters rise out of masks one by one; as the page scrolls on, the photo and the name move slower than the page.
- Hero entrance once, when the hero reaches the reader: headline lines rise from masks, copy follows, the facts panel wipes down, rows print in.
- Section headings: lines rise from masks when they reach the reader (once).
- Section content: below each heading, paragraphs, list items, cards, FAQ rows and the footer fade up 26px as they reach the reader (once, ScrollTrigger.batch, start "top 90%", 0.9s power3.out, staggered up to 0.09s). Opacity only, so links stay focusable; anything focused or already on screen after a scroll settles shows at once. On phones the week scene fades in step by step instead of pinning.
- One pinned moment, "One price, one week" (desktop): a day marker scrubs Monday to Sunday, the thread ages, the black stamp lands, the draft and outcome appear.
- UI: ease-out `cubic-bezier(0.23, 1, 0.32, 1)`, 160–300ms; buttons lift 2px on hover and press to .97.
- Reduced motion: nothing moves, everything is visible.

## Components

`.btn-primary` (ink), `.btn-ghost` (outlined), `.btn-light` (white on ink); `.text-link` with a redrawn underline; `.facts` table with expanding rows; `.warn-box` with an ink title bar; FAQ `details` with animated height.

## Demo (tool surface)

Calmer than the landing page (2026-12-07): a linen app bar, 1px hairline dividers instead of heavy rules, underline tabs, status shown as small text with a square mark (no badge boxes), a soft sand tint for the selected row, hairline-bordered buttons with no lift.
