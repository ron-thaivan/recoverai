# RecoverAI — product truth

Source: the owner's RecoverAI Obsidian vault (decisions D13–D16, confirmed by the owner 2026-12-07). Visual direction is not recorded here.

## Platform

web (static HTML/CSS/vanilla JS, no build step). Mobile web matters: owners read on a phone between jobs.

## Stack

Static files served locally by `serve.py`; no backend, no paid services, no AI API (D16). Data stays in the browser.

## Users and their scene

Owner-operators of small auto-detailing businesses (often mobile detailers, one to five people). They take inquiries through Instagram DMs, Facebook, texts, calls, web forms and Google, and often send a price in chat rather than a formal quote. They read their messages on a phone in a driveway or shop, between jobs, with wet hands and little time.

## The job

Find the inquiries that went quiet before anyone sent a formal quote: a price sent in a DM with no answer, a customer reply the owner never got back to. Then follow up once, politely, and record what happened.

## Mechanism and position

- A deterministic rules engine reads an exported list of inquiries (CSV), flags the ones waiting on the owner or gone quiet, explains why in plain words ("price sent via Instagram 4 days ago, no reply"), and drafts a short follow-up the owner can copy.
- The wedge is the pre-quote gap. Jobber Connect and similar tools already chase formal quotes; RecoverAI covers chat prices and unanswered inquiries.
- Drafts never quote the customer's notes back (prompt-injection safe). Potential value is shown apart from owner-confirmed booked value.

## Constraints and truths to preserve

- Nothing is sent automatically. The owner copies and sends every message.
- No customer data leaves the browser in the demo.
- Planned price: $49/month (planned, not live). Early access and a free audit are offered. There are no customers, testimonials or results yet. Do not invent any.
- The demo uses synthetic sample data (a fictional shop); label it as sample data.
- Contact link (`CONTACT_URL`) stays hidden until hosting is chosen.

## Voice

Plain, direct, owner-to-owner. Short sentences. Talks about bookings, DMs, quotes and follow-ups, not "AI", "revenue optimization" or "leads funnel". Never hype.

## Accessibility

WCAG AA contrast; usable with keyboard; respects reduced motion.

## Open decisions

- Hosting and public domain.
- Contact route for audits.
