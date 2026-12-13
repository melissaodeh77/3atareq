# Backend readiness and API boundaries

The NestJS API now exposes authenticated customer, catalog, staff, receipt and engagement operations at `/api/v1`. The OpenAPI contract and development database setup are available locally. Connected frontend use and server aggregate analytics belong to Phase 13. [Backend architecture](backend-architecture.md) · [OpenAPI](openapi.json) · [Phase 13 plan](phase-13-integration-plan.md)

The frontend prototype remains browser-local. Persisted demo records have no identity or verification authority. Production accounts need verified identity, recovery, an approved retention policy and deployment-level security controls. Phase 6 location and notifications remain planned, with independent consent fields already present in customer profiles. [Security](backend-security.md) · [MongoDB schema](database-schema.md)
