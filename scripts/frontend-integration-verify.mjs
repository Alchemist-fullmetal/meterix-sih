import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const failures = [];
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const webRoot = path.join(root, 'apps/web');
const sourceFiles = [];
walk(path.join(webRoot,'src'));
const source = sourceFiles.map((file)=>fs.readFileSync(file,'utf8')).join('\n');
const controller = read('apps/api/src/app.controller.ts');
const main = read('apps/api/src/main.ts');
const vite = read('apps/web/vite.config.ts');
const offline = read('apps/web/src/lib/offline.ts');
const workspace = read('apps/web/src/dashboards/WorkspaceContext.tsx');
const officer = read('apps/web/src/dashboards/OfficerDashboard.tsx');
const equipment = read('apps/web/src/modals/EquipmentWizard.tsx');
const admin = read('apps/web/src/dashboards/AdminDashboard.tsx');
const business = read('apps/web/src/dashboards/BusinessDashboard.tsx');
const sw = read('apps/web/public/sw.js');
const apiClient = read('apps/web/src/lib/api.ts');
const app = read('apps/web/src/App.tsx');
const manifest = read('apps/web/public/manifest.webmanifest');
const authModal = read('apps/web/src/modals/AuthModal.tsx');

if (!vite.includes("target: 'http://127.0.0.1:4000'") && !vite.includes('target: "http://127.0.0.1:4000"')) failures.push('Vite /api proxy is not pointed at backend port 4000');
if (/4173/.test(vite + source)) failures.push('active frontend still references obsolete mini-backend port 4173');
for (const prohibited of ['window.prompt(', 'window.confirm(', 'window.alert(', '/api/inspections/', 'filePayload', 'referenceStandards']) if (source.includes(prohibited)) failures.push(`active frontend contains obsolete/prohibited pattern: ${prohibited}`);
if (admin.includes('href={`/api/applications/') && admin.includes('/content`')) failures.push('protected document content is opened without an Authorization header');
if (business.includes('href={`/api/certificates/') && business.includes('/pdf`')) failures.push('business certificate PDF bypasses VITE_API_BASE_URL');
if (equipment.includes('periodMonths')) failures.push('EquipmentWizard uses stale verificationPeriod.periodMonths instead of months');
if (!equipment.includes('/api/regulatory/instrument-types/${encodeURIComponent(typeCode)}')) failures.push('EquipmentWizard does not fetch the selected canonical instrument definition');

for (const fragment of [
  "indexedDB.open('meterix-offline', 4)",
  "type StoreName = 'snapshots' | 'queue' | 'evidence'",
  'userId: string',
  "rowsForUser<OfflineEvidenceRow>('evidence', user.id)"
]) if (!(offline + workspace).includes(fragment)) failures.push(`offline integration missing: ${fragment}`);
if (!workspace.includes('/inspection/evidence') || !workspace.includes('idempotencyKey: row.key')) failures.push('offline binary evidence upload queue is not wired to the server idempotently');
if (!officer.includes('/inspection/finalize-dynamic') || !officer.includes('/inspection/decision') || !officer.includes('/inspection/sync')) failures.push('Officer workspace is missing dynamic/authorized/offline inspection endpoints');
if (!officer.includes('planTests.length > 0') || !officer.includes('planTests.some((t) => t.required)')) failures.push('Officer dynamic inspection completion is not guarded against an empty/no-required-test regulatory plan');
if (!officer.includes('app.assignedOfficerId === user.id')) failures.push('Officer field workspace may display jobs assigned to other officers');
if (!officer.includes('openAuthenticatedResource(')) failures.push('Officer protected evidence viewer is not using authenticated resource loading');
if (!main.includes('geolocation=(self)')) failures.push('API Permissions-Policy blocks the Officer GPS feature');
if (!sw.includes("url.pathname.startsWith('/api/')")) failures.push('service worker may cache authenticated API responses');
if (!sw.includes('meterix-fullstack-v1-6')) failures.push('service worker cache namespace was not bumped for the integrated release');
for (const icon of ['/icons/meterix-192.png', '/icons/meterix-512.png']) {
  if (!manifest.includes(icon) || !sw.includes(icon) || !fs.existsSync(path.join(webRoot, 'public', icon.replace(/^\//, '')))) failures.push(`PWA icon is not fully wired: ${icon}`);
}
if (!apiClient.includes("meterix:unauthorized") || !apiClient.includes('hadToken')) failures.push('API client does not globally signal expiration of an existing authenticated session');
if (!app.includes("addEventListener('meterix:unauthorized'") || !app.includes('setUser(null)')) failures.push('App does not return to login when an authenticated session expires');

for (const fragment of [
  "ADMIN: 'Register admin'",
  "OFFICER: 'Register officer'",
  '/api/auth/register-admin',
  '/api/auth/register-officer',
  'referenceCode'
]) if (!authModal.includes(fragment)) failures.push(`role-specific registration UI missing: ${fragment}`);
if (!admin.includes('/api/admin/officer-invites') || !admin.includes('Officer registration code')) failures.push('Admin workspace does not generate/manage officer registration codes');

const requiredControllerRoutes = [
  '@Post("auth/login")', '@Post("auth/register-business")', '@Post("auth/register-admin")', '@Post("auth/register-officer")', '@Get("auth/me")', '@Get("organization")',
  '@Get("instruments")', '@Post("instruments")', '@Get("applications")', '@Post("applications")',
  '@Get("applications/:id/document-checklist")', '@Post("applications/:id/documents")', '@Patch("applications/:id/submit")',
  '@Patch("applications/:id/review")', '@Patch("applications/:id/review/approve")', '@Patch("applications/:id/schedule")', '@Patch("applications/:id/assign")',
  '@Get("applications/:id/offline-job")', '@Post("applications/:id/inspection/start")', '@Get("applications/:id/inspection/plan")',
  '@Get("applications/:id/inspection/tests")', '@Patch("applications/:id/inspection/tests/:testCode")', '@Post("applications/:id/inspection/finalize-dynamic")',
  '@Post("applications/:id/inspection/decision")', '@Post("applications/:id/inspection/sync")', '@Post("applications/:id/inspection/evidence")',
  '@Post("applications/:id/certificate")', '@Get("certificates")', '@Get("certificates/:certificateNumber/verify")', '@Get("certificates/:certificateNumber/pdf")',
  '@Get("regulatory/instrument-types")', '@Get("regulatory/instrument-types/:code")', '@Get("regulatory/source-audit")', '@Get("regulatory/verification-policy")',
  '@Get("notifications")', '@Patch("notifications/:id/read")', '@Get("audit")',
  '@Post("admin/officer-invites")', '@Get("admin/officer-invites")', '@Patch("admin/officer-invites/:id/revoke")'
];
for (const route of requiredControllerRoutes) if (!controller.includes(route)) failures.push(`backend route required by current frontend missing: ${route}`);

// Relative imports must resolve. This catches deleted/renamed frontend modules before Vite sees them.
for (const file of sourceFiles) {
  const text = fs.readFileSync(file,'utf8');
  const re = /(?:from\s+|import\s*\()(['"])(\.{1,2}\/[^'"]+)\1/g;
  for (const match of text.matchAll(re)) {
    const base = path.resolve(path.dirname(file), match[2]);
    if (!resolves(base)) failures.push(`unresolved relative import in ${path.relative(root,file)}: ${match[2]}`);
  }
}

if (failures.length) {
  console.error('Meterix frontend/backend integration verification FAILED:');
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
process.stdout.write(`Meterix frontend/backend integration verification passed across ${sourceFiles.length} active frontend source files.\n`);

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
    const full=path.join(dir,entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile() && /\.(tsx?|jsx?)$/.test(entry.name)) sourceFiles.push(full);
  }
}
function resolves(base) {
  const options=[base,`${base}.ts`,`${base}.tsx`,`${base}.js`,`${base}.jsx`,path.join(base,'index.ts'),path.join(base,'index.tsx'),path.join(base,'index.js')];
  return options.some((candidate)=>fs.existsSync(candidate));
}
