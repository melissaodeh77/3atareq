# Frontend architecture

The workspace has two separate frontend entry paths. The connected build imports the authenticated router and uses the Nest API. Demo development and the separate demo artifact import the existing browser-backed application.

```mermaid
flowchart LR
  C[Customer browser] --> A[Nest API]
  S[Staff browser] --> A
  M[Admin browser] --> A
  A --> D[MongoDB replica set]
  A --> B[Shared domain rules]
  H[Isolated demo browser] --> B
```

```mermaid
erDiagram
  USER ||--o{ REFRESH_SESSION : authenticates
  USER ||--o| CUSTOMER_PROFILE : owns
  CUSTOMER_PROFILE ||--o{ PURCHASE_TOKEN : issues
  PURCHASE_TOKEN ||--o| PURCHASE : verifies
  BRANCH ||--o{ PURCHASE : records
  PURCHASE ||--o{ COOKIE_FEEDBACK : qualifies
  CUSTOMER_PROFILE ||--o{ RECOMMENDATION : receives
  RECOMMENDATION ||--o{ RECOMMENDATION_EVENT : records
  PURCHASE ||--o| PURCHASE_ATTRIBUTION : associates
  CUSTOMER_PROFILE ||--o| CERTIFICATE : earns
  CUSTOMER_PROFILE ||--o{ NOTIFICATION : receives
  NOTIFICATION ||--o{ NOTIFICATION_EVENT : records
```

```mermaid
flowchart LR
  A[Verified completed receipt] --> B[Purchase behavior]
  A --> C[Eligible cookie review]
  C --> D[Taste evidence and avoidance]
  B --> E[Versioned recommendation rules]
  D --> E
  E --> F[Current eligible suggestion]
  F --> G[Seen, saved, clicked or dismissed]
  B --> H{15 eligible receipts}
  H --> I[Issue or restore certificate]
  R[Refund or cancellation] --> B
  H --> J[Revoke when eligibility is lost]
```

See [authentication and purchase sequences](connected-mode.md), the [notification lifecycle](location-engine.md), and the [analytics data flow](admin-analytics-api.md).

## Feature boundaries

- `src/app` owns route configuration, layouts, route focus, error boundaries, and page metadata. Route modules load the landing, entry, customer, and workplace experiences independently.
- `src/features/landing` presents the public story, a sample recommendation, the six-step journey, and an illustrative certificate.
- `src/features/entry` presents cup welcome and the five onboarding steps. Both use the typed entry-context parser from `src/services`.
- `src/features/customer` owns the demo domain, bilingual choice labels, repository, forms, home, and account editor.
- `src/features/purchases` owns shared catalogs, validated purchase storage, pure behavior analysis, history, timeline and milestone surfaces. The Vite development route lazily imports the simulator.
- `src/features/feedback` owns purchase-product opportunities, private feedback persistence, prompt timing, taste summaries, and local satisfaction selectors. Cookie Experiences and the rating form use the same validated repository. The inspector is lazily imported in development.
- `src/features/recommendations` owns the pure ranking and attribution rules, localized pairings, visibility tracking and a scoped demo repository. Its development inspector is lazily imported and excluded from the production build.
- `src/features/previews` contains the customer layout and the public staff and administration previews.
- `src/components` holds shared buttons, navigation, brand marks, icon tiles, loading and status states, and section headings. Future forms, dialogs, and notifications can use the same tokens, semantic controls, and visible focus treatment when a workflow needs them.
- `src/i18n` owns bilingual dictionaries and sets document language and direction. CSS uses logical properties and directional icons follow the active language.
- `src/styles` defines Tailwind theme and CSS tokens, with responsive rules for the current pages.

- `src/features/certificates` owns issuance, artwork, export and presentation state.
- `src/features/staff` owns QR, demo sessions, audited receipts and staff operations.
- `src/features/admin` and `src/features/analytics` provide admin routes, reporting, policy configuration and pure aggregate selectors. The demo dataset generator loads in development only.

## Data and state

The cup entry service accepts one allowlisted `source=cup-qr` value and returns `EntryContext | undefined`. Forward links reconstruct the query string from the typed result. Unknown parameters and duplicate source values are excluded. A demo draft persists its entry channel on creation. Connected authentication and purchase verification use the NestJS API. The demo keeps its local repositories.

URL state owns navigation and initial cup context. The customer repository owns the versioned local demo record and validates restored data. The customer provider exposes that repository through React context, and route components subscribe with `useSyncExternalStore`. Component state holds transient UI such as mobile navigation and unsaved profile edits. The language context persists the global locale independently. React Router restores scroll position through its session-scoped state.

The purchase repository has its own versioned storage and customer scope. The home, history, detail, journey and certificate consume the same published snapshot. Behavior is derived on read and the simulator updates transactions through that repository. Define typed requests near their feature and validate external JSON before it reaches the UI. The demo injects storage, ID generation and time in tests. The TanStack Query provider is available for future asynchronous REST state. [Customer profile architecture](customer-profile.md) · [Purchase domain](purchase-domain.md)

The feedback provider observes purchases and profiles to reconcile local records. Consumer hooks derive eligibility and taste from the latest repository snapshots. The recommendation coordinator subscribes to feedback changes and evaluates current taste evidence with existing ranking rules. The repositories are the source of truth for these local features.

The shared commerce and directory stores extend the existing local record architecture. Staff and customer share the purchase repository. Administrative analytics read the same purchase, feedback, certificate and recommendation stores. [Shared demo data](shared-demo-data.md) · [Integration](frontend-integration.md)

## Backend and Phase 13

The NestJS API owns authentication, catalog and branch access, QR purchase confirmation, transaction audit and engagement decisions. MongoDB Atlas and Mongoose run in the backend workspace. Both applications use shared pure business rules. The Vite routes continue to use the local demo. Phase 13 will connect authenticated routes to the API. [Backend architecture](backend-architecture.md) · [Phase 13 plan](phase-13-integration-plan.md)

## Static hosting and future PWA

Serve static assets from Vite’s output and configure SPA fallback for browser routes. The branded favicon, local fonts, and local image variants provide reusable assets for a future manifest and installable experience. A future deployment should set an absolute Open Graph image URL and consider prerendered metadata when social previews are required for individual routes.
