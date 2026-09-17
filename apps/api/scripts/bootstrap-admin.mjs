import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";
import crypto from "node:crypto";
import pg from "pg";
import bcrypt from "bcryptjs";

const { Client } = pg;
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(apiRoot, "../..");

loadEnvFile(path.join(repoRoot, ".env"));
loadEnvFile(path.join(apiRoot, ".env"));

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) fail("DATABASE_URL is required. Phoenix bootstrap never uses pg-mem.");

const email = required("PHOENIX_BOOTSTRAP_ADMIN_EMAIL").trim().toLowerCase();
const displayName = required("PHOENIX_BOOTSTRAP_ADMIN_NAME").trim();
const password = required("PHOENIX_BOOTSTRAP_ADMIN_PASSWORD");
const jurisdictionCode = required("PHOENIX_BOOTSTRAP_JURISDICTION_CODE").trim().toUpperCase();
const jurisdictionName = required("PHOENIX_BOOTSTRAP_JURISDICTION_NAME").trim();
const district = required("PHOENIX_BOOTSTRAP_JURISDICTION_DISTRICT").trim();
const state = required("PHOENIX_BOOTSTRAP_JURISDICTION_STATE").trim();
const officeName = required("PHOENIX_BOOTSTRAP_OFFICE_NAME").trim();
const officeAddress = required("PHOENIX_BOOTSTRAP_OFFICE_ADDRESS").trim();
const employeeId = required("PHOENIX_BOOTSTRAP_ADMIN_EMPLOYEE_ID").trim().toUpperCase();
const phoneNumber = normalizePhone(required("PHOENIX_BOOTSTRAP_ADMIN_PHONE"));
const designation = required("PHOENIX_BOOTSTRAP_ADMIN_DESIGNATION").trim();
const department = required("PHOENIX_BOOTSTRAP_ADMIN_DEPARTMENT").trim();

if (!/^\S+@\S+\.\S+$/.test(email)) fail("PHOENIX_BOOTSTRAP_ADMIN_EMAIL is not a valid email address.");
if (!/^[A-Za-z0-9][A-Za-z0-9._\/-]{2,79}$/.test(employeeId)) fail("PHOENIX_BOOTSTRAP_ADMIN_EMPLOYEE_ID must be 3-80 valid service-ID characters.");
if (!/^\+?[0-9]{7,25}$/.test(phoneNumber)) fail("PHOENIX_BOOTSTRAP_ADMIN_PHONE is not a valid phone number.");
if (password.length < 12 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
  fail("PHOENIX_BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters and contain upper-case, lower-case, and numeric characters.");
}

const client = new Client({ connectionString: databaseUrl });
await client.connect();
try {
  const adminCount = await client.query("SELECT COUNT(*)::int AS count FROM users WHERE role = 'ADMIN'");
  if (Number(adminCount.rows[0]?.count ?? 0) > 0) {
    fail("Phoenix already has an administrator. One-time bootstrap is disabled; create additional privileged users from an existing administrator account.");
  }

  const duplicate = await client.query("SELECT id FROM users WHERE normalized_email = $1 OR LOWER(email) = $1", [email]);
  if (duplicate.rowCount) fail("An account with the bootstrap email already exists.");
  const duplicateEmployee = await client.query("SELECT user_id FROM privileged_user_profiles WHERE employee_id = $1", [employeeId]);
  if (duplicateEmployee.rowCount) fail("An account with the bootstrap Employee / Service ID already exists.");

  await client.query("BEGIN");
  try {
    let jurisdiction = await client.query("SELECT id, district, state FROM jurisdictions WHERE code = $1", [jurisdictionCode]);
    let jurisdictionId;
    if (jurisdiction.rowCount) {
      const row = jurisdiction.rows[0];
      if (String(row.district).toLowerCase() !== district.toLowerCase() || String(row.state).toLowerCase() !== state.toLowerCase()) {
        throw new Error(`Jurisdiction code ${jurisdictionCode} already exists for a different district/state.`);
      }
      jurisdictionId = row.id;
    } else {
      jurisdictionId = `JUR-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
      await client.query(
        `INSERT INTO jurisdictions (id, code, name, district, state, active)
         VALUES ($1,$2,$3,$4,$5,TRUE)`,
        [jurisdictionId, jurisdictionCode, jurisdictionName, district, state]
      );
    }

    let office = await client.query(
      `SELECT id FROM organizations
       WHERE type = 'LEGAL_METROLOGY_OFFICE' AND LOWER(name) = LOWER($1) AND jurisdiction_id = $2
       LIMIT 1`,
      [officeName, jurisdictionId]
    );
    let officeId;
    if (office.rowCount) {
      officeId = office.rows[0].id;
    } else {
      officeId = `ORG-LMO-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      await client.query(
        `INSERT INTO organizations
         (id, name, type, district, state, address, jurisdiction_id, jurisdiction_status, active)
         VALUES ($1,$2,'LEGAL_METROLOGY_OFFICE',$3,$4,$5,$6,'ASSIGNED',TRUE)`,
        [officeId, officeName, district, state, officeAddress, jurisdictionId]
      );
    }

    const userId = `USR-${crypto.randomUUID().slice(0, 10).toUpperCase()}`;
    const passwordHash = await bcrypt.hash(password, 12);
    await client.query(
      `INSERT INTO users
       (id, email, normalized_email, password_hash, display_name, role, organization_id, active)
       VALUES ($1,$2,$3,$4,$5,'ADMIN',$6,TRUE)`,
      [userId, email, email, passwordHash, displayName, officeId]
    );
    await client.query(
      `INSERT INTO privileged_user_profiles
       (user_id, employee_id, phone_number, designation, department, verification_method)
       VALUES ($1,$2,$3,$4,$5,'BOOTSTRAP')`,
      [userId, employeeId, phoneNumber, designation, department]
    );
    await client.query(
      `INSERT INTO system_bootstrap_state(key, completed_at, completed_by_user_id)
       VALUES ('INITIAL_ADMIN', NOW(), $1)
       ON CONFLICT (key) DO UPDATE SET completed_at = EXCLUDED.completed_at, completed_by_user_id = EXCLUDED.completed_by_user_id`,
      [userId]
    );
    await client.query("COMMIT");

    console.log("Phoenix administrator bootstrap completed.");
    console.log(`Administrator: ${email} (${employeeId})`);
    console.log(`Office: ${officeName}`);
    console.log(`Jurisdiction: ${jurisdictionCode} — ${district}, ${state}`);
    console.log("The bootstrap command will refuse to create another initial administrator.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
} catch (error) {
  console.error(`[bootstrap:admin] ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await client.end();
}

function normalizePhone(value) {
  const trimmed = value.trim();
  const prefix = trimmed.startsWith("+") ? "+" : "";
  return prefix + trimmed.replace(/\D/g, "");
}

function required(name) {
  const value = process.env[name];
  if (!value) fail(`${name} is required. Set it in .env or the current environment.`);
  return value;
}

function fail(message) {
  console.error(`[bootstrap:admin] ${message}`);
  process.exit(1);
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
    if (process.env[key] === undefined) process.env[key] = value;
  }
}
