# Demo purchase domain

A purchase has a stable ID, customer and branch IDs, a UTC purchase timestamp, currency, line items, subtotal, discount, final total, transaction status, verification status, source, an optional external reference, and creation/update timestamps. Each line has an ID within the purchase, product ID, bilingual name snapshot, category, quantity, unit price, and line total. One record can contain multiple lines and units across categories.

## Catalog and monetary values

The shared catalog uses the existing drink and cookie identifiers where available. Onboarding's “another drink” and “not sure” are declarations. The demo product catalog contains six drinks, chocolate chunk, double chocolate, oat cookie, and still water. Academy, Rafidia, and City Center are demo branch choices. Prices, availability and branch labels are illustrative. Approved menu, prices, availability, and branch records are business inputs for a future authoritative catalog. Existing drink photography is reused from Phase 2.

All money uses integer ILS minor units. A line total is quantity times unit price. The subtotal is the sum of line totals. The transaction total is subtotal less the optional discount, bounded between zero and subtotal. New transactions require an active product and branch. History retains supplied bilingual names and prices when catalog entries change or are retired. A historically known branch ID must remain in the branch registry.

The local simulator bounds a transaction to 30 lines with up to 999 units per line. Monetary fields are capped at 999,999,999 minor units. These are demo limits.

## Status and eligibility

| Dimension    | States                                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------------- |
| Transaction  | Completed, cancelled, fully refunded                                                                     |
| Verification | Pending, simulated verified, rejected                                                                    |
| Source       | The demo repository accepts `demo-simulator`. Future staff and POS sources belong to server integration. |

An eligible purchase is a structurally valid, unique, completed transaction in the current customer scope with simulated verified status. Quantity, amount or discount do not change the one-transaction contribution. Cancelled, refunded, pending, and rejected records stay visible in history. The refund state represents a full refund. Partial refunds require a separate model.

## Persistence and isolation

The purchase repository stores an envelope with `schemaVersion: 1` and the records under `atareeq.demo-purchases.v1`. The existing profile key remains `atareeq.customer-demo.v1`. Reads and mutations scope to the active demo customer ID. References and purchase IDs are unique across the store, and item IDs are unique within a transaction. A duplicate record or external reference conflict in the supported persisted schema is excluded along with its duplicate. Invalid records are omitted with a visible notice. Unsupported versions leave the saved data untouched and accept changes for the current session only. Browser storage failures also allow session-only work with an explicit notice.

Existing purchase IDs remain attached to the profile through preference changes. Profile reset removes that customer's durable purchase rows before deleting the profile. A failed durable removal blocks reset. If the profile deletion then fails, the repository attempts to restore the purchase envelope and reports any rollback failure. The in-memory list and purchase summaries update through the existing React external store pattern. The application avoids an asynchronous query cache for this local synchronous repository.

Phase 5 joins private feedback to a valid historical cookie snapshot through customer, purchase, and product. A status change can invalidate feedback while retaining its history. An orphaned review or reminder is removed when the associated purchase-product disappears. [Feedback eligibility](cookie-feedback.md)

Staff transactions use the compatible `demo-staff` source. They persist the staff actor, branch-name snapshot, token reference and optional audited transition. The same eligibility selector applies to staff receipts and existing simulated records. [Staff workflow](staff-purchase-workflow.md)

## Future service

Browser records are demo inputs. A future NestJS service owns identity, authorization, creation, commercial verification, catalog validation, status changes, behavior, milestone eligibility, and marketing analytics. Source and status fields from a browser must be re-established by back-office data. Candidate read boundaries are `GET /customers/me/purchases`, `GET /customers/me/purchases/:purchaseId`, `GET /customers/me/behavior`, `GET /customers/me/journey`, `GET /customers/me/certificate-progress`, `GET /products`, and `GET /branches`. A future `POST /staff/purchases` will need authenticated staff scope, branch authorization and idempotency. The demo repository and browser-only checks are UI boundaries.
