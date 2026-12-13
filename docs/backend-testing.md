# Backend tests and development datasets

```powershell
npm.cmd run typecheck:backend
npm.cmd run lint:backend
npm.cmd run format:check
npm.cmd run build:backend
npm.cmd run test:backend
npm.cmd run test:backend:e2e
```

The HTTP tests use Supertest, Nest, the official MongoDB binary and an isolated temporary replica set. They choose a randomized `atareeq_test_*` database and replace connection and signing configuration within the test process. They deliberately exercise simultaneous confirmations and a database-rejected audit write. They never drop or seed the configured Atlas database.

## Development data

After index setup, `npm.cmd run db:seed -- catalog` inserts missing illustrative catalog products and unverified branches by stable slug. Existing catalog edits take precedence. Optional separate account commands use local environment variables.

| Command                                                                   | Required local inputs                                        |
| ------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `npm.cmd run db:seed -- admin`                                            | `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`       |
| `npm.cmd run db:seed -- staff`                                            | `SEED_STAFF_EMAIL` and `SEED_STAFF_PASSWORD`                 |
| `npm.cmd run db:seed -- synthetic benchmark 280 2026-12-01T12:00:00.000Z` | `SEED_SYNTHETIC_PASSWORD` and a past UTC reference timestamp |
| `npm.cmd run db:seed -- reset-synthetic benchmark --confirm`              | Exact generated dataset identifier                           |

Account bootstrap requires local passwords of at least 16 characters. Synthetic datasets use deterministic identities and timestamps and mark synthetic purchases explicitly. The first personas start with five coffee-only visits, fourteen eligible visits and fifteen eligible visits. Reset is scoped to marked profiles and aborts if a platform staff receipt references the selected profiles. Catalog and unrelated accounts remain in place. Seed commands reject production and require a named development or test database. [Delivery verification](phases-10-12-delivery.md)
