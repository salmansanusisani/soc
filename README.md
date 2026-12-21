# Sahahu Dental — website

A calm, minimal website for **Sahahu**, a new dental clinic. Clean Inter typography, a restrained white / ink / green (`#76B900`) palette and two real-time Three.js models — no build step required.

## Run locally

The site uses native ES modules, so serve it over HTTP (not `file://`):

```bash
cd /path/to/sahahu
python3 -m http.server 4173
# open http://localhost:4173
```

Any static host works (Netlify, Vercel, GitHub Pages, S3, nginx). There is no build step or package install.

## Features

- **Hero 3D dental arch** — 14 lathe-geometry teeth with a physical enamel material, a soft neon arch wire, a slow scan ring, floating dust and a ground shadow. Drag to rotate; gentle auto-rotation and pointer parallax; pauses off-screen. (The HUD/metric callouts from earlier drafts are gone.)
- **Interactive tooth anatomy** — molar crown plus two splayed roots. Tabs switch between **Enamel**, **Dentin** and **Pulp** layers with a cross-fade; the pulp view reveals the chamber and root canals. All copy is educational anatomy, not equipment claims.
- **Minimal UI layer** — sticky header, mobile menu, scroll reveals, treatment filters, native `<dialog>` treatment details (CTA preselects the treatment in the booking form), FAQ accordion, booking form with client-side validation and an on-device confirmation summary.
- **Honest content** — no fabricated reviews, star ratings, patient counts, years in practice, awards, equipment metrics or "same-day" promises. The reviews section and rating schema were removed; nothing claims experience the new clinic does not yet have.
- **Responsive and accessible** — skip link, focus states, keyboard support for tabs/dialog/FAQ, `prefers-reduced-motion` (static 3D, no animation, reveals visible immediately) and a CSS fallback when WebGL is unavailable.

## Project structure

```
index.html                 page markup, inline SVG sprite, JSON-LD, favicon
css/
  base.css                 original tokens, reset, typography, buttons, header, reveal system
  hero.css                 hero stage, manifesto, treatments cards & filters
  tech.css                 dark anatomy slab, tooth viewer, layer tabs, visit, FAQ
  book.css                 booking panel/form/success, footer, service dialog
  responsive.css           breakpoints + reduced-motion overrides
  minimal.css              final minimal/professional theme (loaded last)
js/
  main.js                  UI wiring, SERVICES data, LAYERS data, filters, dialog, FAQ, booking
  gl-env.js                shared Three.js helpers (studio env map, lathe builder, camera fit)
  hero3d.js                initHeroArch(canvas, stage)
  tooth3d.js               initToothExplorer(canvas, stage) -> { setLayer }
assets/
  fonts/                   Inter variable (latin) + fonts.css + INTER-LICENSE.txt
  vendor/three.module.min.js   Three.js r170 (MIT, see THREE-LICENSE.txt)
```

## Before going live — replace the placeholders

All contact details, hours and service specifics are sample placeholders and must be confirmed against what the clinic actually offers:

- **Contact details** — phone `+1 (555) 010-7624`, email `hello@sahahu.dental`, address `123 Smile Avenue, Suite 100`, opening hours, and the `Your City` JSON-LD fields. They appear in the header, booking panel, FAQ, footer and JSON-LD. Also decide whether the phone line supports WhatsApp before mentioning it.
- **Treatments** — cards live in `index.html` (`data-service`, titles, descriptions, tags), matching details in the `SERVICES` object in `js/main.js`, the booking `<select>` options, the FAQ copy and the footer's "Popular" links. Remove any treatment the clinic does not provide, and keep the three lists in sync. The current copy avoids concrete equipment/timeline claims — only add specifics you can stand behind.
- **FAQ** — answer insurance, payment plans, appointment availability and emergency process with real policies before launch; current answers point visitors to contact the clinic.
- **Opening hours** — the displayed hours and `openingHours` in JSON-LD are placeholders.
- **Booking form** — static demo only: submissions validate and save to `localStorage` (`sahahu_bookings`) on the visitor's device. Connect it to the clinic's booking system, email service or a serverless endpoint before launch, and inspect/remove the demo fineprint in `#book-success`.
- **Reviews / rating schema** — there is intentionally no reviews section or `aggregateRating` in the JSON-LD. Only add testimonials, star ratings or rating markup once real, verifiable feedback exists (and follow the platform's review policies).
- **Legal pages** — add privacy/accessibility pages if required in your jurisdiction.
- **Design tokens** — core overrides are at the top of `css/minimal.css` (`--green`, `--ink`, spacing, radii); the original token set lives in `css/base.css`.

## 3D notes

- Both scenes create their own `WebGLRenderer` and pause rendering when off-screen or when the tab is hidden.
- If WebGL is unavailable, `html.no-webgl` is set and the stages show their CSS fallback.
- `prefers-reduced-motion: reduce` disables auto-rotation, floating and reveal animations while keeping the static model and drag interaction.

## Licenses

- Three.js — MIT (see `assets/vendor/THREE-LICENSE.txt`).
- Inter — SIL Open Font License 1.1 (see `assets/fonts/INTER-LICENSE.txt`).
