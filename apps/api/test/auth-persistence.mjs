import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import process from "node:process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;
const testDir = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(testDir, "..");
const repoRoot = path.resolve(apiRoot, "../..");
loadEnvFile(path.join(repoRoot, ".env"));
loadEnvFile(path.join(apiRoot, ".env"));
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required for the persistent auth restart test.");
if (process.env.PHOENIX_PERSISTENCE_TEST !== "1") {
  throw new Error("Set PHOENIX_PERSISTENCE_TEST=1 to acknowledge that this test starts the built API against DATABASE_URL and creates then removes a temporary business account.");
}

const port = Number(process.env.PHOENIX_PERSISTENCE_TEST_PORT ?? 4197);
const base = `http://127.0.0.1:${port}/api`;
const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
const email = `persist-${suffix}@example.test`;
const password = "Persistence2026A";
let organizationId = null;
let userId = null;

async function startApi() {
  const child = spawn(process.execPath, [path.join(apiRoot, "dist", "main.js")], {
    cwd: repoRoot,
    env: {
      ...process.env,
      PORT: String(port),
      DATABASE_URL: databaseUrl,
      PHOENIX_JWT_SECRET: process.env.PHOENIX_JWT_SECRET ?? "persistence-test-jwt-secret",
      CERTIFICATE_SIGNING_SECRET: process.env.CERTIFICATE_SIGNING_SECRET ?? "persistence-test-certificate-secret",
      AUDIT_CHAIN_SECRET: process.env.AUDIT_CHAIN_SECRET ?? "persistence-test-audit-secret"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr += String(chunk); });
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`Phoenix API exited before becoming ready: ${stderr}`);
    try {
      const response = await fetch(`${base}/health`);
      if (response.ok) return child;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  child.kill("SIGTERM");
  throw new Error(`Phoenix API did not become ready: ${stderr}`);
}

async function stopApi(child) {
  if (child.exitCode !== null) return;
  child.kill("SIGTERM");
  await Promise.race([
    new Promise((resolve) => child.once("exit", resolve)),
    new Promise((resolve) => setTimeout(resolve, 3000))
  ]);
  if (child.exitCode === null) child.kill("SIGKILL");
}

async function request(path, { method = "GET", token, body, expected = 200 } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const payload = await response.json().catch(() => null);
  assert.equal(response.status, expected, `${method} ${path}: expected ${expected}, got ${response.status}: ${JSON.stringify(payload)}`);
  return payload;
}

let apiProcess;
try {
  apiProcess = await startApi();
  const registered = await request("/auth/register-business", { method: "POST", expected: 201, body: {
    organizationName: `Persistence Business ${suffix}`,
    address: "Karimnagar, Telangana",
    district: "Karimnagar",
    state: "Telangana",
    displayName: "Persistence Owner",
    email,
    password
  }});
  organizationId = registered.user.organizationId;
  userId = registered.user.id;
  assert.equal(registered.user.jurisdictionStatus, "PENDING_ASSIGNMENT");

  const loginBeforeRestart = await request("/auth/login", { method: "POST", body: { email, password } });
  assert.equal(loginBeforeRestart.user.id, userId);

  // Discard the first token to model logout before restart.


  await stopApi(apiProcess);
  apiProcess = await startApi();

  const loginAfterRestart = await request("/auth/login", { method: "POST", body: { email, password } });
  assert.equal(loginAfterRestart.user.id, userId);
  assert.equal(loginAfterRestart.user.organizationId, organizationId);
  assert.equal(loginAfterRestart.user.jurisdictionStatus, "PENDING_ASSIGNMENT");

  console.log("Phoenix persistent auth test passed: register -> logout/token discard -> login -> API restart -> login again, with the account and organization preserved in PostgreSQL.");
} finally {
  if (apiProcess) await stopApi(apiProcess);
  if (organizationId) {
    const client = new Client({ connectionString: databaseUrl });
    await client.connect();
    try {
      await client.query("BEGIN");
      if (userId) await client.query("DELETE FROM users WHERE id = $1", [userId]);
      await client.query("DELETE FROM organizations WHERE id = $1", [organizationId]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      console.error("Persistence test cleanup failed:", error);
    } finally { await client.end(); }
  }
}

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator <= 0) continue;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (process.env[key] === undefined && value !== "") process.env[key] = value;
  }
}
