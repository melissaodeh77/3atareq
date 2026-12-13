# Private cookie feedback

The customer can open Cookie Experiences at `/app/cookies`, or open a specific rating from the customer home or purchase details at `/app/purchases/:purchaseId/feedback/:productId`. The form uses the product name saved on the transaction, the purchase date in Asia/Hebron, and the recorded branch.

## Data and eligibility

`CookieFeedback` stores a versioned record with a stable feedback ID, customer ID, purchase ID, product ID, rating, reasons, plain-text comment, creation timestamp, and update timestamp. The existing purchase analysis validates, deduplicates, and scopes records before the feedback module projects one opportunity per cookie product in each eligible transaction. An eligible purchase is completed and verified. Pending, rejected, cancelled, refunded, invalid, foreign, and drink-only records yield zero opportunities. Historical products can be rated using their valid purchase snapshots. Purchase quantities, onboarding answers, and recommendation interactions do not create opportunities.

The composite identity is customer, purchase, and product. Creating a second review for that identity fails even if the user submits twice. Editing requires the existing feedback ID, retains its creation timestamp, and replaces its values. Removal requires confirmation and resets the manual opportunity while suppressing automatic prompts for that experience. Feedback never changes a transaction, eligible visit count, purchase attribution, or certificate progress.

| Stars | Interpretation |
| ----- | -------------- |
| 1     | Very negative  |
| 2     | Negative       |
| 3     | Neutral        |
| 4     | Positive       |
| 5     | Very positive  |

Each optional reason pairs a stable code with either `positive` or `improvement`. Codes are `taste`, `texture`, `size`, `sweetness`, `coffee-pairing`, `freshness`, and `other`. A customer can describe both what worked and what could improve across any overall rating. The optional comment is limited to 500 UTF-16 code units, trimmed, validated, and displayed as text. Users are asked to leave personal details out. Analytics and recommendations use structured evidence.

## Prompts and invalidation

The automatic card opens its eligibility window 60 minutes after purchase and expires at 7 elapsed days. One prompt is shown at a time. Pending products from the first recorded cookie transaction take precedence. Remaining ties use newest purchase time and stable purchase/product identifiers. Later suppresses the same opportunity for 24 elapsed hours. Skip suppresses it indefinitely while that opportunity remains in local history. Manual rating is available immediately for eligible purchases and remains available after postponement, skipping, or expiration.

When an existing purchase becomes ineligible, its existing feedback is visible with an ineligibility notice and can be removed. It is excluded from active insights, recommendations, and metrics. The feedback becomes valid again if the purchase is restored to eligibility and the timestamps are consistent. Removing the transaction or its cookie product removes orphaned reviews and prompt state. Simulator preset identities depend on the scenario and reference time. Feedback with an unreadable or unsaved purchase association stays ineligible until the purchase store can be reconciled safely.

Verified staff receipts create the same purchase-product opportunities. Cancelled and refunded receipts preserve local feedback history with an ineligible status. Administrative satisfaction displays only valid aggregates. [Analytics definitions](analytics-metric-definitions.md)

## Local persistence and consent

The typed repository uses `atareeq.feedback-demo.v1`. It validates the envelope, scope, identities, timestamps, ratings, reasons, and prompt actions on restore. Malformed customer buckets are excluded. Unsupported versions are preserved and edits fall back to the session. If browser storage fails, the interface reports the session-only state. The demo reset coordinates feedback, purchases, recommendations, and profile data. A reset affects the current customer's bucket. There is no multi-tab transactional synchronization. Future production persistence must provide authoritative, atomic operations.

Ratings and their history stay available with personalization disabled. They are voluntary and stored in this browser. Consent gates the use of feedback in recommendations and the recording of personalized recommendation events.

## Proposed NestJS and MongoDB contracts

Use authenticated `GET /customers/me/feedback`, `GET /customers/me/feedback/opportunities`, `GET /customers/me/feedback/:feedbackId`, `POST /customers/me/feedback`, `PATCH /customers/me/feedback/:feedbackId`, and `DELETE /customers/me/feedback/:feedbackId`. Read models could use `GET /customers/me/cookie-experience` and `GET /customers/me/taste-profile`. Update the existing customer preference through `PATCH /customers/me/preferences/favorite-cookie`.

Use CustomerFeedback and FeedbackPromptState collections with unique compound indexes on customerId, purchaseId, and productId. Index customerId and updatedAt for private history. Retain server-owned event timestamps for future longitudinal analysis. The service must derive identity from authentication, resolve authoritative purchase verification and product snapshots, enforce consent and uniqueness, and authorize all reads, updates, and deletion. The local demo has no backend and transmits no feedback.
