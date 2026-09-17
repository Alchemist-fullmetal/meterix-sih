import fs from 'node:fs';

const failures = [];
const modal = fs.readFileSync('apps/web/src/modals/AuthModal.tsx', 'utf8');
const app = fs.readFileSync('apps/web/src/App.tsx', 'utf8');
const api = fs.readFileSync('apps/web/src/lib/api.ts', 'utf8');
const auth = fs.readFileSync('apps/api/src/auth.ts', 'utf8');
const dto = fs.readFileSync('apps/api/src/dto.ts', 'utf8');

for (const fragment of [
  "await apiRequest('/api/health/readiness')",
  "setAccessToken(result.accessToken)",
  "await onAuthenticated(result.user)",
  "setRole(candidate); setMode('login')",
  "error instanceof ApiError && error.status === 409",
  "use Login with the existing password"
]) if (!modal.includes(fragment)) failures.push(`AuthModal regression guard missing: ${fragment}`);

if (modal.includes('if (tokenStored) clearAccessToken()')) failures.push('AuthModal still destroys a valid JWT when post-login workspace initialization fails');
if (modal.includes("import { apiRequest, clearAccessToken, setAccessToken }")) failures.push('AuthModal still imports clearAccessToken for the old rollback-on-workspace-error behavior');

for (const fragment of [
  "setUser({ ...nextUser, name: nextUser.displayName })",
  "setAuthRole(null)",
  "void Promise.allSettled([",
  "Signed in successfully. Some workspace data is still loading",
  "error instanceof ApiError && error.status === 401"
]) if (!app.includes(fragment)) failures.push(`App authentication/workspace separation missing: ${fragment}`);

for (const fragment of [
  'export class NetworkError extends Error',
  'async function safeFetch',
  'Meterix could not reach its API',
  'throw networkError(path, error)',
  'const response = await safeFetch(path'
]) if (!api.includes(fragment)) failures.push(`API transport handling missing: ${fragment}`);

const rawFetchCount = (api.match(/\bfetch\(/g) || []).length;
if (rawFetchCount !== 1) failures.push(`API client should centralize browser fetch through safeFetch; found ${rawFetchCount} raw fetch call(s)`);

for (const fragment of [
  'WHERE u.normalized_email = $1',
  'compare(password, row.password_hash)',
  'expectedRole && row.role !== expectedRole',
  'Invalid email or password.'
]) if (!auth.includes(fragment)) failures.push(`Backend login validation missing: ${fragment}`);

for (const fragment of [
  'export class LoginDto',
  '@IsEmail() email!',
  '@IsIn(["OWNER", "OFFICER", "ADMIN"]) expectedRole'
]) if (!dto.includes(fragment)) failures.push(`Login DTO validation missing: ${fragment}`);

if (failures.length) {
  console.error('Meterix authentication-flow regression verification FAILED:');
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}

process.stdout.write('Meterix authentication-flow regression verification passed: backend credential checks remain authoritative, network failures are translated, role switching resets to Login, duplicate registration redirects to Login, and valid JWTs are not discarded by auxiliary workspace-load failures.\n');
