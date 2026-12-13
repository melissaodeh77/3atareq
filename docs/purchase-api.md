# Customer, catalog and purchase API

All paths below begin with `/api/v1`. Guarded routes derive caller identity from a bearer access token. Ordinary list endpoints accept one-based `page`, `limit` up to 100 and `order=asc|desc`. Purchase lists also accept `from` and `through` ISO timestamps, `branchId`, `productId` and `status`.

| Caller   | Endpoints                                                                                                                                                                                                                                                                |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Customer | `GET/PATCH /customers/me`, `PATCH /customers/me/onboarding`, `PATCH /customers/me/preferences`, `PATCH /customers/me/preferences/favorite-cookie`, `GET /customers/me/purchases[/:id]`, `POST /customers/me/purchase-tokens`, `DELETE /customers/me/purchase-tokens/:id` |
| Staff    | `GET /staff/me`, `GET /staff/me/branches`, `POST /staff/purchase-tokens/resolve`, `GET /staff/purchases[/:id]`, `POST /staff/purchases`, `POST /staff/purchases/:id/cancel`, `POST /staff/purchases/:id/refund`                                                          |
| Admin    | `GET/POST /admin/staff`, `PATCH /admin/staff/:id`, `GET /admin/customers`, `POST /admin/customers/:id/disable`, `GET /admin/purchases[/:id]`, `GET/POST /admin/products`, `PATCH /admin/products/:id[/status]`, `GET/POST /admin/branches`, `PATCH /admin/branches/:id`  |
| Public   | `GET /products[/:id]`, `GET /branches[/:id]`                                                                                                                                                                                                                             |

Declared preferences stay separate from observed behavior. Location, promotion and personalization preferences have independent values. Deactivation disables sign-in and revokes sessions while preserving transaction evidence. Future account deletion requires an approved retention policy. Staff assignments and adjustment permission can only be edited by an administrator. Off-branch details return a scoped absence.

## QR and transactional writes

The static cup QR is an entry link. A customer requests a fresh purchase token which invalidates their previous issued token. The response contains an opaque QR payload, an independent 10-hex-digit fallback and a server deadline five minutes after issuance. Both lookup values are stored as peppered HMACs. Token resolution requires an authorized operating branch and returns only nickname and expiry. Resolution leaves the token usable. A customer can revoke their own issued token.

The cashier sends a confirmation with a client-generated `Idempotency-Key`. Send the code and branch with product slugs and integer quantities. Catalog prices, category, labels, subtotal and total come from the server. Demonstration offers have no automatic discount. Duplicate line slugs, inactive items, inactive branches and out-of-range monetary values fail validation.

```json
{
  "branchId": "academy",
  "code": "<issued QR payload or manual fallback>",
  "items": [
    { "productId": "cappuccino", "quantity": 1 },
    { "productId": "chocolate-chunk", "quantity": 1 }
  ]
}
```

The transaction checks current cashier scope and token status, uses a consistent active catalog snapshot, conditionally consumes the token, writes the receipt, increments the owner revision and inserts the audit entry. MongoDB retries transient conflicts. A unique token-to-purchase index prevents a second purchase across processes. Transaction retries contain no external side effects. A failed mandatory audit write aborts the receipt and token consumption.

The receipt idempotency index is scoped to the cashier. The fingerprint covers the token reference, branch and ordered product quantities. QR and fallback normalize to the same token. Identical retries return HTTP 200 with the same receipt identity and current receipt state. Conflicting requests return 409. New receipts return 201. Resolved tokens are retained for 30 days beyond expiry to support historical retry lookups.

## Adjustments and review

Cancellation and full refund both start from completed, verified purchases. The assigned cashier needs adjustment permission. The original lines, recorded value and receipt identity remain in history. The transition records the actor, time, previous and new state, request ID and reason. Optional operational notes are visible only on staff and admin receipt responses. Adjustment audits omit the note.

Catalog edits preserve earlier purchase snapshots. The delivered catalog and prices are illustrative and branch coordinates remain unverified. Staff-recorded receipts are authoritative within this platform. They represent no payment settlement or commercial refund. [OpenAPI](openapi.json) · [Schema and indexes](database-schema.md)
