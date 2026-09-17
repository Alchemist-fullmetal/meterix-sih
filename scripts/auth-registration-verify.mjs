import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const failures = [];
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const modal = read('apps/web/src/modals/AuthModal.tsx');
const admin = read('apps/web/src/dashboards/AdminDashboard.tsx');
const controller = read('apps/api/src/app.controller.ts');
const auth = read('apps/api/src/auth.ts');
const dto = read('apps/api/src/dto.ts');
const migration = read('apps/api/migrations/013_privileged_self_registration.sql');
const identityMigration = read('apps/api/migrations/014_privileged_identity_binding.sql');
const database = read('apps/api/src/database.service.ts');
const setup = read('apps/api/scripts/ensure-admin-setup-code.mjs');
const env = read('.env.example');

for (const fragment of [
  "(['OWNER', 'ADMIN', 'OFFICER'] as Role[])",
  "ADMIN: 'Register admin'",
  "OFFICER: 'Register officer'",
  '/api/auth/register-admin',
  '/api/auth/register-officer',
  'OFF-XXXX-XXXX-XXXX-XXXX'
]) if (!modal.includes(fragment)) failures.push(`AuthModal missing ${fragment}`);

for (const fragment of [
  '/api/admin/officer-invites',
  'Generate identity-bound code',
  'referenceCode',
  'Revoke',
  'Legal Metrology Office',
  'Employee / Service ID',
  'identity-bound'
]) if (!admin.includes(fragment)) failures.push(`Admin officer-invite UI missing ${fragment}`);

for (const fragment of [
  '@Post("auth/register-admin")',
  '@Post("auth/register-officer")',
  '@Post("admin/officer-invites")',
  '@Get("admin/officer-invites")',
  '@Patch("admin/officer-invites/:id/revoke")'
]) if (!controller.includes(fragment)) failures.push(`Controller missing ${fragment}`);

for (const fragment of ['RegisterAdminDto', 'RegisterOfficerDto', 'CreateOfficerInviteDto', '@Max(168)', 'employeeId', 'phoneNumber', 'designation', 'department', 'expectedRole']) {
  if (!dto.includes(fragment)) failures.push(`DTO validation missing ${fragment}`);
}

if (dto.includes('@IsIn(["OFFICER", "ADMIN"])')) failures.push('Direct privileged-user DTO still permits bypassing the Officer registration-code flow');
if (!admin.includes('Officer accounts must use an identity-bound registration code.')) failures.push('Admin UI does not clearly reserve direct provisioning for additional administrators');

for (const fragment of [
  'PHOENIX_ADMIN_SETUP_CODE',
  'system_bootstrap_state',
  'safeSecretEquals',
  'timingSafeEqual',
  'generateOfficerReferenceCode',
  'hashReferenceCode(referenceCode)',
  'FOR UPDATE OF i',
  'used_at = NOW(), used_by_user_id',
  'expires_at',
  'intended_normalized_email',
  'organization.jurisdiction_id !== actor.jurisdictionId',
  'identity_bound',
  'privileged_user_profiles',
  'normalizeEmployeeId',
  'normalizePhone'
]) if (!auth.includes(fragment)) failures.push(`Auth service hardening missing ${fragment}`);

for (const fragment of [
  'CREATE TABLE IF NOT EXISTS system_bootstrap_state',
  'CREATE TABLE IF NOT EXISTS officer_registration_invites',
  'code_hash TEXT NOT NULL UNIQUE',
  'expires_at TIMESTAMPTZ NOT NULL',
  'used_by_user_id',
  'revoked_at'
]) if (!migration.includes(fragment)) failures.push(`Migration missing ${fragment}`);
if (/reference_code\s+TEXT/i.test(migration)) failures.push('Migration persists a plaintext officer reference code');

for (const fragment of [
  'identity_bound BOOLEAN NOT NULL DEFAULT FALSE',
  'intended_employee_id',
  'intended_phone_number',
  'CREATE TABLE IF NOT EXISTS privileged_user_profiles',
  "'OFFICER_INVITE'",
  "'BOOTSTRAP'"
]) if (!identityMigration.includes(fragment)) failures.push(`Identity migration missing ${fragment}`);

for (const migrationName of ['013_privileged_self_registration.sql', '014_privileged_identity_binding.sql']) {
  if (!database.includes(migrationName)) failures.push(`DatabaseService automatic migration list missing ${migrationName}`);
}

if (!setup.includes("randomBytes(16)") || !setup.includes('PHOENIX_ADMIN_SETUP_CODE=')) failures.push('Admin setup-code generator is not cryptographically random/persistent');
if (!env.includes('PHOENIX_ADMIN_SETUP_CODE=')) failures.push('.env.example does not expose initial-admin setup configuration');

if (failures.length) {
  console.error('Meterix privileged-registration verification FAILED:');
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
console.log('Meterix privileged-registration verification passed: role-checked login, one-time admin bootstrap, Legal-Metrology-Office-only identity-bound single-use Officer codes, and official identity persistence are wired.');
