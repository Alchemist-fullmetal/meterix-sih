# Phoenix Backend 1.0 — Golden-Path E2E

The integration test `apps/api/test/integration.mjs` exercises a running PostgreSQL-backed Phoenix API from instrument registration through public certificate revocation.

## Prerequisites

1. Install dependencies.
2. Start PostgreSQL and configure `DATABASE_URL`.
3. Start Phoenix once so migrations/regulatory seed history are applied.
4. Set `PHOENIX_TEST_FIXTURES=1` and run `npm run seed:test-accounts` in a non-production database.
5. Start the API at `http://localhost:4000/api`.
6. Run `npm run test:integration`.

The test verifies health/readiness, three-role login, NAWI instrument registration, application/document scrutiny, scheduling, eligible officer assignment, frozen rule plan, server-side NAWI evaluation, certificate issuance, public verification, notification endpoints, revocation, and audit-chain integrity.
