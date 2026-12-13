# Deployment preparation

The repository contains a Docker build for the connected React application and NestJS API on one origin, plus a GitHub Actions verification workflow. The workflow installs pinned dependencies, verifies formatting, runs TypeScript builds and runs both browser suites and the backend tests.

The container serves static files from `/app/frontend/dist`. SPA routes fall back to the connected entry HTML. Asset responses with content-hashed paths receive immutable caching. API responses and the SPA document use no-store. The connected client defaults to the relative `/api/v1` URL. Select a host with managed TLS and configure `CORS_ALLOWED_ORIGINS` as the exact HTTPS origin. Keep the deployment behind the host's trusted reverse proxy. Provision the project production database separately from the development database.

| Setting                                                      | Expected value in a hosted environment           |
| ------------------------------------------------------------ | ------------------------------------------------ |
| `NODE_ENV`                                                   | `production`                                     |
| `HOST` / `PORT`                                              | Interface and internal port supplied by the host |
| `MONGODB_URI`                                                | Secret from a restricted MongoDB database user   |
| `MONGODB_DB_NAME`                                            | Dedicated production database name               |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `QR_TOKEN_PEPPER` | Three independently generated secrets            |
| `CORS_ALLOWED_ORIGINS`                                       | Exact site HTTPS origin                          |
| `COOKIE_SECURE`, `SWAGGER_ENABLED`                           | `true`, `false`                                  |
| `BUSINESS_TIMEZONE`                                          | `Asia/Hebron`                                    |

Apply the additive index command against the selected staging database using a deployment credential with the necessary collection and index privileges. Confirm the new collections and expiration indexes. Verify `/api/v1/health/live` and `/api/v1/health/ready`, then verify authentication cookies over HTTPS and run the connected scenarios with test identities. Logs contain request ID, method, status, and duration. Route logs omit request payloads and credentials.

Before public launch, confirm the hosting and Atlas plans, data retention, restore procedure, administrator recovery, and billing with the café owner. Test a restoration into an independent database before recording a recovery target. Verify approved names, catalog, prices, branch coordinates, privacy text, promotional terms, and the public entry QR destination. Configure health monitoring and rollback to the last tested image. Hosted TLS, restore testing, physical-device checks and live staff rollout require their corresponding environments. [MongoDB Atlas backup documentation](https://www.mongodb.com/docs/atlas/backup/cloud-backup/overview/) · [Docker multi-stage builds](https://docs.docker.com/build/building/multi-stage/)
