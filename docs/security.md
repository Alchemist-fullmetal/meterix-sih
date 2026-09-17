# Phoenix security model

## Authentication

Phoenix uses JWT access tokens for authenticated API access. Public authentication exposes only business registration and login. OFFICER and ADMIN roles cannot be selected through public registration.

## First administrator

A new persistent database has no known default administrator credentials. The one-time initial administrator is created with:

```bash
npm run bootstrap:admin
```

The command requires `DATABASE_URL` and `PHOENIX_BOOTSTRAP_*` configuration, refuses to create another bootstrap administrator if an ADMIN already exists, and does not expose an HTTP bootstrap endpoint.

## Jurisdiction trust boundary

Business registration may create an organization with:

```text
jurisdiction_id = NULL
jurisdiction_status = PENDING_ASSIGNMENT
```

when no district/state mapping exists. This permits real account creation without trusting client-supplied jurisdiction IDs. Verification applications are blocked until the organization and instrument have a server-assigned jurisdiction.

Administrators can assign pending organizations only within configured administrative jurisdiction scope.

## Persistent data

Normal Phoenix startup requires PostgreSQL through `DATABASE_URL`. `pg-mem` is reserved for explicitly configured automated tests. Authentication data therefore does not disappear simply because the API process restarts.

## Secrets

Do not commit `.env`, JWT secrets, certificate-signing secrets, audit-chain secrets, or bootstrap passwords. Remove the one-time bootstrap password from local environment configuration after administrator creation.

## Object authorization

Owner access is organization-scoped. Officer field inspection requires explicit assignment and verification scope. Administrative operations remain jurisdiction-scoped. Public certificate verification exposes only the intended certificate verification record.
