# Customer onboarding and demo profile

## Customer routes

Customers can start at the landing page or at cup welcome. The onboarding entry offers a new demo, resumes the furthest reached step of a saved draft, or opens the existing customer home. The five steps are identity, drink, cookies, preferences, and completion. Drink and cookie choices are optional. A valid nickname and selections are written as they change. The final action creates the profile and opens the customer home.

The router lets visitors revisit reached steps with Back or Forward. A deep link without a draft returns to the start. A link to an unreached step returns to the furthest reached step. Completed profiles open the customer home when navigating directly to a step. These route checks guide the experience. Server-side authentication and authorization will be required for any protected feature.

The `source=cup-qr` parameter goes through the shared allowlist parser. Starting a draft preserves that entry source. Later links preserve the recorded value. Cup context describes where the visitor started. Verification belongs to the future purchase service.

## Domain and demo catalog

A draft and a completed profile share a generated demo ID, schema version, optional made-up nickname, timestamps, entry source, declarations, and settings. Drafts also record the furthest reached step. Completion replaces the draft with a profile and records the completion timestamp. The ID and creation timestamp survive refresh, completion, and editing. The declared preferences and settings share a preference update timestamp.

Declared preferences use stable drink and cookie IDs, a self-reported cookie experience, and explicit nulls for skipped choices. The demonstration catalog contains cappuccino, latte, Americano, espresso, mocha, iced latte, another drink, and unsure. Cookie choices are chocolate chunk and double chocolate. These are illustrative options without approved product claims. A preferred cookie can be saved after reporting prior experience. Changing that experience to a choice without prior experience clears the favorite cookie.

The customer home reads declared preferences from the completed profile and derives observed behavior from eligible simulated purchases in a separate repository. Empty histories begin at zero toward 15. Editing declarations preserves the customer's stable purchase scope. [Customer behavior](customer-behavior.md)

## Data access and storage

`createCustomerRepository` owns storage and exposes the operations to start, read, save, complete, update, and reset the demo. React subscribes to the repository through a context and `useSyncExternalStore`. Calls are synchronous for browser storage. The existing TanStack Query provider is available for a future asynchronous API adapter and server state.

The versioned namespace is `atareeq.customer-demo.v1`. A single record is persisted as JSON with `schemaVersion: 1`, so changing a draft to a completed profile uses one write. Repeating completion returns the existing profile with its original ID. Data read from storage is checked for object shape, enumerated values, nickname format, timestamps, valid progress, and version before use. The decoder copies known fields. Invalid JSON and unsupported versions offer a new demo. Future releases should explicitly migrate supported schemas before replacing the versioned record.

When browser storage is blocked, the repository supports an in-memory session. A failed write displays a persistence message and keeps current changes for the session. A failed deletion of a known saved record keeps the experience and offers a retry. Confirmed reset removes the demo profile and associated simulated purchases. The existing `atareeq.language` key and unrelated records remain available. Demo data is scoped to the browser origin. The demo supports a single profile and uses no cross-device or cross-tab coordination.

## Language, privacy, and preferences

The app language uses the existing locale preference and is reflected in the demo record. Arabic defaults to RTL and English uses LTR. Personalized recommendations, future location reminders and future offer notifications are independent settings and default to off. Opting out stops pairing generation, presentation and new interactions. Historical events remain in this browser until profile reset, which clears that customer's recommendations, offer and purchase data. Future notification channels require separate consent and applicable browser or OS permission. [Recommendation privacy](recommendation-engine.md)

A made-up nickname is optional. Input is intentionally limited to short names using letters and name punctuation. Customers should choose a nickname they are comfortable leaving in a shared browser. The app uses no credential fields, precise location, external tracking, or operating-system permission requests. Demo IDs and browser data are editable by the person using the browser. They cannot support secure identity, verified transactions, official consent records, or analytics.

Cookie Experiences reuses the declared favorite-cookie field and adds optional selection source and timestamp metadata. An explicit change from Cookie Experiences updates that same preference. The customer may clear it. The demo reset also removes feedback and reminders for the active customer. Pairing consent independently gates feedback use in recommendations. [Cookie taste profile](cookie-taste-profile.md)

Completed profiles are registered in the scoped demo directory. Presentation mode switches the active profile explicitly. Customer reset also clears the directory entry, its certificate and active verification codes. [Shared demo data](shared-demo-data.md)

## Future NestJS REST boundary

| Workflow              | Candidate API boundary                                                                                          |
| --------------------- | --------------------------------------------------------------------------------------------------------------- |
| Customer registration | `POST /customers` with a server-validated registration flow and verification appropriate to the identity method |
| Authentication        | `POST /auth/sessions` and a dedicated verification flow with anti-abuse controls                                |
| Profile retrieval     | `GET /me` using the authenticated identity on the server                                                        |
| Profile updates       | `PATCH /me` with typed, validated editable fields                                                               |
| Customer preferences  | `GET /me/preferences` and `PATCH /me/preferences` for declarations and app settings                             |
| Consent management    | `GET /me/consents` and `PUT /me/consents/{purpose}` with explicit grants and revocation recorded by the server  |
| Account deletion      | `DELETE /me` with authenticated confirmation and the applicable retention process                               |

These are interface candidates for later phases. Backend work must define ownership, authentication and authorization, request validation, least-privilege access, consent records and withdrawal, retention and deletion, and idempotent verification. Production profile identifiers, verified transactions, and analytics will originate on the server. The demo record does not carry over into production by default.
