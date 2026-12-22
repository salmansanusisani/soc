# Sahahu Oral Diagnostics — website

Static marketing site for **SAHAHU ORAL DIAGNOSTICS NIGERIA ENTERPRISES**, a CAC-registered dental diagnostics and dental care practice on Panshekara Road, Kano, Nigeria.

The site uses plain HTML, CSS and native ES modules with Three.js for the interactive skull and tooth models. There is no build step.

## Run locally

```bash
python3 -m http.server 4173
# open http://localhost:4173
```

Any static host works (GitHub Pages, Netlify, Vercel, S3, nginx).

## Verified practice details

- **Legal name:** SAHAHU ORAL DIAGNOSTICS NIGERIA ENTERPRISES
- **Former name:** VATECH ORAL DIAGNOSTICS NIGERIA ENTERPRISES (changed 8 February 2024)
- **CAC business name number:** BN 3607536
- **Registered:** 15 March 2022
- **Business type:** Sole proprietorship
- **Principal activity:** Dental services and general contract
- **Principal place of business:** Panshekara Road, Kano, Kano State, Nigeria
- **Proprietor:** Sanusi Mohammed Sani
- **Status:** Active
- **Phone / WhatsApp:** 0805 558 8663 (+234 805 558 8663)
- **Email:** drssunusi@yahoo.com

Opening hours are intentionally not stated on the site unless confirmed; the copy asks visitors to call or WhatsApp to confirm availability.

## Features

- **Skull hero** — interactive Three.js skull with view modes, drag rotation and an X-ray-style look.
- **Tooth anatomy** — realistic CC0 molar (`assets/models/tooth.glb`, Mint “Human Molar Tooth”, 18,952 triangles) with Enamel, Dentin, Pulp and X-ray views.
- **Diagnostics-led services** — oral examination, dental imaging/X-rays, scaling and preventive care, fillings, root canal therapy, extractions and referrals.
- **Registration section** — official practice logo and CAC details from the registration documents.
- **Booking form** — client-side validation and an on-device summary; the visitor sends the prepared request via WhatsApp. No payment or data is submitted to a server.
- **Responsive and accessible** — mobile navigation, focus states, keyboard support, reduced-motion handling, and a CSS fallback when WebGL is unavailable.
- **Design constraints** — white / ink / NVIDIA-green palette (`#76B900`); no CSS gradients.

## Project structure

```
index.html                 page markup, inline SVG sprite, JSON-LD
css/
  base.css                 tokens, reset, typography, buttons, header, footer
  sections.css             hero, skull, why, anatomy, services, visit, registration, booking, FAQ
  responsive.css           breakpoints and reduced-motion overrides
js/
  main.js                  navigation, reveal, service prefill, FAQ, booking form
  gl-env.js                shared Three.js helpers
  skull3d.js               hero skull viewer
  tooth3d.js               tooth anatomy viewer
assets/
  fonts/                   Inter variable font and licence
  img/                     section images and Open Graph image
  logo/                    official logo and icon assets
  models/                  skull.glb and tooth.glb
  vendor/                  Three.js r170 and addons
```

## Before publishing changes

- Keep phone, WhatsApp, email, address and CAC details consistent across `index.html`, `js/main.js`, the FAQ and JSON-LD.
- Keep the service cards, booking `<select>`, WhatsApp message and footer service links in sync.
- The booking form is a client-side handoff to WhatsApp; connect it to a server or booking system if automated records are needed.
- If opening hours are confirmed, add them to the visit section and `book-hours` block rather than inventing placeholder hours.
- Social preview image: `assets/img/og-sahahu.jpg` (1200 × 630).

## Licences

- Three.js — MIT.
- Inter — SIL Open Font License 1.1 (`assets/fonts/INTER-LICENSE.txt`).
- Human Molar Tooth model — CC0, Mint.
