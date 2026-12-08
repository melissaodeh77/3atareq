# عَ الطريق معك | A Tareeq With You

A bilingual customer experience for the Palestinian coffee house عَ الطريق. The first phase introduces a cup-to-web journey where familiar orders and new cookie experiences can become part of a customer’s story.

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

## Routes

| Route                                                                | Experience                                                           |
| -------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `/`                                                                  | Public brand story, cookie pairing, journey, and certificate preview |
| `/welcome`                                                           | Minimal cup entry                                                    |
| `/onboarding`                                                        | Onboarding introduction and Phase 2 availability notice              |
| `/app`                                                               | Customer space preview                                               |
| `/app/journey`, `/app/purchases`, `/app/certificate`, `/app/account` | Customer navigation previews                                         |
| `/staff`                                                             | Public development preview for future purchase verification          |
| `/admin`                                                             | Public development preview for future marketing analytics            |
| `/privacy`                                                           | Explanation of language preference and QR context                    |
| Unmatched paths                                                      | Branded 404                                                          |

A cup link can use `/welcome?source=cup-qr`. The experience passes the allowlisted source to onboarding for the current visit. Scanning a cup link confers no purchase verification or account state.

## Frontend

React, strict TypeScript, Vite, React Router, Tailwind CSS, Motion, Lucide, and TanStack Query. Fonts and images are served locally. Arabic is the default with RTL layout. English switches the document to LTR and the preference survives reload.

The route shell, feature modules, localization, and entry parsing are described in [Architecture](docs/architecture.md). Upcoming phases are recorded in [Roadmap](docs/roadmap.md).

## Brand assets and current scope

The supplied logo appeared inline in the brief. The matching 550×550 raster from the supplied Yummy listing provided a clean downloadable copy of the calligraphy and subtitle. The application crops its surrounding margins for the display mark and scales the same raster for the favicon. The source image is preserved in `frontend/src/assets/brand/reference.jpg`. An owner-supplied vector or high-resolution master is still needed for future large-format branding. [Supplier listing](https://yummy-app.com/3a-taree2-academy/?language=ar) · [Source raster](https://yummy.ps/upload/1590/030e204f-78ef-11f0-83b4-7c1e52787998%402x.jpg)

Coffee-and-cookie photos are locally hosted, generated editorial illustrations. They depict an illustrative pairing and carry no official product or packaging claims. See [Brand assets](docs/brand-assets.md) for provenance and replacement details.

Phase 1 provides static experiences and future-feature previews. The staff and administration routes are public development previews. The site collects no personal information, purchase records, or location data. The production host will need an SPA history fallback, and deployment should supply an absolute Open Graph image URL for social crawlers.

## Verification captures

Local visual QA captures are available in `artifacts/`. Automated browsers test key flows, both directions, eight viewport widths, reduced motion, and automated accessibility rules. Browser automation covers Chromium. Accessibility results reflect the automated checks run in those browsers.
