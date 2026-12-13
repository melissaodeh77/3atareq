# Phase 13 integration plan

1. Generate and validate TypeScript clients from the OpenAPI specification. Connect customer, staff and admin login to server sessions. Keep access tokens in memory and serialize refresh.
2. Add an explicit backend mode and retain the current demo repositories for offline presentation. Connect profile, journey, history, feedback and recommendations to the server through TanStack Query.
3. Connect customer QR issuance, staff resolution, recording and adjustments to authoritative server endpoints. Preserve the same idempotency key through a retry and invalidate affected queries after writes.
4. Connect catalog and versioned marketing settings. Serve filtered aggregate analytics and report exports on the server and wire the admin views to those scopes.
5. Move connected-mode certificate progress and status to the server while retaining the existing bilingual artwork and exports. Record notification interactions after Phase 6 supplies confirmed location and delivery sources.
6. Verify both modes, authentication and ownership in browser tests. Define allowed data backfills, Email verification and recovery, privacy retention and deployment controls before a production rollout.

Existing browser records stay demonstration data. Any fixture import belongs to an explicitly isolated development dataset. [REST contracts](frontend-api-contracts.md)
