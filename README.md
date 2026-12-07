# RecoverAI prototype

A landing page and a working demo for RecoverAI. The demo finds detailing inquiries that went quiet, shows why each was flagged, and drafts a reply the owner sends themselves.

Everything here is static HTML, CSS and plain JavaScript. There's no build step, backend, account or paid service. Files loaded into the demo are read in the browser and never uploaded.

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
| `index.html`, `assets/site.css`, `assets/site.js` | Landing page: scroll-driven color shifts, a phone thread that ages as you scroll, and the water-bead backdrop |
| `demo.html`, `assets/app.css`, `src/app.js` | Demo UI: summary, list, evidence, draft, outcomes. Review state is saved in this browser only. |
| `src/engine.js` | Pure rules engine: CSV parsing, validation, duplicates, opportunity rules, drafts, totals |
| `data/sample-shop.csv` | Synthetic shop data, including deliberate bad rows and edge cases |
| `data/template.csv` | Column template for loading your own file |
| `tests/` | Browser-run engine tests |
| `assets/base.css` | Shared colors and type |
| `serve.py` | Local server with caching turned off |

The input format and rules are documented in the project vault: `Big Vault/RecoverAI/04 - Product/Product Requirements.md` (RA-004 section).

## Settings to change before going public

- `assets/site.js` → `CONTACT_URL`: where "Ask for a free audit" points, such as a form or a `mailto:` link. While it's empty, the button stays hidden.
- Hosting: any free static host works (GitHub Pages, Netlify, Cloudflare Pages). Each needs the founder's own account.
- The name "RecoverAI" is provisional. Check that it's available before any public launch.
