# Backend behavior, recommendations and reconciliation

The NestJS engagement module reads owned MongoDB receipts and runs the same pure TypeScript rules as the frontend. The adapter supplies catalog snapshots, lifecycle records, feedback and server time. One completed and verified receipt counts once, regardless of quantity. Invalidated purchases leave eligible totals, product repeat, taste evidence and certificate counts. Ties in favorite product use total quantity, latest eligible purchase and stable product identifier. Business days use `Asia/Hebron`.

| Endpoint under `/api/v1/customers/me`                                            | Behavior                                                                                              |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `GET /behavior`, `GET /journey`                                                  | Visit and item counts, eligible value, recorded preferences, repeat purchases, and derived milestones |
| `GET /recommendations[/:id]`, `POST /recommendations/:id/events`                 | Current and eligible saved suggestions, interactions and reconciliation                               |
| `GET /offers`, `GET /purchase-attributions`                                      | Eligible demonstration offer and current purchase links                                               |
| `GET/POST /feedback`, `PATCH/DELETE /feedback/:id`                               | Create, edit, remove or list owned cookie reviews                                                     |
| `GET /feedback/opportunities`, `POST /feedback/prompt`, `GET /cookie-experience` | Eligible experiences and reminder decisions                                                           |
| `GET /taste-profile`                                                             | Valid ratings, evidence, distinct observed and selected favorites, and current avoidance end          |
| `GET /certificate-progress`, `GET /certificates[/:id]`                           | Eligible count and authoritative certificate status                                                   |

## Recommendations, attribution and offers

The ranker keeps cold start, coffee only, first cookie, repeat, explorer and reactivation segments. Declared drink choice and observed drinks are separate evidence. Active catalog, dismissals and recent negative ratings are hard constraints. Ratings and explicit favorites influence eligible alternatives. Reasons are structured codes with evidence stored at generation.

Marketing configuration starts with the prototype defaults. A confident observed preference requires three eligible drink receipts. Recommendations and dismissal cooldowns default to seven days, reactivation to fourteen days, and rating avoidance to thirty days. The first-cookie offer is 15 percent with seven days' validity. `GET/PATCH /api/v1/admin/marketing-configuration` keeps versioned records and uses `expectedVersion` to reject conflicting edits. Existing offers keep their original terms. Existing recommendations and events keep their generation evidence and attribution window.

A client reports allowed interaction types and a request key. Impressions require the configured visible duration and share of the surface. Recorded timestamps reflect server receipt time. The backend stores no client-supplied conversions. Eligible cookie purchases strictly after a qualifying interaction may be associated. A click wins over an impression, then latest touch and stable ordering break ties. The output separates click-through, view-through, first purchase, repeat, full pairing and demo offer match. Association is descriptive. Each purchase has at most one current primary link.

An offer appears only for the eligible current recommendation and expires without automatic reissue. Eligibility requires consent and active products. Matching purchases preserve historical terms and leave commercial redemption outside the workflow.

## Feedback and certificates

Feedback requires an eligible owned receipt with the specified cookie. One cookie line creates one opportunity regardless of quantity. Ratings are integers 1–5, reason pairs are unique and comments are plain text up to 500 characters. Removing feedback deletes its comment and records a prompt decision. Refunds invalidate reviews for taste and satisfaction while leaving each owned historical review available until removed.

The fifteenth chronological eligible receipt sets the certificate milestone. Issuance retains an identity and nickname snapshot. A refund below fifteen revokes it and a later eligible sale restores the same record. Previously downloaded copies stay with their recipients. Image and PDF rendering remain in the frontend.

## Consistency and recovery

Every purchase commit and adjustment updates the customer revision in its database transaction. Affected derived data reconciles on the next relevant authenticated read or feedback write. These operations serialize on the customer profile and persist the projection and certificate audit in a transaction. The API recalculates eligibility before returning current offers, recommendations or certificates. If a derived transaction fails, the next read retries from the underlying records. There is no background event dependency.

Personalization starts off and disabling it suppresses suggestions and new interactions immediately. Existing permitted historical evidence remains in the database. Routine calculation queries are indexed and bounded per customer. The API reports unavailable if one customer's history exceeds 5,000 eligible receipts, 1,400 recommendations, 7,500 events or 7,500 feedback or prompt rows. Phase 13 can introduce incremental projections for larger histories. [OpenAPI](openapi.json) · [Database indexes](database-schema.md)
