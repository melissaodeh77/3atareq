# عَ الطريق معك · Phases 6, 13 and 14 delivery

The workspace now has a connected customer app, staff purchase desk, and operational dashboard. The connected build serves React and NestJS on one origin. A separate browser-backed demo preserves the synthetic presentation scenarios. Development Atlas and isolated test databases have separate roles.

## Customer and staff

- Customers register or sign in, complete onboarding, and use the branch directory, consent settings, purchase code, purchase history, journey, recommendations, offers, cookie feedback, and notifications.
- Foreground location requires browser permission, an explicit start, and verified branch coordinates. The nearby API receives a branch ID. In-app reminders follow consent, quiet hours, and a rolling cooldown. See [location and notification details](location-engine.md).
- Customers can export a recognized journey certificate as PNG or PDF after 15 eligible receipts. A refund can revoke eligibility and disable export.
- Staff select an assigned branch and resolve a QR or a manual code. The server rechecks prices and records a receipt transactionally. A repeated submission with the same key returns the existing receipt. Authorized staff can cancel or refund eligible receipts.

## Administration

The dashboard reads server-generated summaries for purchases, products, branches, recommendations, ratings, notifications and certificates. The coffee-to-cookie funnel uses lifetime first-cookie history and strict stages. The dashboard compares eligible activity to the preceding period, counts repeat customers by product and first-cookie purchases by branch, and shows progression toward certificates. CSV exports include filtered aggregate sections. Management supports product and branch records, staff accounts and assignments, scoped customer and receipt lists, and selected versioned marketing settings.

Remaining analytics coverage includes additional marketing insight types, rating-to-repurchase analyses, and association of notification CTAs with subsequent recommendation interactions. See [analytics definitions and scope](admin-analytics-api.md).

## Architecture and local access

The Atlas-connected instance was started at `http://localhost:3015` and its readiness endpoint returned HTTP 200. The additive index command succeeded against the existing development database. Connected browser tests use separate loopback ports and a fresh MongoDB replica fixture.

- [Run the connected app and demo](connected-mode.md)
- [System diagrams](architecture.md)
- [OpenAPI specification](openapi.json)
- [Staging and production setup](deployment-guide.md)
- [Demonstration walkthrough](presentation-guide.md)

## Verification

- `npm test -- --pool=threads --maxWorkers=1 --testTimeout=30000` passed 123 tests across 10 files.
- `npm run test:backend` passed 10 tests.
- `npm run test:backend:e2e` passed 14 API integration tests across four suites on isolated replica sets.
- The three notification, pricing, and analytics integration tests and the connected Chromium dashboard/export scenario passed again after the report was expanded. The analytics test checks repeat purchase counts, the lifetime first-cookie boundary, and prior-period comparison.
- The Chromium demo regression covered 73 passing scenarios across the main run and targeted retries, with three project-specific skips. Evidence writers now use per-test output paths so reruns preserve the previous screenshots.
- The five connected Chromium scenarios passed, covering separate customer and staff sessions, shared MongoDB receipts and feedback, foreground notification privacy, administrative export and versioning, bilingual landing accessibility, and certificate issuance and revocation.
- Chromium, Firefox and WebKit passed Arabic and English layout checks on the landing, QR welcome, login and registration screens at 320, 375, 390, 430, 768, 1024, 1440 and 1920 px. Chromium and WebKit passed targeted landing axe scans. The local HTTP content security policy was corrected for WebKit. Production mode keeps the HTTPS upgrade policy.
- A Chromium test interrupted API access, verified the recovery state, and restored access by retrying into real sign-in.
- The connected certificate browser scenario issued the certificate at 15 verified receipts, downloaded PNG and PDF from the application, and removed export access after a refund. The PDF was rendered and inspected alongside the original PNG.
- The final isolated analytics benchmark used 500 customers and 5,000 receipts. Ten measured HTTP responses had a p50 of 568 ms, p95 of 957 ms, and a 2,400-byte aggregate payload. The query totals matched the fixture counts. These figures are for the development machine.
- The production dependency advisory lookup returned zero known vulnerabilities for the installed production dependency tree.
- The current OpenAPI document contains 64 paths.
- A scan of the nine connected JavaScript bundles found no development workflow routes or inspector code.

## Production readiness

The deployment files prepare a one-origin container and a CI test workflow. Container execution on a deployment host, hosted staging, TLS, backups and a restore exercise, production traffic, real-device GPS and camera, manual screen-reader checks, and café approvals require their corresponding environments. Live branch reminders require verified café coordinates. Product and promotional terms, privacy text, and branch data are business approval items. Browser push is outside the current feature set.

## Visual evidence

The `artifacts/phase-6`, `artifacts/phase-13` and `artifacts/phase-14` directories hold screenshots from isolated browser runs. Certificate exports in `artifacts/final-project` use a synthetic customer. The local screenshot set is assembled in `artifacts/final-project/contact-sheet.png`.
