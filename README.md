# عَ الطريق معك | A Tareeq With You

A bilingual customer and marketing platform for the Palestinian coffee house عَ الطريق. The connected app records purchases through staff verification and uses eligible purchase history for the customer journey, cookie feedback, suggestions and certificates. An explicit demonstration mode provides synthetic scenarios.

- [Connected and demo setup](docs/connected-mode.md)
- [Deployment preparation](docs/deployment-guide.md)
- [Final implementation and verification](docs/final-project-delivery.md)

## Getting started

Use Node.js 22.12+ within the Node 22 release line, or Node.js 24+, and npm. Run the commands from the workspace root.

| Command                                                | Purpose                                                       |
| ------------------------------------------------------ | ------------------------------------------------------------- |
| `npm ci`                                               | Install the locked dependencies                               |
| `npm run dev`                                          | Start Vite for local development                              |
| `npm run typecheck`                                    | Check application and test types in strict TypeScript         |
| `npm run lint`                                         | Run ESLint, React Hooks, and JSX accessibility rules          |
| `npm run format:check`                                 | Check Prettier formatting                                     |
| `npm run test`                                         | Run Vitest and React Testing Library                          |
| `npm run build`                                        | Type-check and build the static frontend into `frontend/dist` |
| `npm exec -- playwright install chromium --only-shell` | Install the matching Playwright browser                       |
| `npm run test:e2e`                                     | Test the production build on desktop and mobile Chromium      |
| `npm run preview`                                      | Preview the build locally                                     |

Build before running the browser tests. Playwright starts a dedicated preview server on port 4173.

## Backend

Run `npm run db:index` and `npm run db:seed -- catalog` after configuring the development database. Use `npm run dev:backend` for NestJS alone or `npm run dev:all` for both workspaces. The existing `npm run dev` starts the browser demo.

[Local backend setup](docs/backend-local-setup.md) · [Swagger](http://localhost:3000/api/docs) · [OpenAPI](docs/openapi.json) · [Backend delivery report](docs/phases-10-12-delivery.md)

## Routes

| Route                                                                                                                 | Experience                                                                                         |
| --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `/`                                                                                                                   | Public brand story, cookie pairing, journey, and certificate preview                               |
| `/welcome`                                                                                                            | Minimal cup entry                                                                                  |
| `/onboarding`                                                                                                         | Start or resume the local demo                                                                     |
| `/onboarding/identity`, `/onboarding/drink`, `/onboarding/cookies`, `/onboarding/preferences`, `/onboarding/complete` | Five onboarding steps                                                                              |
| `/app`                                                                                                                | Personalized home showing declared preferences, observed purchase patterns, and milestone progress |
| `/app/account`                                                                                                        | Edit the demo profile and settings or reset demo data                                              |
| `/app/journey`                                                                                                        | Timeline from onboarding and eligible demo purchases                                               |
| `/app/purchases`, `/app/purchases/:purchaseId`                                                                        | Filterable history and itemized demo purchase details                                              |
| `/app/certificate`                                                                                                    | Progress toward 15 visits, issued artwork, PNG/PDF export and sharing                              |
| `/dev/purchase-simulator`                                                                                             | Vite development route for simulated purchases                                                     |
| `/app/recommendations`, `/app/recommendations/:recommendationId`                                                      | Opt-in personalized cookie pairings and saved details                                              |
| `/dev/recommendation-inspector`                                                                                       | Vite development route for recommendation policy, events and attribution                           |
| `/staff`                                                                                                              | Staff demo with QR, receipt recording, and transaction management                                  |
| `/admin`                                                                                                              | Administrative demo with marketing analytics, configuration, and reports                           |
| `/privacy`                                                                                                            | Explanation of demo storage, language, and QR context                                              |
| Unmatched paths                                                                                                       | Branded 404                                                                                        |

A cup link can use `/welcome?source=cup-qr`. The draft keeps the allowlisted entry channel. Demo purchases come from the development simulator. Commercial verification belongs to a future service.

Cookie experiences are available at [`/app/cookies`](http://localhost:5173/app/cookies). Open the rating form from a cookie in purchase details. Its route is `/app/purchases/:purchaseId/feedback/:productId`. Use [`/dev/feedback-inspector`](http://localhost:5173/dev/feedback-inspector) with the Vite development server to inspect local calculations.

Open [Purchase QR](http://localhost:5173/app/purchase-qr), [Staff](http://localhost:5173/staff), or [Admin](http://localhost:5173/admin) from the same browser and origin. The development-only [Demo control](http://localhost:5173/dev/demo-control) provides reproducible synthetic personas and reporting data. [Presentation walkthrough](docs/presentation-guide.md)

## Frontend

React, strict TypeScript, Vite, React Router, Tailwind CSS, Motion, Lucide, and TanStack Query. Fonts and images are served locally. Arabic is the default with RTL layout. English switches the document to LTR and the preference survives reload.

See the [frontend architecture](docs/architecture.md), [customer profile](docs/customer-profile.md), [purchase domain](docs/purchase-domain.md), [behavior rules](docs/customer-behavior.md), [development simulator](docs/purchase-simulator.md), and [implementation roadmap](docs/roadmap.md).

## Brand assets and current scope

The supplied logo appeared inline in the brief. The matching 550×550 raster from the supplied Yummy listing provided a clean downloadable copy of the calligraphy and subtitle. The application crops its surrounding margins for the display mark and scales the same raster for the favicon. The source image is preserved in `frontend/src/assets/brand/reference.jpg`. An owner-supplied vector or high-resolution master is still needed for future large-format branding. [Supplier listing](https://yummy-app.com/3a-taree2-academy/?language=ar) · [Source raster](https://yummy.ps/upload/1590/030e204f-78ef-11f0-83b4-7c1e52787998%402x.jpg)

Coffee-and-cookie photos are locally hosted, generated editorial illustrations. They depict an illustrative pairing and carry no official product or packaging claims. See [Brand assets](docs/brand-assets.md) for provenance and replacement details.

The browser stores the local profile, settings, simulated purchases, and opt-in recommendation events. Resetting the profile removes its purchase and recommendation records. The default production build omits the purchase simulator and recommendation inspector. The staff and administration routes remain public previews. A future production host will need an SPA history fallback and an absolute Open Graph image URL for social crawlers.

The delivery reports record verified scenarios and results. [Phase 5 delivery](docs/phase-5-delivery.md) · [Phases 7–9 delivery](docs/phases-7-9-delivery.md)

## Verification captures

Playwright captures onboarding, purchase, recommendation, and feedback screens under `artifacts/phase-2/` through `artifacts/phase-5/`. Coverage includes RTL and LTR, eight viewport widths, reduced motion and automated axe checks in desktop and mobile Chromium. The browser suite starts an additional dev server on port 4174 to exercise development tooling. [Recommendation engine](docs/recommendation-engine.md) · [Recommendation inspector](docs/recommendation-inspector.md) · [Feedback guide](docs/cookie-feedback.md) · [Feedback inspector](docs/feedback-inspector.md)
