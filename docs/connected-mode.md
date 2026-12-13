# Connected and demonstration modes

Use Node.js 24 LTS or another supported version shown in the workspace manifest. In PowerShell, open a new terminal after installing Node and use `npm.cmd`.

| Use                   | Commands from the repository root                                                                                                  | Address                 |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| Demonstration         | `npm.cmd ci`, `npm.cmd run dev`                                                                                                    | `http://localhost:5173` |
| Connected development | Start backend with `npm.cmd run dev:backend`, then run `npm.cmd run dev:connected` in another terminal                             | `http://localhost:5175` |
| Connected build       | `npm.cmd run build`, `npm.cmd run build:backend`, then start Nest with `FRONTEND_DIST=../frontend/dist` from the backend workspace | `http://localhost:3000` |
| Packaged demo         | `npm.cmd run build:demo`, `npm.cmd run preview -- --outDir dist-demo`                                                              | Vite preview address    |

Use an Atlas development database or a transaction-capable local replica set. Set the local backend values in the ignored `backend/.env` using `backend/.env.example` for field names. Include the connected browser origin in `CORS_ALLOWED_ORIGINS`. Run `npm.cmd run db:index` once for the chosen database so the new collections and TTL indexes are available. Create staff and administrator accounts through the authorized development setup described in [backend local setup](backend-local-setup.md).

The Playwright connected harness starts its own replica set and same-origin app on loopback. It inserts named test staff and branches into a fresh database and stops the fixture at the end of the run. Run `npm.cmd run test:e2e:connected` after installing the Playwright Chromium binary.

## Authentication and purchases

```mermaid
sequenceDiagram
  actor C as Customer browser
  participant A as Nest API
  participant D as MongoDB
  actor S as Staff browser
  C->>A: Register or sign in
  A->>D: Verify user and start refresh session
  A-->>C: Memory access token and HttpOnly refresh cookie
  C->>A: Request opaque purchase token
  A-->>C: QR and manual code
  C-->>S: Present one of the codes
  S->>A: Resolve code at assigned branch
  A-->>S: Safe nickname and expiry
  S->>A: Confirm reviewed items and idempotency key
  A->>D: Verify and consume token with receipt in transaction
  A-->>S: Authoritative receipt
  C->>A: Refresh purchase history or refetch on focus
  A-->>C: Eligible receipt and updated journey
```

The connected app holds the access token in memory. Refresh uses the API cookie and is serialized across browser tabs where Web Locks is available. Account changes clear customer queries. Staff review prices and the server checks the same prices before consuming a token. Retrying the same reviewed submission uses the same idempotency key.

Customer routes cover onboarding, nickname, recommendations, offers, purchases, cookie feedback, certificate, branch directory and notifications. Purchase history and journey refetch on focus with a short polling interval while open. Staff choose an assigned branch, use camera or manual code, review the cart, and confirm it. An authorized cashier can cancel or refund from the receipt. Administrators use the dashboard for aggregates and management for catalog, branches, staff, customer list, purchase oversight, and versioned marketing policy.
