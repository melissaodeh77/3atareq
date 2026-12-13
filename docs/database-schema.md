# MongoDB schema and indexes

All dates are UTC BSON dates and ISO 8601 in the public API. Business-day calculations use `Asia/Hebron`. Purchases embed immutable product and branch snapshots and carry ILS minor units as safe integers. Optional attribution and audit values are structured fields. Branch coordinates remain unverified by default.

| Collection                           | Integrity and access indexes                                                                                                                                                           |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`                              | Unique normalized email. Role, status and ObjectId for account lookups.                                                                                                                |
| `customer_profiles`                  | Unique user reference. Purchase and contact identifiers remain separate.                                                                                                               |
| `refresh_sessions`                   | Unique HMAC digest. Partial unique active family. User and revocation lookup. TTL on purge time.                                                                                       |
| `products`, `branches`               | Unique slug, active product/category index and active branch index. Product category stays fixed after creation.                                                                       |
| `purchases`                          | Unique reference. Partial unique token association and cashier/idempotency key. Customer/time, customer/eligibility/time, branch/time and global time. Sparse synthetic dataset index. |
| `purchase_tokens`                    | Unique HMACs for QR and fallback. Partial unique issued token per profile. Customer/status lookup and delayed TTL cleanup.                                                             |
| `recommendations`                    | Unique public ID, customer/generation time and partial unique primary per customer.                                                                                                    |
| `recommendation_events`              | Unique customer/request key and public event ID. Customer and recommendation chronology.                                                                                               |
| `offers`                             | Unique customer/campaign and public ID. The stored version and terms remain historical.                                                                                                |
| `purchase_attributions`              | Unique purchase and customer lookup. Projection reflects current purchase eligibility.                                                                                                 |
| `feedback`, `feedback_prompt_states` | Unique customer/purchase/product. Feedback time index supports recent records.                                                                                                         |
| `certificates`                       | Unique customer/type/threshold and public certificate ID. Status and issuance-time lookup.                                                                                             |
| `marketing_configurations`           | Unique version and partial unique current record. Baseline rules are version 1.                                                                                                        |
| `audit_logs`                         | Actor/time, entity/time and operation/time. Audit entries omit secrets and raw feedback.                                                                                               |

`npm.cmd run db:index` explicitly creates collections and adds declared indexes. The running API disables automatic creation and indexing. An index conflict blocks the command. Plan a reviewed migration for conflicting or changed keys before changing a database. Schemas reject undeclared fields on typed application writes, and DTOs validate external input before persistence.

Operational secrets use projections with `select: false`. Application projections and explicit response DTOs provide an additional boundary. TTL deletion is asynchronous and operational queries enforce expiration directly. No database drop is part of index setup or synthetic reset. [Mongoose transactions](https://mongoosejs.com/docs/transactions.html)
