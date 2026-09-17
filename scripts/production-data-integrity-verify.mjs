import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const failures = [];
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const database = read('apps/api/src/database.service.ts');
const authModal = read('apps/web/src/modals/AuthModal.tsx');
const workspace = read('apps/web/src/dashboards/WorkspaceContext.tsx');
const domain = read('apps/web/src/types/domain.ts');
const seedTests = read('apps/api/scripts/seed-test-accounts.mjs');

for (const forbidden of [
  'TS-HYD',
  'TS-RNG',
  'TS-MED',
  'Hyderabad Legal Metrology Office',
  'Rangareddy Legal Metrology Office',
  'Medak Legal Metrology Office'
]) {
  if (database.includes(forbidden)) failures.push(`production DatabaseService still contains hard-coded operational seed: ${forbidden}`);
}

if (!database.includes('if (this.usingMemory)')) failures.push('automated-test-only pg-mem seed guard is missing');
if (!database.includes('Production jurisdictions, offices, users')) failures.push('DatabaseService does not document empty production operational state');
if (!domain.includes('instruments: []') || !domain.includes('applications: []') || !domain.includes('certificates: []')) {
  failures.push('frontend emptyAppData does not initialize operational collections empty');
}
if (!authModal.includes("'/api/auth/register-business'") || !authModal.includes("'/api/auth/register-admin'") || !authModal.includes("'/api/auth/register-officer'")) {
  failures.push('registration UI is not API-backed');
}
if (!seedTests.includes('PHOENIX_TEST_FIXTURES') || !seedTests.includes('NODE_ENV') || !seedTests.includes('production')) {
  failures.push('test account seeding is not explicitly gated away from production');
}

if (failures.length) {
  console.error('Meterix production-data integrity verification FAILED:');
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
console.log('Meterix production-data integrity verification passed: no hard-coded production offices/jurisdictions, operational UI starts empty, and demo account seeding remains test-gated.');
