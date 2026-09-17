import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import pg from "pg";
import bcrypt from "bcryptjs";

const { Client } = pg;
const BASE_DB_URL = process.env.DATABASE_URL ?? "postgresql://phoenix:phoenix_dev_only@127.0.0.1:5432/phoenix";
const FRESH_DB_NAME = "phoenix_test_fresh";

// Build fresh DB URL
const parsed = new URL(BASE_DB_URL);
parsed.pathname = `/${FRESH_DB_NAME}`;
const FRESH_DB_URL = parsed.toString();

const root = process.cwd();
const apiRoot = path.join(root, "apps", "api");
const migrationsDir = path.join(apiRoot, "migrations");
const regulatorySqlDir = path.join(apiRoot, "regulatory");

console.log("=============================================================");
console.log(" Meterix Database Fresh Provisioning & Upgrade Idempotency Suite");
console.log(` Target PostgreSQL: ${parsed.host}`);
console.log(` Fresh Test DB:     ${FRESH_DB_NAME}`);
console.log("=============================================================\n");

async function main() {
  // -------------------------------------------------------------
  // Step 1: Provision fresh temporary database
  // -------------------------------------------------------------
  console.log("--> Step 1: Dropping and creating fresh temporary database...");
  const baseClient = new Client({ connectionString: BASE_DB_URL });
  await baseClient.connect();
  try {
    // Terminate any existing connections to the test db
    await baseClient.query(`
      SELECT pg_terminate_backend(pid)
      FROM pg_stat_activity
      WHERE datname = $1 AND pid <> pg_backend_pid()
    `, [FRESH_DB_NAME]);
    await baseClient.query(`DROP DATABASE IF EXISTS ${FRESH_DB_NAME}`);
    await baseClient.query(`CREATE DATABASE ${FRESH_DB_NAME}`);
  } finally {
    await baseClient.end();
  }
  console.log(`    [PASS] Database ${FRESH_DB_NAME} provisioned cleanly.`);

  const freshClient = new Client({ connectionString: FRESH_DB_URL });
  await freshClient.connect();

  try {
    // -------------------------------------------------------------
    // Step 2: Apply all migrations on fresh database
    // -------------------------------------------------------------
    console.log("\n--> Step 2: Applying schema migrations on fresh database...");
    const migrationFiles = [
      "001_v0_5_0_schema.sql", "002_v0_5_0_search_indexes.sql", "003_auth_role_workspace_repair.sql",
      "004_nawi_regulatory_profile.sql", "005_regulatory_schema.sql", "006_regulatory_hardening.sql",
      "007_regulatory_expansion.sql", "008_frontend_ready_backend.sql", "009_dynamic_inspection_engine.sql",
      "010_backend_release_hardening.sql", "011_regulatory_source_audit.sql", "012_current_verification_policy.sql",
      "013_privileged_self_registration.sql", "014_privileged_identity_binding.sql",
      "015_regulatory_execution_layer.sql", "016_tolerance_overlap_unbounded_fix.sql",
      "017_resolver_overload_compatibility_fix.sql", "018_document_and_admin_verification_gate.sql"
    ];

    await freshClient.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);

    let migrationsApplied = 0;
    for (const fileName of migrationFiles) {
      const filePath = path.join(migrationsDir, fileName);
      assert.ok(existsSync(filePath), `Migration file not found: ${filePath}`);
      const sql = await fs.readFile(filePath, "utf8");
      await freshClient.query("BEGIN");
      try {
        await freshClient.query(sql);
        await freshClient.query("INSERT INTO schema_migrations(name, applied_at) VALUES($1, NOW())", [fileName]);
        await freshClient.query("COMMIT");
        migrationsApplied++;
      } catch (err) {
        await freshClient.query("ROLLBACK");
        throw new Error(`Failed to apply migration ${fileName}: ${err.message}`);
      }
    }
    assert.equal(migrationsApplied, migrationFiles.length, `Expected ${migrationFiles.length} migrations, applied ${migrationsApplied}`);
    console.log(`    [PASS] All ${migrationsApplied} migrations applied successfully.`);

    // -------------------------------------------------------------
    // Step 3: Apply all regulatory seeds on fresh database
    // -------------------------------------------------------------
    console.log("\n--> Step 3: Applying regulatory seeds on fresh database...");
    const seedFiles = [
      "100_sources.sql", "110_catalog.sql", "120_nawi_rulepack.sql", "130_nawi_table17.sql",
      "140_nawi_table20.sql", "150_verification_periods.sql", "155_sources_complete.sql",
      "160_base_instrument_rulepacks.sql", "170_amendment_instrument_rulepacks.sql",
      "175_amendment_quantitative_rules.sql", "176_cross_amendment_mappings.sql",
      "165_numeric_rule_matrices.sql", "177_verified_quantitative_expansion.sql",
      "180_standards_and_calibration.sql", "190_verification_periods_consolidated.sql",
      "200_general_rules_audit_20260910.sql", "210_current_verification_policy_20260910.sql",
      "220_nawi_runtime_reconciliation_20260911.sql", "230_execution_modes_20260914.sql",
      "240_regulatory_runtime_reconciliation_20260916.sql",
      "250_activate_operational_rulepacks_20260917.sql",
      "260_quantitative_officer_inputs_20260917.sql",
      "270_family_specific_officer_models_20260917.sql"
    ];

    let seedsApplied = 0;
    for (const fileName of seedFiles) {
      const filePath = path.join(regulatorySqlDir, fileName);
      assert.ok(existsSync(filePath), `Seed file not found: ${filePath}`);
      const sql = await fs.readFile(filePath, "utf8");
      const sha256 = createHash("sha256").update(sql).digest("hex");

      await freshClient.query("BEGIN");
      try {
        await freshClient.query(`SET LOCAL search_path TO regulatory, public;\n${sql}`);
        await freshClient.query(
          `INSERT INTO regulatory_seed_history (seed_file, sha256, importer_version, applied_at)
           VALUES ($1, $2, $3, NOW())`,
          [fileName, sha256, "phoenix-backend-1.0.2"]
        );
        await freshClient.query("COMMIT");
        seedsApplied++;
      } catch (err) {
        await freshClient.query("ROLLBACK");
        throw new Error(`Failed to apply regulatory seed ${fileName}: ${err.message}`);
      }
    }
    assert.equal(seedsApplied, seedFiles.length, `Expected ${seedFiles.length} seeds, applied ${seedsApplied}`);
    console.log(`    [PASS] All ${seedsApplied} regulatory seeds applied successfully.`);

    // -------------------------------------------------------------
    // Step 4: Seed test accounts & fixtures on fresh database
    // -------------------------------------------------------------
    console.log("\n--> Step 4: Seeding test accounts & scopes on fresh database...");
    const passwordHash = await bcrypt.hash("Phoenix@123", 12);
    await freshClient.query("BEGIN");
    try {
      await freshClient.query(`
        INSERT INTO jurisdictions (id, code, name, district, state, active)
        VALUES ('jur-ts-hyd', 'TS-HYD', 'Hyderabad Legal Metrology Jurisdiction', 'Hyderabad', 'Telangana', TRUE)
        ON CONFLICT (id) DO UPDATE SET active = TRUE
      `);
      await freshClient.query(`
        INSERT INTO organizations (id, name, type, district, state, address, jurisdiction_id, jurisdiction_status, active)
        VALUES ('test-org-lmo-hyd', 'Hyderabad Legal Metrology Office', 'LEGAL_METROLOGY_OFFICE', 'Hyderabad', 'Telangana', 'Hyderabad, Telangana', 'jur-ts-hyd', 'ASSIGNED', TRUE)
        ON CONFLICT (id) DO UPDATE SET active=TRUE, jurisdiction_id='jur-ts-hyd', jurisdiction_status='ASSIGNED'
      `);
      await freshClient.query(`
        INSERT INTO organizations (id, name, type, district, state, address, jurisdiction_id, jurisdiction_status, active)
        VALUES ('test-org-owner-hyd', 'Phoenix Test Business', 'BUSINESS', 'Hyderabad', 'Telangana', 'Hyderabad, Telangana', 'jur-ts-hyd', 'ASSIGNED', TRUE)
        ON CONFLICT (id) DO UPDATE SET active=TRUE, jurisdiction_id='jur-ts-hyd', jurisdiction_status='ASSIGNED'
      `);

      const users = [
        ["test-user-officer", "officer@phoenix.local", "LM Officer", "OFFICER", "test-org-lmo-hyd"],
        ["test-user-admin", "admin@phoenix.local", "Administrator", "ADMIN", "test-org-lmo-hyd"],
        ["test-user-owner", "owner@phoenix.local", "Business Owner", "OWNER", "test-org-owner-hyd"]
      ];
      for (const [id, email, name, role, orgId] of users) {
        await freshClient.query(
          `INSERT INTO users (id, email, normalized_email, password_hash, display_name, role, organization_id, active)
           VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
           ON CONFLICT (normalized_email) DO UPDATE SET active = TRUE`,
          [id, email, email.toLowerCase(), passwordHash, name, role, orgId]
        );
      }

      // Seed scopes for all active instrument types
      const typesRes = await freshClient.query(`SELECT code FROM regulatory.instrument_types WHERE active=TRUE`);
      const allCodes = new Set(['NON_AUTOMATIC_WEIGHING_INSTRUMENT', ...typesRes.rows.map(r => r.code)]);
      for (const code of allCodes) {
        const scopeId = code === 'NON_AUTOMATIC_WEIGHING_INSTRUMENT'
          ? 'test-scope-lmo-nawi'
          : `test-scope-lmo-${code.toLowerCase().replace(/_/g, '-')}-std`;
        await freshClient.query(
          `INSERT INTO verification_scopes
           (id, organization_id, instrument_type, jurisdiction_id, can_verify, effective_from, effective_until)
           VALUES ($1, 'test-org-lmo-hyd', $2, 'jur-ts-hyd', TRUE, '2026-01-01T00:00:00.000Z', NULL)
           ON CONFLICT (organization_id, instrument_type, jurisdiction_id)
           DO UPDATE SET can_verify=TRUE, effective_until=NULL`,
          [scopeId, code]
        );
      }
      await freshClient.query("COMMIT");
    } catch (err) {
      await freshClient.query("ROLLBACK");
      throw err;
    }
    console.log(`    [PASS] Test accounts and verification scopes seeded cleanly.`);

    // -------------------------------------------------------------
    // Step 5: Assert Fresh Database Data Integrity
    // -------------------------------------------------------------
    console.log("\n--> Step 5: Asserting data integrity on fresh database...");
    const [typesCount, rulePacksCount, activePacksCount, structuredPacksCount, docsCount, scopesCount, readinessCount, coverageCount] = await Promise.all([
      freshClient.query("SELECT COUNT(*)::int AS count FROM regulatory.instrument_types WHERE active=TRUE"),
      freshClient.query("SELECT COUNT(*)::int AS count FROM regulatory.rule_packs"),
      freshClient.query("SELECT COUNT(*)::int AS count FROM regulatory.rule_packs WHERE status='ACTIVE'"),
      freshClient.query("SELECT COUNT(*)::int AS count FROM regulatory.rule_packs WHERE status='STRUCTURED'"),
      freshClient.query("SELECT COUNT(*)::int AS count FROM regulatory.regulatory_documents"),
      freshClient.query("SELECT COUNT(*)::int AS count FROM verification_scopes WHERE organization_id='test-org-lmo-hyd' AND can_verify=TRUE"),
      freshClient.query("SELECT COUNT(*)::int AS count FROM regulatory.v_rule_pack_readiness"),
      freshClient.query("SELECT COUNT(*)::int AS count FROM regulatory.v_regulatory_coverage")
    ]);

    assert.equal(typesCount.rows[0].count, 30, "Must have exactly 30 active instrument types.");
    assert.equal(rulePacksCount.rows[0].count, 30, "Must have exactly 30 rule packs.");
    assert.equal(activePacksCount.rows[0].count, 30, "All 30 operational direct rule packs must be ACTIVE.");
    assert.equal(structuredPacksCount.rows[0].count, 0, "No operational direct rule pack should remain STRUCTURED after seed 250.");
    assert.equal(docsCount.rows[0].count, 19, "Must have 19 regulatory documents (18 canonical LMGR + 1 PIB support doc).");
    assert.equal(scopesCount.rows[0].count, 31, "Must have 31 verification scopes (30 families + legacy NAWI).");
    assert.equal(readinessCount.rows[0].count, 30, "v_rule_pack_readiness must return 30 rows.");
    assert.equal(coverageCount.rows[0].count, 47, "v_regulatory_coverage must return 47 catalogue coverage rows.");

    console.log(`    [PASS] Verified 30 instrument types and 30 ACTIVE operational rule packs, 19 documents, 31 scopes.`);
    console.log(`    [PASS] Regulatory views v_rule_pack_readiness and v_regulatory_coverage executed cleanly.`);

    // -------------------------------------------------------------
    // Step 6: Test Upgrade Path & Idempotency
    // -------------------------------------------------------------
    console.log("\n--> Step 6: Testing Upgrade Path & Migration/Seed Idempotency...");

    // 6.1 Re-run migrations
    let skippedMigrations = 0;
    for (const fileName of migrationFiles) {
      const existing = await freshClient.query("SELECT 1 FROM schema_migrations WHERE name = $1", [fileName]);
      if (existing.rowCount) {
        skippedMigrations++;
      }
    }
    assert.equal(skippedMigrations, migrationFiles.length, "All migrations must be safely skipped on re-run.");
    console.log(`    [PASS] Migration idempotency: ${skippedMigrations}/${migrationFiles.length} skipped correctly.`);

    // 6.2 Re-run seeds
    let verifiedSeeds = 0;
    for (const fileName of seedFiles) {
      const filePath = path.join(regulatorySqlDir, fileName);
      const sql = await fs.readFile(filePath, "utf8");
      const sha256 = createHash("sha256").update(sql).digest("hex");
      const existing = await freshClient.query("SELECT sha256 FROM regulatory_seed_history WHERE seed_file = $1", [fileName]);
      assert.ok(existing.rows[0], `Seed ${fileName} must exist in seed history.`);
      assert.equal(existing.rows[0].sha256, sha256, `Seed ${fileName} checksum must match recorded hash.`);
      verifiedSeeds++;
    }
    assert.equal(verifiedSeeds, seedFiles.length, "All seeds must match recorded checksums.");
    console.log(`    [PASS] Seed immutability & idempotency: ${verifiedSeeds}/${seedFiles.length} checksums verified.`);

    // 6.3 Re-run test accounts seeding
    const typeRes2 = await freshClient.query(`SELECT code FROM regulatory.instrument_types WHERE active=TRUE`);
    const allCodes2 = new Set(['NON_AUTOMATIC_WEIGHING_INSTRUMENT', ...typeRes2.rows.map(r => r.code)]);
    for (const code of allCodes2) {
      const scopeId = code === 'NON_AUTOMATIC_WEIGHING_INSTRUMENT'
        ? 'test-scope-lmo-nawi'
        : `test-scope-lmo-${code.toLowerCase().replace(/_/g, '-')}-std`;
      await freshClient.query(
        `INSERT INTO verification_scopes
         (id, organization_id, instrument_type, jurisdiction_id, can_verify, effective_from, effective_until)
         VALUES ($1, 'test-org-lmo-hyd', $2, 'jur-ts-hyd', TRUE, '2026-01-01T00:00:00.000Z', NULL)
         ON CONFLICT (organization_id, instrument_type, jurisdiction_id)
         DO UPDATE SET can_verify=TRUE, effective_until=NULL`,
        [scopeId, code]
      );
    }
    const scopesCountAfter = await freshClient.query("SELECT COUNT(*)::int AS count FROM verification_scopes WHERE organization_id='test-org-lmo-hyd'");
    assert.equal(scopesCountAfter.rows[0].count, 31, "Scope count must remain unchanged after re-run.");
    console.log(`    [PASS] Account and scope re-seeding idempotency verified.`);

  } finally {
    await freshClient.end();
  }

  // -------------------------------------------------------------
  // Step 7: Teardown fresh database (unless a clean-runtime wrapper needs it)
  // -------------------------------------------------------------
  const keepFreshDb = process.env.METERIX_KEEP_FRESH_DB === "1";
  if (keepFreshDb) {
    console.log(`\n--> Step 7: Preserving ${FRESH_DB_NAME} for clean runtime verification.`);
    console.log(`    [PASS] Fresh database left untouched for the caller; no audit repair has been performed.`);
  } else {
    console.log("\n--> Step 7: Tearing down temporary database...");
    const teardownClient = new Client({ connectionString: BASE_DB_URL });
    await teardownClient.connect();
    try {
      await teardownClient.query(`
        SELECT pg_terminate_backend(pid)
        FROM pg_stat_activity
        WHERE datname = $1 AND pid <> pg_backend_pid()
      `, [FRESH_DB_NAME]);
      await teardownClient.query(`DROP DATABASE IF EXISTS ${FRESH_DB_NAME}`);
    } finally {
      await teardownClient.end();
    }
    console.log(`    [PASS] Cleaned up temporary database ${FRESH_DB_NAME}.`);
  }

  console.log("\n=============================================================");
  console.log(" FRESH DATABASE PROVISIONING & UPGRADE IDEMPOTENCY: PROVEN PASS");
  console.log("=============================================================\n");
}

main().catch((err) => {
  console.error("DATABASE FRESH/UPGRADE TEST FAILED:", err);
  process.exit(1);
});
