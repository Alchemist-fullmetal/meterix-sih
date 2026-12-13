# Meterix V1.6 Web Typecheck Hotfix

## Fixed from the reported Windows startup failure

1. `apps/web/src/dashboards/AdminDashboard.tsx`
   - Removed the undefined shorthand property `role` from the POST `/api/admin/users` payload.
   - The backend `CreatePrivilegedUserDto` does not accept a role field and `AuthService.createPrivilegedUser()` always inserts `role='ADMIN'`, so the frontend must not send an undefined client role.

2. `apps/web/src/lib/api.ts` / Vite typings
   - Added `apps/web/src/vite-env.d.ts` containing `/// <reference types="vite/client" />`.
   - Added `"types": ["vite/client"]` to `apps/web/tsconfig.json`.
   - This provides the `ImportMeta.env` / `VITE_API_BASE_URL` typing required by TypeScript.

## Verification performed after the hotfix

- `npm run verify:static` — PASS, repeated 3 consecutive times.
- Targeted check: no undefined `role,` shorthand remains in AdminDashboard.
- Targeted check: Vite client types are explicitly loaded in both the source environment declaration and web tsconfig.
- Targeted check: Admin creation payload matches the backend DTO; the server remains authoritative for assigning the ADMIN role.

## Important

This hotfix does not change business registration, officer reference-code registration, regulatory SQL, migrations, or inspection workflows.
