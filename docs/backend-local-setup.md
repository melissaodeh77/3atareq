# Run the backend locally

Open PowerShell in the repository root. Use the Node.js version and npm supported by the workspace. If PowerShell cannot find `npm.cmd` after installing Node, reopen it or add the Node installation path to the current session.

```powershell
$env:Path = 'C:\Program Files\nodejs;' + $env:Path
npm.cmd ci
npm.cmd run db:index
npm.cmd run db:seed -- catalog
npm.cmd run dev:all
```

`npm.cmd run dev` and `npm.cmd run dev:frontend` serve the existing frontend. `npm.cmd run dev:backend` builds the shared rules and NestJS sources, then watches the built server files. Rebuild after editing backend TypeScript. Set `PORT` or `HOST` in `backend/.env` to change the backend bind address.

| Surface            | URL                                                                             |
| ------------------ | ------------------------------------------------------------------------------- |
| Frontend           | [localhost:5173](http://localhost:5173/)                                        |
| Swagger            | [localhost:3000/api/docs](http://localhost:3000/api/docs)                       |
| OpenAPI JSON       | [localhost:3000/api/docs-json](http://localhost:3000/api/docs-json)             |
| Process liveness   | [localhost:3000/api/v1/health/live](http://localhost:3000/api/v1/health/live)   |
| Database readiness | [localhost:3000/api/v1/health/ready](http://localhost:3000/api/v1/health/ready) |

Copy `backend/.env.example` to `backend/.env` for a fresh workspace. Set `MONGODB_URI` and `MONGODB_DB_NAME` using a dedicated development deployment. Set separate random secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` and `QR_TOKEN_PEPPER`. TTL values are seconds. The development origin list allows `http://localhost:5173` and the local Swagger origin `http://localhost:3000`. Production requires HTTPS origins, secure cookies and a separate database name, and disables Swagger. [Atlas setup](mongodb-atlas-setup.md) · [Environment and session rules](backend-security.md)

Run `npm.cmd run openapi:export` to refresh `docs/openapi.json`. It uses the configured connection to initialize Nest without applying indexes or changing data.

Run `npm.cmd run test:backend` for Jest unit checks and `npm.cmd run test:backend:e2e` for HTTP and MongoDB checks. HTTP tests manage their own temporary MongoDB replica set and a randomized test database. The first test run downloads an official MongoDB test binary to ignored `artifacts/mongodb-test`. [Test and seed commands](backend-testing.md)
