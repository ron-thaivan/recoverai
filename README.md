# RecoverAI prototype

A landing page and a working demo for RecoverAI. The demo finds detailing inquiries that went quiet, shows why each was flagged, and drafts a reply the owner sends themselves.

Everything here is static HTML, CSS and plain JavaScript. There's no build step, backend, account or paid service. Inquiries typed into the demo and files loaded into it stay in the browser and are never uploaded.

## Run it locally

```powershell
python "C:\AI Agents\RecoverAI App\serve.py" 5190
```

Then open:

- http://127.0.0.1:5190/: landing page
- http://127.0.0.1:5190/demo.html: interactive demo with sample data
- http://127.0.0.1:5190/tests/: engine tests (the page title starts with PASS or FAIL)

Opening the HTML files straight from disk won't load the sample data, because browsers block `fetch` on `file://`.

## Layout

| Path | What it is |
|---|---|
| `index.html`, `assets/site.css`, `assets/site.js` | Landing page, set like a detailing-product label. The hero table runs the real engine on the sample shop; GSAP drives the entrance, heading reveals and the pinned "One price, one week" scene |
| `demo.html`, `assets/app.css`, `src/app.js` | Demo UI: summary, list, evidence, draft, outcomes, and a printable audit report (what was found, the inquiries to follow up, and the owner's marks as pilot measures). Review state is saved in this browser only. |
| `src/engine.js` | Pure rules engine: CSV parsing, validation, duplicates, opportunity rules, drafts, totals, and `audit()` for the report figures |
| `src/mylist.js` | "My list": inquiries typed into the demo (saved in `localStorage` under `recoverai-mylist-v1`) turned into the same event rows the engine reads. Also builds the downloadable CSV copy. |
| `manifest.webmanifest`, `sw.js`, `assets/icon-*.png` | Home-screen app: the icon opens `demo.html?start=mine` (straight into My list). `sw.js` is network first and keeps a copy of the site's own files so the list opens offline; it never sends anything. Bump `CACHE` in `sw.js` only if the caching logic itself changes. |
| `data/sample-shop.csv` | Synthetic shop data, including deliberate bad rows and edge cases |
| `data/template.csv` | Column template for loading your own file |
| `tests/` | Browser-run engine tests |
| `assets/base.css` | Shared tokens: colors, type, buttons (see `DESIGN.md`) |
| `assets/fonts/` | Self-hosted Playfair Display and Rubik, variable (SIL Open Font License) |
| `assets/vendor/` | GSAP 3.15.1, ScrollTrigger, SplitText (GSAP standard no-charge license) |
| `PRODUCT.md`, `DESIGN.md`, `.impeccable/surfaces/` | Product truth, the design system, and the landing page's direction contract |
| `serve.py` | Local server with caching turned off |

The input format and rules are documented in the project vault: `Big Vault/RecoverAI/04 - Product/Product Requirements.md` (RA-004 section).

## Settings to change before going public

- Free audit requests: the form in `index.html` (`#audit-form`) posts to the founder's Google Form "RecoverAI free audit requests". To switch forms, change its `action` URL and the `entry.*` field names, and `FORM_VIEW_URL` in `assets/site.js`.
- Hosting: any free static host works (GitHub Pages, Netlify, Cloudflare Pages). Each needs the founder's own account.
- The name "RecoverAI" is provisional. Check that it's available before any public launch.
