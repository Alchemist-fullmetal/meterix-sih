import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";
import pg from "pg";
import bcrypt from "bcryptjs";

const { Client } = pg;
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(apiRoot, "../..");
loadEnvFile(path.join(repoRoot, ".env"));
loadEnvFile(path.join(apiRoot, ".env"));

if (process.env.NODE_ENV === "production") fail("Test-account seeding is disabled in production.");
if (process.env.PHOENIX_TEST_FIXTURES !== "1") fail("Set PHOENIX_TEST_FIXTURES=1 explicitly before creating local test accounts.");
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) fail("DATABASE_URL is required. Test accounts are created only in persistent PostgreSQL.");

const password = "Phoenix@123";
const passwordHash = await bcrypt.hash(password, 12);
const client = new Client({ connectionString: databaseUrl });
await client.connect();
try {
  await client.query("BEGIN");
  try {
    await client.query(
      `INSERT INTO jurisdictions (id, code, name, district, state, active)
       VALUES ('jur-ts-hyd','TS-HYD','Hyderabad Legal Metrology Jurisdiction','Hyderabad','Telangana',TRUE)
       ON CONFLICT (id) DO UPDATE SET active = TRUE`,
    );
    await client.query(
      `INSERT INTO organizations (id, name, type, district, state, address, jurisdiction_id, jurisdiction_status, active)
       VALUES ('test-org-lmo-hyd','Hyderabad Legal Metrology Office','LEGAL_METROLOGY_OFFICE','Hyderabad','Telangana','Hyderabad, Telangana','jur-ts-hyd','ASSIGNED',TRUE)
       ON CONFLICT (id) DO UPDATE SET active=TRUE, jurisdiction_id='jur-ts-hyd', jurisdiction_status='ASSIGNED'`
    );
    await client.query(
      `INSERT INTO organizations (id, name, type, district, state, address, jurisdiction_id, jurisdiction_status, active)
       VALUES ('test-org-owner-hyd','Phoenix Test Business','BUSINESS','Hyderabad','Telangana','Hyderabad, Telangana','jur-ts-hyd','ASSIGNED',TRUE)
       ON CONFLICT (id) DO UPDATE SET active=TRUE, jurisdiction_id='jur-ts-hyd', jurisdiction_status='ASSIGNED'`
    );

    await upsertUser("test-user-officer", "officer@phoenix.local", "LM Officer", "OFFICER", "test-org-lmo-hyd");
    await upsertUser("test-user-admin", "admin@phoenix.local", "Administrator", "ADMIN", "test-org-lmo-hyd");
    await upsertUser("test-user-owner", "owner@phoenix.local", "Business Owner", "OWNER", "test-org-owner-hyd");
    await upsertPrivilegedProfile("test-user-officer", "TEST-OFFICER-001", "+919900000001", "Legal Metrology Officer", "Legal Metrology Department");
    await upsertPrivilegedProfile("test-user-admin", "TEST-ADMIN-001", "+919900000002", "Controller of Legal Metrology", "Legal Metrology Department");

    const typeRes = await client.query(`SELECT code FROM regulatory.instrument_types WHERE active=TRUE`);
    const codes = typeRes.rows.map(r => r.code);
    const allCodes = new Set([
      'NON_AUTOMATIC_WEIGHING_INSTRUMENT',
      ...codes
    ]);
    if (allCodes.size <= 1) {
      [
        'AUTOMATIC_GRAVIMETRIC_FILLING', 'AUTOMATIC_RAIL_WEIGHBRIDGE', 'BEAM_SCALES', 'BULK_METERS',
        'CLINICAL_THERMOMETER', 'CNG_MEASURING_SYSTEM', 'CONTINUOUS_ELECTRICAL_THERMOMETER', 'COUNTER_MACHINES',
        'DISPENSING_MEASURES', 'EVIDENTIAL_BREATH_ANALYSER', 'FABRIC_PLASTIC_TAPES', 'FOLDING_SCALES',
        'GAS_METERS', 'LENGTH_MEASURES_NON_FLEXIBLE', 'LIQUIDS_OTHER_THAN_WATER', 'LIQUID_CAPACITY_MEASURES',
        'LIQUOR_MEASURES', 'MOISTURE_METERS', 'NAWI', 'OIL_QUANTITY_TAPES', 'RADAR_SPEED',
        'ROAD_VEHICLE_IN_MOTION', 'SPHYGMOMANOMETER', 'STEEL_TAPE_MEASURES', 'SURVEYING_CHAINS',
        'TAXIMETER', 'TOTALIZING_HOPPER_WEIGHERS', 'VOLUMETRIC_CONTAINER_FILLING',
        'VOLUMETRIC_CONTAINER_LIQUID_DEVICE', 'WATER_METERS'
      ].forEach(c => allCodes.add(c));
    }
    for (const code of allCodes) {
      const scopeId = code === 'NON_AUTOMATIC_WEIGHING_INSTRUMENT'
        ? 'test-scope-lmo-nawi'
        : `test-scope-lmo-${code.toLowerCase().replace(/_/g, '-')}-std`;
      await client.query(
        `INSERT INTO verification_scopes
         (id, organization_id, instrument_type, jurisdiction_id, can_verify, effective_from, effective_until)
         VALUES ($1, 'test-org-lmo-hyd', $2, 'jur-ts-hyd', TRUE, '2026-01-01T00:00:00.000Z', NULL)
         ON CONFLICT (organization_id, instrument_type, jurisdiction_id)
         DO UPDATE SET can_verify=TRUE, effective_until=NULL`,
        [scopeId, code]
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
} finally {
  await client.end();
}

process.stdout.write([
  "Phoenix local test accounts are ready. These fixtures are never seeded automatically.",
  "LM Officer     officer@phoenix.local    Phoenix@123",
  "Administrator  admin@phoenix.local      Phoenix@123",
  "Business Owner owner@phoenix.local      Phoenix@123",
  "Open the Meterix landing page and use the appropriate login option; there are no separate /officer, /admin or /owner frontend routes.",
  "Officer display name is the neutral fixture label 'LM Officer'; no invented personal profile is used.",
  ""
].join("\n"));

async function upsertUser(id, email, displayName, role, organizationId) {
  const normalized = email.toLowerCase();
  const existing = await client.query("SELECT id FROM users WHERE normalized_email = $1", [normalized]);
  if (existing.rowCount) {
    await client.query(
      `UPDATE users SET email=$1, password_hash=$2, display_name=$3, role=$4, organization_id=$5, active=TRUE, updated_at=NOW()
       WHERE normalized_email=$6`,
      [email, passwordHash, displayName, role, organizationId, normalized]
    );
    return;
  }
  await client.query(
    `INSERT INTO users (id, email, normalized_email, password_hash, display_name, role, organization_id, active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE)`,
    [id, email, normalized, passwordHash, displayName, role, organizationId]
  );
}

async function upsertPrivilegedProfile(userId, employeeId, phoneNumber, designation, department) {
  await client.query(
    `INSERT INTO privileged_user_profiles
     (user_id, employee_id, phone_number, designation, department, verification_method, verified_at, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,'TEST_FIXTURE',NOW(),NOW(),NOW())
     ON CONFLICT (user_id) DO UPDATE SET
       employee_id=EXCLUDED.employee_id, phone_number=EXCLUDED.phone_number,
       designation=EXCLUDED.designation, department=EXCLUDED.department,
       verification_method='TEST_FIXTURE', verified_at=NOW(), updated_at=NOW()`,
    [userId, employeeId, phoneNumber, designation, department]
  );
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

function fail(message) {
  process.stderr.write(`[seed:test-accounts] ${message}\n`);
  process.exit(1);
}
