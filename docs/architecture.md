# Frontend architecture

## Feature boundaries

- `src/app` owns route configuration, layouts, route focus, error boundaries, and page metadata. The public landing, entry pages, and application previews load as separate route modules.
- `src/features/landing` presents the public story, a sample recommendation, the six-step journey, and an illustrative certificate.
- `src/features/entry` presents cup welcome and onboarding. Both consume the same typed entry-context parser from `src/services`.
- `src/features/previews` contains the customer space and the public staff and administration previews. Customer navigation resolves to individual URLs with small, localized preview states.
- `src/components` holds shared buttons, navigation, brand marks, icon tiles, loading and status states, and section headings. Future forms, dialogs, and notifications can use the same tokens, semantic controls, and visible focus treatment when a workflow needs them.
- `src/i18n` owns bilingual dictionaries and sets document language and direction. CSS uses logical properties and directional icons follow the active language.
- `src/styles` defines Tailwind theme and CSS tokens, with responsive rules for the current pages.

## Data and state

The first phase consists of localized editorial content. The cup entry service accepts one allowlisted `source=cup-qr` value and returns `EntryContext | undefined`. Forward links reconstruct the query string from the typed result. Unknown parameters and duplicate source values are excluded. The source indicates entry channel and carries no authentication or purchase evidence.

URL state owns navigation and cup context. Component state owns transient controls such as the mobile disclosure. The language context owns locale and writes only the locale to local storage. React Router restores scroll position through its session-scoped state. A TanStack Query provider is ready for server state when an asynchronous feature lands.

Implement a feature’s data contract near the consuming feature. Define typed requests and results at the boundary, validate external JSON before converting it to frontend types, and expose errors in shapes that support localized feedback. Keep REST adapters in the data layer and call them from feature query and mutation hooks. In tests, substitute an in-memory adapter behind the same contract. No server-backed feature requires an adapter during this phase.

## Backend integration in later phases

The future NestJS modular monolith can expose REST endpoints organized by customer profile, purchases, recommendations, feedback, certificates, staff, and analytics. Enforce authentication, authorization, purchase validation, and administrative permissions on the backend. Treat all browser data and QR parameters as untrusted signals.

MongoDB Atlas and Mongoose belong to the backend. Keep persistence documents and database identifiers behind the API’s DTO mapping. Add indexes, authorization filters, idempotency, and consistency rules alongside the corresponding backend workflows.

## Static hosting and future PWA

Serve static assets from Vite’s output and configure SPA fallback for browser routes. The branded favicon, local fonts, and local image variants provide reusable assets for a future manifest and installable experience. A future deployment should set an absolute Open Graph image URL and consider prerendered metadata when social previews are required for individual routes.
