import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const failures = [];
const mustExist = [
  'apps/api/src/request-logging.interceptor.ts',
  'apps/api/src/api-exception.filter.ts',
  'apps/api/migrations/010_backend_release_hardening.sql',
  'apps/api/migrations/011_regulatory_source_audit.sql',
  'apps/api/migrations/012_current_verification_policy.sql',
  'apps/api/migrations/013_privileged_self_registration.sql',
  'apps/api/migrations/015_regulatory_execution_layer.sql',
  'apps/api/regulatory/200_general_rules_audit_20260910.sql',
  'apps/api/regulatory/210_current_verification_policy_20260910.sql',
  'apps/api/regulatory/220_nawi_runtime_reconciliation_20260911.sql',
  'apps/api/regulatory/230_execution_modes_20260914.sql',
  'apps/api/src/generic-rule-evaluator.ts',
  'regulatory-db/source_data/doca_general_rules_index_2026-09-10.json',
  'docs/FRONTEND_API_CONTRACT.md',
  'apps/api/test/integration.mjs'
];
for (const rel of mustExist) if (!fs.existsSync(path.join(root, rel))) failures.push(`missing ${rel}`);

const controller = read('apps/api/src/app.controller.ts');
const moduleFile = read('apps/api/src/app.module.ts');
const database = read('apps/api/src/database.service.ts');
const test = read('apps/api/test/integration.mjs');
const docs = read('docs/FRONTEND_API_CONTRACT.md');
const registry = read('apps/api/src/registry.service.ts');
const policy = read('apps/api/src/policy.service.ts');
const migrateScript = read('apps/api/scripts/migrate.mjs');
const bootstrapScript = read('apps/api/scripts/bootstrap-admin.mjs');
const setupCodeScript = read('apps/api/scripts/ensure-admin-setup-code.mjs');
const authService = read('apps/api/src/auth.ts');
const authModal = read('apps/web/src/modals/AuthModal.tsx');
const seedScript = read('apps/api/scripts/seed-test-accounts.mjs');
const envExample = read('.env.example');
const startBat = read('START_METERIX.bat');
const workflowDoc = read('docs/system-workflow.md');
const dataModelDoc = read('docs/data-model.md');

for (const fragment of [
  '@Get("health/readiness")',
  '@Get("notifications")',
  '@Patch("notifications/:id/read")',
  '@Patch("notifications/read-all")',
  '@Get("regulatory/source-audit")',
  '@Get("regulatory/provisions")',
  '@Get("regulatory/verification-policy")',
  '@Get("regulatory/instrument-types")',
  '@Get("applications/:id/inspection/plan")',
  '@Patch("applications/:id/inspection/tests/:testCode")',
  '@Post("applications/:id/inspection/finalize-dynamic")',
  '@Post("applications/:id/inspection/decision")',
  '@Post("auth/register-admin")',
  '@Post("auth/register-officer")',
  '@Post("admin/officer-invites")',
  '@Get("admin/officer-invites")',
  '@Patch("admin/officer-invites/:id/revoke")'
]) if (!controller.includes(fragment)) failures.push(`controller missing ${fragment}`);
if (!controller.includes('ServiceUnavailableException') || !controller.includes('Meterix is not ready to process verification workflows')) failures.push('readiness endpoint may report ready while the regulatory SQL layer is unavailable');

for (const fragment of ['APP_INTERCEPTOR', 'RequestLoggingInterceptor', 'APP_FILTER', 'ApiExceptionFilter']) {
  if (!moduleFile.includes(fragment)) failures.push(`app.module missing ${fragment}`);
}
for (const fragment of ['schema_migrations', 'regulatory_seed_history', '010_backend_release_hardening.sql', '011_regulatory_source_audit.sql', '012_current_verification_policy.sql', '200_general_rules_audit_20260910.sql', '210_current_verification_policy_20260910.sql', '220_nawi_runtime_reconciliation_20260911.sql', 'PHOENIX_STRICT_REGULATORY_SEED_HASHES', 'preserve the previously-applied historical seed', 'immutable']) {
  if (!database.toLowerCase().includes(fragment.toLowerCase())) failures.push(`database service missing ${fragment}`);
}
if (test.includes('health.version, "0.5.0"')) failures.push('integration test still expects stale 0.5.0 version');
if (!test.includes('1.0.2')) failures.push('integration test does not verify backend 1.0.2');
for (const endpoint of ['/auth/login','/instruments','/applications','/applications/:id/inspection/plan','/certificates/:certificateNumber/verify','/notifications','/regulatory/source-audit','/regulatory/provisions','/regulatory/verification-policy']) {
  if (!docs.includes(endpoint)) failures.push(`frontend contract missing ${endpoint}`);
}

if (!registry.includes("frozen regulatory plan contains no required inspection tests")) failures.push('dynamic inspection finalization does not reject an empty/no-required-test regulatory plan');
if (!registry.includes('Certificate integrity verification failed; a PDF cannot be served for this record.')) failures.push('public certificate PDF does not refuse tampered certificate records');
if (!registry.includes('verification.status === "VALID" && row.pdf_storage_key')) failures.push('public certificate PDF may serve a stale issuance PDF after revocation/expiry');
if (!registry.includes('validUntil.getTime() <= Date.now()') || !registry.includes('status: currentStatus')) failures.push('authenticated certificate lists do not project expired certificates as EXPIRED');
if (!policy.includes('assertUserJurisdiction(user, record.jurisdictionId)')) failures.push('Officer/Admin application reads are not constrained by jurisdiction');
if (!policy.includes("Selected Officer is outside the application's Legal Metrology jurisdiction.")) failures.push('Officer assignment is not constrained to the application jurisdiction');
if (!registry.includes("o.type = 'LEGAL_METROLOGY_OFFICE' AND o.jurisdiction_id = $1")) failures.push('Officer list is not constrained to active Legal Metrology Offices in the application jurisdiction');
if (!registry.includes('AUTHORIZED_HUMAN_REVIEW') || !registry.includes('STRUCTURED/REVIEWED')) failures.push('Structured rule packs cannot complete through authorized human review');
if (!registry.includes('GENERIC_RULE_ENGINE') || !registry.includes('evaluateGenericRule')) failures.push('Generic regulatory evaluation engine is not wired into dynamic inspection capture');
if (!registry.includes("user.role !== 'OFFICER' || app.assignedOfficerId === user.id")) failures.push('Officer inspection listing may fail or expose inspections assigned to another officer');
for (const [name, script] of [["migrate", migrateScript], ["bootstrap-admin", bootstrapScript], ["seed-test-accounts", seedScript]]) {
  if (!script.includes('fileURLToPath(import.meta.url)') || !script.includes('repoRoot')) failures.push(`${name} script is not workspace-cwd safe`);
}
if (!migrateScript.includes('path.join(apiRoot, "migrations")')) failures.push('migration runner still resolves migrations relative to npm workspace cwd');
for (const key of [
  'PHOENIX_ADMIN_SETUP_CODE=',
  'PHOENIX_BOOTSTRAP_JURISDICTION_CODE=', 'PHOENIX_BOOTSTRAP_JURISDICTION_NAME=',
  'PHOENIX_BOOTSTRAP_JURISDICTION_DISTRICT=', 'PHOENIX_BOOTSTRAP_JURISDICTION_STATE=',
  'PHOENIX_BOOTSTRAP_OFFICE_NAME=', 'PHOENIX_BOOTSTRAP_OFFICE_ADDRESS='
]) if (!envExample.includes(key)) failures.push(`.env.example missing bootstrap setting ${key}`);

for (const fragment of ['EnableDelayedExpansion', '!DB_READY!', 'ensure-admin-setup-code.mjs', 'npm run migrate', 'npm run verify:static']) {
  if (!startBat.includes(fragment)) failures.push(`START_METERIX.bat missing startup guard: ${fragment}`);
}

// START_METERIX historically used an inline PowerShell Get-NetTCPConnection guard.
// V1.6 startup hardening moved that logic into a dedicated Node helper so CMD/PowerShell
// quoting cannot corrupt the pipe expression. Accept either implementation, but validate
// the new helper when it is selected by the launcher.
const legacyPortGuard = startBat.includes('Get-NetTCPConnection') && startBat.includes('4000,5173');
const nodePortGuard = startBat.includes('scripts\\reclaim-meterix-ports.mjs') || startBat.includes('scripts/reclaim-meterix-ports.mjs');
if (!legacyPortGuard && !nodePortGuard) failures.push('START_METERIX.bat missing startup port guard for 4000 and 5173');
if (nodePortGuard) {
  const reclaimPath = path.join(root, 'scripts/reclaim-meterix-ports.mjs');
  if (!fs.existsSync(reclaimPath)) {
    failures.push('START_METERIX.bat references scripts/reclaim-meterix-ports.mjs but the helper is missing');
  } else {
    const reclaim = fs.readFileSync(reclaimPath, 'utf8');
    for (const fragment of ['port: 4000', 'port: 5173', 'Meterix will not terminate an unknown process automatically', 'ready for a clean start']) {
      if (!reclaim.includes(fragment)) failures.push(`startup port-recovery helper missing safety contract: ${fragment}`);
    }
  }
}
if (startBat.includes('goto :dbready')) failures.push('START_METERIX.bat still uses the brittle goto-based database readiness loop');
for (const stale of ['Attach prototype rule profile + schedule', 'UNDER_REVIEW → SCHEDULED | FAILED', 'DEMO_NAWI_V1']) {
  if ((workflowDoc + '\n' + dataModelDoc).includes(stale)) failures.push(`current architecture documentation still contains stale text: ${stale}`);
}
if (!workflowDoc.includes('READY_TO_SCHEDULE') || !workflowDoc.includes('CERTIFICATE_PENDING')) failures.push('system workflow documentation does not describe the current guarded workflow');
if (!dataModelDoc.includes('dynamic inspection test results') || !dataModelDoc.includes('Regulatory schema')) failures.push('data-model documentation does not describe the V1.6 dynamic/regulatory model');


for (const fragment of [
  'officer_registration_invites',
  'hashReferenceCode(referenceCode)',
  'FOR UPDATE OF i',
  'used_at = NOW(), used_by_user_id',
  'timingSafeEqual',
  'PHOENIX_ADMIN_SETUP_CODE',
  'existingAdmin'
]) if (!authService.includes(fragment)) failures.push(`privileged registration hardening missing: ${fragment}`);
if (!setupCodeScript.includes('randomBytes(16)') || !setupCodeScript.includes('PHOENIX_ADMIN_SETUP_CODE')) failures.push('initial-admin setup-code generator is not cryptographically random/persistent');
for (const fragment of ["ADMIN: 'Register admin'", "OFFICER: 'Register officer'", '/api/auth/register-admin', '/api/auth/register-officer']) if (!authModal.includes(fragment)) failures.push(`role registration UI missing ${fragment}`);

const tempFiles = [];
walk(root, (file) => { if (/\.tmp$|~$/.test(file)) tempFiles.push(path.relative(root, file)); });
if (tempFiles.length) failures.push(`temporary files remain: ${tempFiles.join(', ')}`);

const migrations = fs.readdirSync(path.join(root, 'apps/api/migrations')).filter((n) => n.endsWith('.sql')).sort();
const expected = Array.from({length:12},(_,i)=>String(i+1).padStart(3,'0'));
for (const n of expected) if (!migrations.some((m)=>m.startsWith(`${n}_`))) failures.push(`migration ${n} missing`);
for (const seed of fs.readdirSync(path.join(root,'apps/api/regulatory')).filter((n)=>n.endsWith('.sql'))) {
  const text = read(path.join('apps/api/regulatory', seed)).trim();
  if (text.startsWith('BEGIN;') || text.endsWith('COMMIT;')) failures.push(`app regulatory seed ${seed} owns transaction instead of runner`);
}

if (failures.length) {
  console.error('Phoenix backend contract verification FAILED:');
  for (const f of failures) console.error(` - ${f}`);
  process.exit(1);
}
console.log(`Phoenix backend contract verification passed: ${migrations.length} migrations, frontend routes wired, request logging/error filter wired, immutable regulatory seed tracking present.`);

function read(rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); }
function walk(dir, cb) {
  for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, cb); else cb(full);
  }
}
