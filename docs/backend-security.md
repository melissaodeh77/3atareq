# Authentication and authorization

Public registration accepts email, password and an optional nickname. It assigns the customer role and creates the profile and first session together. Accounts use normalized unique email and Argon2id password hashing with a 19 MiB memory cost, two iterations and one lane. Staff accounts are created through an administrator. A local, explicitly invoked bootstrap command can create the first administrator. Email verification remains pending. No OTP or public role escalation is available.

Short-lived HS256 access JWTs carry user and session-family references, issuer, audience and expiry. Use `Authorization: Bearer ...` and hold the access token in memory. Each guarded operation rereads account status and checks for an active refresh family. Access expires after 15 minutes by default. Refresh families have an absolute seven-day lifetime. Refresh tokens are opaque, stored only as HMAC digests, and carried in a Strict SameSite, HttpOnly cookie scoped to `/api/v1/auth`. Production requires Secure cookies. Rotate once on refresh. Reuse revokes the family, including the newer refresh token. Clients should serialize refresh attempts.

| Role     | Boundary                                                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Customer | Own profile, purchases, QR, feedback, recommendations and certificates. Ownership is derived from the authenticated user reference.         |
| Staff    | Active assigned branches. Adjustment permission is a separate administrative assignment. Token resolution returns only nickname and expiry. |
| Admin    | Staff and customer account management, catalog and marketing policies, and authorized receipt oversight.                                    |

Refresh and logout requests require an exact allowed `Origin`. CORS uses an exact origin list and credential support. Register and login reject untrusted origins when present. The application rejects unexpected DTO fields, malformed identifiers, oversized JSON and unsupported financial inputs. Helmet supplies security headers, the request limiter bounds sensitive endpoints, and server logs carry request ID, method, status and duration. Audit summaries contain only selected business changes. MongoDB audit documents need deployment-level retention, export and tamper-detection controls.

Phase 13 needs a real browser session integration, a production domain and TLS topology, account verification and recovery, infrastructure rate limiting for multi-instance deployments, observability and a deployment security review. [NestJS application setup](https://docs.nestjs.com/first-steps) · [Purchase boundaries](purchase-api.md)
