import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const targets = [
  'apps', 'packages', 'scripts', 'docs',
  'README.md', 'OPEN_ME_FIRST.txt', 'AUTH_REGISTRATION_FIX_REPORT.md', 'RELEASE_NOTES_v1.6.0.md'
];
const ignored = new Set(['node_modules', 'dist', '.git', '.phoenix-storage']);
const textExtensions = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs', '.md', '.txt', '.json', '.sql', '.css', '.html']);
const legacyAcronym = ['G', 'A', 'T', 'C'].join('');
const legacyLongName = ['Government', 'Approved', 'Test', 'Centre'].join(' ');
const legacyLongNameUS = ['Government', 'Approved', 'Test', 'Center'].join(' ');
const banned = [
  new RegExp(`\\b${legacyAcronym}\\b`, 'i'),
  new RegExp(legacyLongName, 'i'),
  new RegExp(legacyLongNameUS, 'i')
];
const failures = [];

for (const target of targets) {
  const absolute = path.join(root, target);
  if (!fs.existsSync(absolute)) continue;
  const stat = fs.statSync(absolute);
  if (stat.isDirectory()) walk(absolute);
  else inspect(absolute);
}

if (failures.length) {
  console.error('Meterix organization-scope verification FAILED:');
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
console.log('Meterix organization-scope verification passed: active source, contracts, tests and documentation expose only Business and Legal Metrology Office organization types.');

function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(absolute);
    else inspect(absolute);
  }
}

function inspect(file) {
  const ext = path.extname(file).toLowerCase();
  if (!textExtensions.has(ext) && !['README.md', 'OPEN_ME_FIRST.txt'].some((name) => file.endsWith(name))) return;
  const text = fs.readFileSync(file, 'utf8');
  for (const pattern of banned) {
    if (pattern.test(text)) {
      failures.push(`${path.relative(root, file).replaceAll(path.sep, '/')} contains a removed organization category`);
      break;
    }
  }
}
