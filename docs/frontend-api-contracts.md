# Frontend REST contracts

The existing browser demo still uses local repositories. `frontend/src/services/backendApi.ts` provides the new transport boundary and typed authentication, QR and interaction data. `frontend/.env.example` specifies only the public `VITE_API_BASE_URL`. Application routes are undisrupted. MongoDB credentials and signing keys remain in the backend environment.

The versioned API uses bearer access, the HttpOnly refresh session cookie, and structured errors with request identifiers. Page results carry `items`, `page`, `limit` and `hasMore`. Swagger exposes the current contract as JSON for client generation. [OpenAPI JSON](openapi.json) · [Backend startup](backend-local-setup.md) · [Integration plan](phase-13-integration-plan.md)
