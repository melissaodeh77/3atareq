# Phases 10–12 delivery

Verification took place on 11–12 December 2026, Hebron time.

| Phase | Status      | Result                                                                                                                                                |
| ----- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 6     | Planned     | Location and promotion consent are modeled independently. Location tracking and notification analytics await Phase 6.                                 |
| 10    | Implemented | NestJS application, validated environment, MongoDB Atlas, health, Swagger and real authentication.                                                    |
| 11    | Implemented | Persistent profiles, catalog, staff branch assignments, single-use purchase QR, atomic receipts and audit history.                                    |
| 12    | Implemented | Server-authoritative recommendations, attribution, feedback, offers and certificate reconciliation, with pure domain rules shared by Vite and NestJS. |
| 13    | Planned     | The OpenAPI contract and typed frontend transport are ready to support integration.                                                                   |

## Atlas development setup

The `3atareq` Atlas project uses the free `3atareq-dev` cluster. AWS Ireland was selected for the M0 region. The application account has `readWrite` on `atareeq_dev` and is restricted to the development cluster. The project IP access list admits the workstation address. The connection URI and signing secrets are stored in the Git-ignored `backend/.env`.

Authenticated connectivity, replica-set topology and a read-only transaction were verified. Explicit collection and index setup and the illustrative catalog seed ran successfully against `atareeq_dev`. The running API returned ten products and three branches from Atlas. The HTTP and concurrency tests used a separate temporary local replica set with the official MongoDB 8.3.16 binary. [Atlas setup](mongodb-atlas-setup.md) · [Local setup](backend-local-setup.md)

## Architecture and security

`backend/` is a strict TypeScript npm workspace. Its modules cover environment, database, authentication, customer and staff administration, catalog, purchases, engagement and audit. `packages/shared-domain/` contains reusable purchase analysis, recommendation, tracking, feedback and certificate rules. Schema projections and explicit serializers protect internal identifiers and secrets. The API includes validation, request IDs, a bounded request body, a CORS allowlist, rate limits and secure HTTP headers.

The main dependencies are NestJS 12.6.3, Nest Mongoose 12.0.2, Mongoose 9.13.4, Nest Swagger 12.1.3, Nest Throttler 6.8.0, Argon2 2.2.2 and JOSE 6.3.1. Jest 30.5.2 and Supertest 7.3.2 verify the API. [NestJS compatibility](https://docs.nestjs.com/faq/versions) · [Mongoose transactions](https://mongoosejs.com/docs/transactions.html)

Registration creates a customer identity, its profile and a refresh family in a transaction. Passwords use Argon2id, bearer tokens default to 15 minutes and the opaque refresh credential rotates within an absolute seven-day family. MongoDB stores a keyed digest, and the browser gets an HttpOnly cookie. Reuse revokes the family. Account status and branch assignments are enforced on the server. [Schema, indexes and relationship diagram](backend-architecture.md) · [Database integrity](database-schema.md) · [Authentication and security](backend-security.md)

## Purchases and engagement

Staff resolve a five-minute opaque QR or a separate fallback code. Confirmation reads the current active catalog, validates authorized branch access, computes ILS minor units and stores immutable receipt snapshots. One transaction consumes the token, creates the receipt, updates the customer revision and writes the audit. Database uniqueness protects token replay and cashier-scoped idempotency. Staff cancellation and refunds retain the original receipt and reconcile its eligibility. [Purchase API and idempotency](purchase-api.md)

Behavior derives from eligible receipts. Recommendations incorporate consent, active products, purchase patterns and valid cookie reviews. A configuration revision and evidence snapshot travel with each recommendation. Qualifying interactions are timestamped by the server. Attribution prioritizes clicks and requires a qualifying cookie purchase after the interaction. Demo offers retain their terms and have no payment operation. Feedback is available only for owned cookie experiences. Relevant reads reconcile the fifteenth-visit certificate and preserve its identity through revocation and restoration. [Engagement rules and consistency](backend-recommendation-engine.md)

## Verification

| Check                                                      | Result                                                                                                                                                                                                                                                                   |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Backend TypeScript, ESLint, build and workspace formatting | All passed.                                                                                                                                                                                                                                                              |
| Backend unit tests                                         | 10 passed for environment validation and security defaults.                                                                                                                                                                                                              |
| Backend HTTP integration                                   | 11 passed in three suites. The replica-set scenarios covered refresh reuse, authorization and customer isolation, concurrent token consumption, audit-write rollback, idempotent confirmation, feedback and attribution, catalog deactivation and certificate lifecycle. |
| Frontend regression                                        | The final run passed TypeScript, ESLint and the production build, 113 unit and integration cases, and 73 Chromium desktop and mobile cases. Three browser cases are intentionally skipped by project configuration.                                                      |
| OpenAPI and readiness                                      | Atlas-backed readiness returned HTTP 200. The live contract matched all 55 exported paths. Chromium rendered Swagger and submitted a local request that returned the expected validation response.                                                                       |
| Credential isolation                                       | Git ignores the local backend environment. The configured connection string, database password and signing secrets were absent from 41 public or compiled files.                                                                                                         |
| Isolated performance sample                                | One run produced 280 customers, 2,532 synthetic transactions, 208 recommendation events and 208 ratings in 641 ms. After login, a behavior and certificate request pair took 39 ms on the local replica set. Production throughput remains unmeasured.                   |

Verification corrected a Mongoose schema hydration issue, transaction retry behavior for embedded documents and a recommendation write that initially passed a session as an update field. A Supertest callback issue was corrected without changing the expected response. The frontend test runner timed out on a lazy route in an earlier run. The final single-worker suite passed all 113 cases.

## Local access and remaining work

Use `npm.cmd run dev:frontend` for Vite, `npm.cmd run dev:backend` for NestJS or `npm.cmd run dev:all` to start both. Run `npm.cmd run db:index` to apply indexes and `npm.cmd run db:seed -- catalog` to add illustrative products and branches. Account bootstrap and synthetic seed commands are separate. [Exact commands and URLs](backend-local-setup.md) · [Seed and test setup](backend-testing.md) · [HTTP walkthrough](backend-api-walkthrough.md)

Open [Swagger](http://localhost:3000/api/docs) or [database readiness](http://localhost:3000/api/v1/health/ready). A generated specification is available for client code generation. [OpenAPI JSON](openapi.json)

The browser UI retains its local demo mode. Phase 13 will connect live authentication, customer and staff routes, certificates and admin queries. Phase 6 remains planned. Production operation still requires verified account recovery and email, approved product data and branch coordinates, deployment-wide rate limiting, retention decisions and load testing. [Frontend contracts](frontend-api-contracts.md) · [Phase 13 plan](phase-13-integration-plan.md)
