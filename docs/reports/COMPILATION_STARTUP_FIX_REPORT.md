# Meterix V1.6 — Compilation + Startup Repair

This repair addresses the TypeScript watch-mode failure that reported 147 errors after startup.

## Root causes fixed

1. **Workspace packages were started before their type/runtime outputs existed.**
   `@phoenix/contracts` and `@phoenix/core` are local workspaces whose package metadata points to `dist/`. The startup path ran `nest start --watch` without first building those shared workspaces. This made TypeScript report `Cannot find module '@phoenix/contracts'` / `@phoenix/core`, which then caused the large cascade of `RequestUser.role/id/organizationId/jurisdictionId` errors.

   Fix: root `predev` and `predev:api` now run `build:shared`, and `START_METERIX.bat` runs the full project typecheck before launching dev mode.

2. **NestJS 10 API mismatch.**
   The source imported `TooManyRequestsException`, which is not exported by the pinned `@nestjs/common@10.4.17` used by this project.

   Fix: rate limiting now throws `HttpException(..., HttpStatus.TOO_MANY_REQUESTS)`.

3. **bcryptjs had no declaration file in this dependency set.**

   Fix: added a narrow local `bcryptjs.d.ts` declaration for the two APIs used by Meterix (`compare` and `hash`).

4. **Dynamic inspection status inference was too narrow.**
   `resultStatus` was inferred from the DTO as only PASS/FAIL/NOT_APPLICABLE/RECORDED even though the database and contracts also support `PENDING_EVALUATION`.

   Fix: explicitly typed the local result status to include `PENDING_EVALUATION`.

5. **Rule-profile code narrowing was not stable enough for strict TypeScript.**

   Fix: after backend resolution/fallback, the selected rule-profile code is validated and stored in a guaranteed string before calling `getRuleProfile`.

6. **Static source verifier attempted to transpile `.d.ts` files.**

   Fix: declaration files are now skipped by the transpile-only syntax verifier; they remain included in real TypeScript compilation.

## Startup hardening

`START_METERIX.bat` now performs this order:

1. Environment/admin-code setup
2. Dependency install when missing
3. Safe port recovery for 4000/5173
4. PostgreSQL startup/readiness
5. Database migrations
6. **Full TypeScript typecheck** (builds shared packages first)
7. Static/regulatory/integration verification
8. Dev API + frontend launch

This prevents the launcher from reaching watch mode with unresolved workspace types.

## Verification performed for this artifact

The full repository static verification suite passed after the repair, including structure, TypeScript syntax transpilation, backend contract, frontend/API integration, privileged-registration checks, organization-scope checks, production-data integrity, regulatory dataset/SQL/source audit, regulatory DB coverage and source hygiene.

The static suite was run repeatedly before packaging. The archive intentionally excludes `node_modules` and generated `dist` output so the target machine performs a clean dependency install/build.
