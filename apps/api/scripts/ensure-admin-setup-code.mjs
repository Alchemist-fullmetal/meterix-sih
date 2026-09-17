import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(scriptDir, '..');
const repoRoot = path.resolve(apiRoot, '../..');
const envPath = path.join(repoRoot, '.env');

if (!fs.existsSync(envPath)) {
  console.error('[admin-setup] .env does not exist. Create it from .env.example first.');
  process.exit(1);
}

let source = fs.readFileSync(envPath, 'utf8');
const linePattern = /^PHOENIX_ADMIN_SETUP_CODE=(.*)$/m;
const existingMatch = source.match(linePattern);
const existing = existingMatch?.[1]?.trim() ?? '';

if (existing) {
  console.log('[admin-setup] Initial-admin setup code is already configured in .env.');
  process.exit(0);
}

const code = `ADM-${crypto.randomBytes(16).toString('hex').toUpperCase()}`;
if (linePattern.test(source)) source = source.replace(linePattern, `PHOENIX_ADMIN_SETUP_CODE=${code}`);
else source = `${source.replace(/\s*$/, '')}\nPHOENIX_ADMIN_SETUP_CODE=${code}\n`;
fs.writeFileSync(envPath, source, 'utf8');

console.log('');
console.log('[admin-setup] Generated a one-time initial administrator setup code and saved it to .env.');
console.log(`[admin-setup] Code: ${code}`);
console.log('[admin-setup] Use this only in the Register admin form. Once the first ADMIN exists, the API permanently refuses initial-admin registration.');
console.log('');
