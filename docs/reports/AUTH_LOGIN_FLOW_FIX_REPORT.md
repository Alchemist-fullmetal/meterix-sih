# Meterix V1.6 — Authentication/Login Flow Fix

## User-visible failures addressed

1. A successful `/api/auth/login` or registration could still be displayed as a failed authentication if `/api/organization` or `/api/regulatory/instrument-types` failed immediately afterward.
2. The frontend could delete a newly-issued valid JWT because auxiliary workspace initialization failed.
3. Browser transport failures surfaced as the raw and misleading `Failed to fetch` message.
4. Switching Business/Admin/Officer while the modal was in Register mode kept the modal in Register mode, making it easy to submit a registration while believing the screen was in Login mode.
5. Retrying registration after an earlier successful account creation could return `An account with this email already exists`, without explaining that Login should be used instead.

## Changes

### `apps/web/src/App.tsx`
- Commits the authenticated user immediately after the backend has authenticated the credentials.
- Loads organization and regulatory catalogue in the background with `Promise.allSettled`.
- Auxiliary workspace failures no longer invalidate a successful login/registration.
- Session restoration only deletes a stored token for a real HTTP 401 authentication rejection; transport/startup failures preserve the session token.

### `apps/web/src/modals/AuthModal.tsx`
- Checks `/api/health/readiness` before submitting credentials, preventing credential attempts while the API/database/regulatory runtime is not ready.
- No longer rolls back a valid token because workspace initialization failed.
- Switching account type always returns the modal to Login mode.
- A duplicate-email registration conflict switches to Login mode and explains that the existing account should be used.

### `apps/web/src/lib/api.ts`
- All browser `fetch()` calls are centralized through `safeFetch`.
- Transport failures are translated into a Meterix-specific message instead of exposing raw `Failed to fetch`.
- HTTP errors remain `ApiError` responses from the backend.
- Network failures remain non-`ApiError` transport failures so the existing offline queue continues to distinguish transport failures from server validation/auth failures.

### Regression protection
- Added `scripts/auth-flow-regression-verify.mjs`.
- Added `npm run verify:auth-flow`.
- Included the new authentication-flow regression verification in `npm run verify:static`.

## Backend authentication retained

The authoritative login algorithm remains server-side:
- normalize email;
- query PostgreSQL by `normalized_email`;
- bcrypt password comparison;
- active-user and active-organization checks;
- expected role check;
- issue signed JWT only after all checks pass.

No Firebase/Auth0/Supabase dependency was introduced.

## Verification performed in packaging environment

- Full source transpile verification: PASS.
- Authentication-flow regression verification: PASS.
- Full `verify:static`: PASS.
- Full `verify:static` repeated three consecutive times after the final auth changes: PASS x3.
- Regulatory/source/SQL/static package checks included in each full static verification: PASS.

The Windows launcher will still run its normal dependency install/typecheck/startup sequence on the target machine.
