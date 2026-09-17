import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const failures = [];
const required = [
  'package.json',
  'apps/web/package.json',
  'apps/web/vite.config.ts',
  'apps/api/package.json',
  'apps/api/migrations/001_v0_5_0_schema.sql',
  'apps/api/migrations/012_current_verification_policy.sql',
  'packages/contracts/package.json',
  'packages/core/package.json',
  'regulatory-db',
  'docs/FRONTEND_API_CONTRACT.md',
  'docs/REGULATORY_AUDIT_2026-09-10.md',
  'infra/docker-compose.yml'
];
for (const rel of required) if (!fs.existsSync(path.join(root, rel))) failures.push(`missing ${rel}`);
if (fs.existsSync(path.join(root, 'server'))) failures.push('obsolete Meterix mini-backend /server still exists');
if (fs.existsSync(path.join(root, 'apps/web/src/legacy'))) failures.push('obsolete frontend legacy controller still exists');

const versions = new Map([
  ['package.json', '1.6.0'],
  ['apps/web/package.json', '1.6.0'],
  ['apps/api/package.json', '1.0.2'],
  ['packages/contracts/package.json', '1.0.2'],
  ['packages/core/package.json', '1.0.2']
]);
for (const [file, expected] of versions) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
  if (pkg.version !== expected) failures.push(`${file}: expected version ${expected}, got ${pkg.version}`);
  for (const section of ['dependencies','devDependencies']) {
    for (const [name, value] of Object.entries(pkg[section] ?? {})) if (value === 'latest' || value === '*') failures.push(`${file}: ${name} is not pinned`);
  }
}

const rootPkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
for (const workspace of ['apps/web','apps/api','packages/*']) if (!rootPkg.workspaces?.includes(workspace)) failures.push(`root workspace missing ${workspace}`);
const apiPkg = JSON.parse(fs.readFileSync(path.join(root, 'apps/api/package.json'), 'utf8'));
if (!apiPkg.scripts?.['seed:test-accounts']) failures.push('apps/api package missing seed:test-accounts script');

const migrations = fs.readdirSync(path.join(root,'apps/api/migrations')).filter((name)=>name.endsWith('.sql')).sort();
for (let i=1;i<=14;i++) {
  const prefix=String(i).padStart(3,'0')+'_';
  if (!migrations.some((name)=>name.startsWith(prefix))) failures.push(`application migration ${prefix}* missing`);
}

if (failures.length) {
  console.error('Meterix full-stack structure verification FAILED:');
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
process.stdout.write(`Meterix full-stack structure verification passed: React workspace + Phoenix 1.0.2 API + ${migrations.length} application migrations + regulatory database.\n`);
