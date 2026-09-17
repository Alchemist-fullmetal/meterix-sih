import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import pg from "pg";

const { Client } = pg;
const ROOT = process.cwd();
const BASE_DB_URL = process.env.DATABASE_URL ?? "postgresql://phoenix:phoenix_dev_only@127.0.0.1:5432/phoenix";
const parsed = new URL(BASE_DB_URL);
const FRESH_DB_NAME = "phoenix_test_fresh";
parsed.pathname = `/${FRESH_DB_NAME}`;
const FRESH_DB_URL = parsed.toString();
const PORT = Number(process.env.METERIX_CLEAN_RUNTIME_PORT ?? 4100);
const API = `http://127.0.0.1:${PORT}/api`;
const AUDIT_CHAIN_SECRET = process.env.METERIX_CLEAN_AUDIT_SECRET ?? "meterix-clean-runtime-audit-secret-20260917";
const CERTIFICATE_SIGNING_SECRET = process.env.METERIX_CLEAN_CERT_SECRET ?? "meterix-clean-runtime-certificate-secret-20260917";
const PUBLIC_VERIFY_BASE_URL = process.env.METERIX_CLEAN_VERIFY_BASE_URL ?? "http://192.168.29.239:5173";

function run(command, args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: ROOT,
      stdio: "inherit",
      shell: process.platform === "win32",
      env: { ...process.env, ...env }
    });
    child.on("error", reject);
    child.on("exit", (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(" ")} exited ${code ?? signal}`));
    });
  });
}

async function waitForApi(url, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${url}/health`);
      if (response.ok) return;
      lastError = new Error(`health returned HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`API did not become ready within ${timeoutMs}ms: ${lastError?.message ?? "unknown error"}`);
}

async function terminateFreshDb() {
  const baseClient = new Client({ connectionString: BASE_DB_URL });
  await baseClient.connect();
  try {
    await baseClient.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1 AND pid <> pg_backend_pid()`,
      [FRESH_DB_NAME]
    );
    await baseClient.query(`DROP DATABASE IF EXISTS ${FRESH_DB_NAME}`);
  } finally {
    await baseClient.end();
  }
}

async function main() {
  console.log("=============================================================");
  console.log(" Meterix Clean-Database Audit + QR Runtime Regression");
  console.log(` Fresh DB: ${FRESH_DB_NAME}`);
  console.log(` API:      ${API}`);
  console.log("=============================================================\n");

  assert.ok(fs.existsSync(path.join(ROOT, "apps", "api", "dist", "main.js")),
    "apps/api/dist/main.js is missing. Run npm run build first.");
  assert.equal(fs.existsSync(path.join(ROOT, "scripts", "repair_audit_chain.cjs")), false,
    "Production package must not contain repair_audit_chain.cjs.");

  let apiProcess;
  try {
    console.log("--> Step 1: Provisioning a completely fresh database...");
    await run(process.execPath, ["scripts/db-fresh-upgrade-verify.mjs"], {
      DATABASE_URL: BASE_DB_URL,
      METERIX_KEEP_FRESH_DB: "1"
    });

    const db = new Client({ connectionString: FRESH_DB_URL });
    await db.connect();
    try {
      const audits = await db.query("SELECT COUNT(*)::int AS count FROM audit_events");
      assert.equal(audits.rows[0].count, 0,
        "Fresh runtime verification must begin with an untouched audit ledger containing zero events.");
    } finally {
      await db.end();
    }
    console.log("    [PASS] Audit ledger starts empty; no historical hash repair is involved.");

    console.log("--> Step 2: Starting API with one fixed audit secret for the entire clean run...");
    apiProcess = spawn(process.execPath, ["apps/api/dist/main.js"], {
      cwd: ROOT,
      stdio: ["ignore", "inherit", "inherit"],
      env: {
        ...process.env,
        DATABASE_URL: FRESH_DB_URL,
        PORT: String(PORT),
        AUDIT_CHAIN_SECRET,
        CERTIFICATE_SIGNING_SECRET,
        PUBLIC_VERIFY_BASE_URL,
        PHOENIX_STRICT_REGULATORY_SEED_HASHES: "true"
      }
    });
    await waitForApi(API);
    console.log("    [PASS] API ready against untouched fresh database.");

    console.log("--> Step 3: Running QR/certificate lifecycle plus cryptographic audit-integrity verification...");
    await run(process.execPath, ["scripts/qr-certificate-regression-verify.mjs"], {
      DATABASE_URL: FRESH_DB_URL,
      PHOENIX_API_URL: API,
      AUDIT_CHAIN_SECRET,
      CERTIFICATE_SIGNING_SECRET,
      PUBLIC_VERIFY_BASE_URL
    });

    console.log("\nCLEAN DATABASE AUDIT + QR RUNTIME REGRESSION: PROVEN PASS.");
  } finally {
    if (apiProcess && !apiProcess.killed) {
      apiProcess.kill("SIGTERM");
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (!apiProcess.killed) apiProcess.kill("SIGKILL");
    }
    await terminateFreshDb().catch((error) => {
      console.error(`[cleanup warning] ${error.message}`);
    });
  }
}

main().catch((error) => {
  console.error("CLEAN RUNTIME REGRESSION FAILED:", error);
  process.exit(1);
});
