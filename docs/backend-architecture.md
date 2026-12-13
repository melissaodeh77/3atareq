# Backend architecture

The `@atareeq/backend` workspace is a NestJS modular monolith with strict TypeScript, Mongoose and a versioned REST API. The Vite frontend remains a separate application. `packages/shared-domain` holds the browser-independent purchase, recommendation, feedback and certificate rules used by both applications.

| Module                   | Responsibilities                                                                                                                        |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Environment and database | Validate configuration, open and close Mongoose connections, check replica-set readiness and create explicit indexes                    |
| Authentication           | Customer identity, account login, refresh families, role guards and public account DTOs                                                 |
| People                   | Customer profile and independent preferences, privileged staff creation and branch assignments, customer deactivation                   |
| Catalog                  | Public active products and branches, privileged maintenance and soft deactivation                                                       |
| Purchases                | Short-lived QR and manual codes, checked prices, receipt writes, history, cancellation and refund                                       |
| Engagement               | Behavior and journey, versioned marketing policy, recommendations and qualifying events, offers, feedback, attribution and certificates |
| Audit                    | Transaction-scoped privileged and certificate audit entries with request identifiers                                                    |

The database uses ObjectId references. Public catalog slugs remain stable. Controllers validate inbound DTOs and map outward fields explicitly. Domain adapters normalize MongoDB data for shared pure rules before calculating behavior and reconcile inside a session. The frontend’s synthetic identities remain browser-local. No location service or notification event store is registered.

```mermaid
erDiagram
    USER ||--o| CUSTOMER_PROFILE : owns
    USER ||--o{ REFRESH_SESSION : has
    USER ||--o{ PURCHASE : records
    BRANCH ||--o{ PURCHASE : receives
    CUSTOMER_PROFILE ||--o{ PURCHASE_TOKEN : requests
    PURCHASE_TOKEN ||--o| PURCHASE : confirms
    CUSTOMER_PROFILE ||--o{ PURCHASE : owns
    PURCHASE ||--|{ PURCHASE_ITEM : snapshots
    PRODUCT ||--o{ PURCHASE_ITEM : identifies
    CUSTOMER_PROFILE ||--o{ RECOMMENDATION : receives
    MARKETING_CONFIGURATION ||--o{ RECOMMENDATION : versions
    RECOMMENDATION ||--o{ RECOMMENDATION_EVENT : records
    RECOMMENDATION ||--o| OFFER : proposes
    PURCHASE ||--o| PURCHASE_ATTRIBUTION : associates
    PURCHASE ||--o{ FEEDBACK : supports
    PURCHASE ||--o{ FEEDBACK_PROMPT : prompts
    CUSTOMER_PROFILE ||--o| CERTIFICATE : qualifies
    USER ||--o{ AUDIT_LOG : acts
```

The API writes a receipt, QR consumption, customer revision and audit entry in a single transaction. Derived data reconciles on the relevant protected reads and feedback mutations. [Schema and indexes](database-schema.md) · [Reconciliation](backend-recommendation-engine.md) · [Security](backend-security.md)
