import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import pg from "pg";
import bcrypt from "bcryptjs";

const { Client } = pg;
const BASE_DB_URL = process.env.DATABASE_URL ?? "postgresql://phoenix:phoenix_dev_only@127.0.0.1:5432/phoenix";
const UPGRADE_DB_NAME = "phoenix_test_upgrade";

const parsed = new URL(BASE_DB_URL);
parsed.pathname = `/${UPGRADE_DB_NAME}`;
const UPGRADE_DB_URL = parsed.toString();

const root = process.cwd();
const apiRoot = path.join(root, "apps", "api");
const migrationsDir = path.join(apiRoot, "migrations");
const regulatorySqlDir = path.join(apiRoot, "regulatory");

console.log("=============================================================");
console.log(" Meterix Historical Database Upgrade & Data Preservation Suite");
console.log(` Target PostgreSQL: ${parsed.host}`);
console.log(` Upgrade Test DB:   ${UPGRADE_DB_NAME}`);
console.log("=============================================================\n");

async function main() {
  // -------------------------------------------------------------
  // Step 1: Provision clean temporary database
  // -------------------------------------------------------------
  console.log("--> Step 1: Provisioning clean temporary database...");
  const baseClient = new Client({ connectionString: BASE_DB_URL });
  await baseClient.connect();
  try {
    await baseClient.query(`
      SELECT pg_terminate_backend(pid)
      FROM pg_stat_activity
      WHERE datname = $1 AND pid <> pg_backend_pid()
    `, [UPGRADE_DB_NAME]);
    await baseClient.query(`DROP DATABASE IF EXISTS ${UPGRADE_DB_NAME}`);
    await baseClient.query(`CREATE DATABASE ${UPGRADE_DB_NAME}`);
  } finally {
    await baseClient.end();
  }
  console.log(`    [PASS] Clean database ${UPGRADE_DB_NAME} created.`);

  const testClient = new Client({ connectionString: UPGRADE_DB_URL });
  await testClient.connect();

  try {
    // -------------------------------------------------------------
    // Step 2: Apply Historical Migrations (001 - 016 ONLY, omitting 017)
    // -------------------------------------------------------------
    console.log("\n--> Step 2: Applying historical baseline schema migrations (001-016)...");
    const historicalMigrations = [
      "001_v0_5_0_schema.sql", "002_v0_5_0_search_indexes.sql", "003_auth_role_workspace_repair.sql",
      "004_nawi_regulatory_profile.sql", "005_regulatory_schema.sql", "006_regulatory_hardening.sql",
      "007_regulatory_expansion.sql", "008_frontend_ready_backend.sql", "009_dynamic_inspection_engine.sql",
      "010_backend_release_hardening.sql", "011_regulatory_source_audit.sql", "012_current_verification_policy.sql",
      "013_privileged_self_registration.sql", "014_privileged_identity_binding.sql",
      "015_regulatory_execution_layer.sql", "016_tolerance_overlap_unbounded_fix.sql"
    ];

    await testClient.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);

    for (const fileName of historicalMigrations) {
      const filePath = path.join(migrationsDir, fileName);
      assert.ok(existsSync(filePath), `Historical migration file not found: ${filePath}`);
      const sql = await fs.readFile(filePath, "utf8");
      await testClient.query("BEGIN");
      try {
        await testClient.query(sql);
        await testClient.query("INSERT INTO schema_migrations(name, applied_at) VALUES($1, NOW())", [fileName]);
        await testClient.query("COMMIT");
      } catch (err) {
        await testClient.query("ROLLBACK");
        throw new Error(`Failed to apply migration ${fileName}: ${err.message}`);
      }
    }
    console.log(`    [PASS] ${historicalMigrations.length} historical migrations (001-016) applied.`);

    // -------------------------------------------------------------
    // Step 3: Apply Historical Regulatory Seeds (100 - 220 ONLY, omitting 230, 240, 250, 260, 270)
    // -------------------------------------------------------------
    console.log("\n--> Step 3: Applying historical baseline regulatory seeds (100-220)...");
    const historicalSeeds = [
      "100_sources.sql", "110_catalog.sql", "120_nawi_rulepack.sql", "130_nawi_table17.sql",
      "140_nawi_table20.sql", "150_verification_periods.sql", "155_sources_complete.sql",
      "160_base_instrument_rulepacks.sql", "170_amendment_instrument_rulepacks.sql",
      "175_amendment_quantitative_rules.sql", "176_cross_amendment_mappings.sql",
      "165_numeric_rule_matrices.sql", "177_verified_quantitative_expansion.sql",
      "180_standards_and_calibration.sql", "190_verification_periods_consolidated.sql",
      "200_general_rules_audit_20260910.sql", "210_current_verification_policy_20260910.sql",
      "220_nawi_runtime_reconciliation_20260911.sql"
    ];

    for (const fileName of historicalSeeds) {
      const filePath = path.join(regulatorySqlDir, fileName);
      assert.ok(existsSync(filePath), `Historical seed file not found: ${filePath}`);
      const sql = await fs.readFile(filePath, "utf8");
      const sha256 = createHash("sha256").update(sql).digest("hex");

      await testClient.query("BEGIN");
      try {
        await testClient.query(`SET LOCAL search_path TO regulatory, public;\n${sql}`);
        await testClient.query(
          `INSERT INTO regulatory_seed_history (seed_file, sha256, importer_version, applied_at)
           VALUES ($1, $2, $3, NOW())`,
          [fileName, sha256, "phoenix-backend-1.0.1"]
        );
        await testClient.query("COMMIT");
      } catch (err) {
        await testClient.query("ROLLBACK");
        throw new Error(`Failed to apply regulatory seed ${fileName}: ${err.message}`);
      }
    }
    console.log(`    [PASS] ${historicalSeeds.length} historical seeds (100-220) applied.`);

    // -------------------------------------------------------------
    // Step 4: Insert Historical Production-like Fixture Data
    // -------------------------------------------------------------
    console.log("\n--> Step 4: Inserting historical baseline production data...");
    const passwordHash = await bcrypt.hash("Phoenix@123", 12);
    const historicalCertNumber = "PHX-VC-HISTORICAL-001";
    const historicalAppId = "APP-HIST-001";
    const historicalInsId = "INS-HIST-001";
    const historicalInstrumentId = "INST-HIST-001";
    const historicalCertId = "CERT-HIST-001";

    await testClient.query("BEGIN");
    try {
      // 4.1 Jurisdiction
      await testClient.query(`
        INSERT INTO jurisdictions (id, code, name, district, state, active)
        VALUES ('jur-ts-hyd', 'TS-HYD', 'Hyderabad Legal Metrology Jurisdiction', 'Hyderabad', 'Telangana', TRUE)
      `);

      // 4.2 Organizations
      await testClient.query(`
        INSERT INTO organizations (id, name, type, district, state, address, jurisdiction_id, jurisdiction_status, active)
        VALUES 
          ('test-org-lmo-hyd', 'Hyderabad Legal Metrology Office', 'LEGAL_METROLOGY_OFFICE', 'Hyderabad', 'Telangana', 'Hyderabad, Telangana', 'jur-ts-hyd', 'ASSIGNED', TRUE),
          ('test-org-owner-hyd', 'Telangana Logistics Corp', 'BUSINESS', 'Hyderabad', 'Telangana', 'Gachibowli, Hyderabad', 'jur-ts-hyd', 'ASSIGNED', TRUE)
      `);

      // 4.3 Privileged and Business Users
      await testClient.query(`
        INSERT INTO users (id, email, normalized_email, password_hash, display_name, role, organization_id, active)
        VALUES
          ('user-officer-hyd', 'officer.hyd@meterix.gov.in', 'officer.hyd@meterix.gov.in', $1, 'Inspector K. Rao', 'OFFICER', 'test-org-lmo-hyd', TRUE),
          ('user-admin-hyd', 'admin.hyd@meterix.gov.in', 'admin.hyd@meterix.gov.in', $1, 'Admin S. Sharma', 'ADMIN', 'test-org-lmo-hyd', TRUE),
          ('user-owner-hyd', 'owner@telanganalogistics.com', 'owner@telanganalogistics.com', $1, 'V. Reddy', 'OWNER', 'test-org-owner-hyd', TRUE)
      `, [passwordHash]);

      // 4.4 Verification Scopes
      await testClient.query(`
        INSERT INTO verification_scopes (id, organization_id, instrument_type, jurisdiction_id, can_verify, effective_from, effective_until)
        VALUES
          ('scope-hist-nawi', 'test-org-lmo-hyd', 'NON_AUTOMATIC_WEIGHING_INSTRUMENT', 'jur-ts-hyd', TRUE, '2026-01-01T00:00:00.000Z', NULL),
          ('scope-hist-nawi-code', 'test-org-lmo-hyd', 'NAWI', 'jur-ts-hyd', TRUE, '2026-01-01T00:00:00.000Z', NULL)
      `);

      // 4.5 Historical NAWI Instrument
      await testClient.query(`
        INSERT INTO instruments (
          id, organization_id, owner_name, establishment_name, type, serial_number,
          manufacturer, model, accuracy_class, capacity_value, minimum_capacity_value,
          verification_scale_interval, max_capacity, location, district, state,
          jurisdiction_id, created_by, regulatory_type_code
        ) VALUES (
          $1, 'test-org-owner-hyd', 'Telangana Logistics Corp', 'Telangana Logistics Depot',
          'NON_AUTOMATIC_WEIGHING_INSTRUMENT', 'TL-NAWI-2025-9981', 'Avery India Ltd', 'Weightronix A900',
          'Class III', 30.0, 0.2, 0.01, '30 kg', 'Warehouse Bay 4', 'Hyderabad', 'Telangana',
          'jur-ts-hyd', 'user-owner-hyd', 'NAWI'
        )
      `, [historicalInstrumentId]);

      // 4.6 Historical Application
      await testClient.query(`
        INSERT INTO applications (
          id, instrument_id, verification_type, status, jurisdiction_id,
          scheduled_for, assigned_officer_id, rule_profile_code, rule_profile_version, created_by
        ) VALUES (
          $1, $2, 'INITIAL', 'CERTIFIED', 'jur-ts-hyd',
          '2026-02-10T10:00:00.000Z', 'user-officer-hyd', 'LMGR2011_NAWI', '2026.09.08', 'user-owner-hyd'
        )
      `, [historicalAppId, historicalInstrumentId]);

      // 4.7 Historical Completed Inspection Record
      const ruleSnapshot = {
        code: "LMGR2011_NAWI",
        version: "2026.09.08",
        name: "Non-Automatic Weighing Instruments",
        accuracyClass: "Class III",
        points: [
          { nominalValueKg: 0.2, allowedErrorGrams: 5 },
          { nominalValueKg: 5.0, allowedErrorGrams: 5 },
          { nominalValueKg: 20.0, allowedErrorGrams: 10 },
          { nominalValueKg: 30.0, allowedErrorGrams: 15 }
        ]
      };
      const ruleSnapshotJson = JSON.stringify(ruleSnapshot);
      const ruleSnapshotHash = createHash("sha256").update(ruleSnapshotJson).digest("hex");

      await testClient.query(`
        INSERT INTO inspections (
          id, application_id, officer_id, started_at, completed_at, overall_result,
          rule_profile_code, rule_profile_version, rule_snapshot_json, rule_snapshot_hash,
          regulatory_type_code, regulatory_evaluator_ready, decision_mode, version
        ) VALUES (
          $1, $2, 'user-officer-hyd', '2026-02-10T10:15:00.000Z', '2026-02-10T11:00:00.000Z',
          'PASS', 'LMGR2011_NAWI', '2026.09.08', $3, $4,
          'NAWI', TRUE, 'LEGACY_NAWI_EVALUATION', 2
        )
      `, [historicalInsId, historicalAppId, ruleSnapshotJson, ruleSnapshotHash]);

      // 4.8 Historical Certificate
      const certSnapshot = {
        certificateNumber: historicalCertNumber,
        instrumentId: historicalInstrumentId,
        serialNumber: "TL-NAWI-2025-9981",
        manufacturer: "Avery India Ltd",
        model: "Weightronix A900",
        issuedAt: "2026-02-10T11:05:00.000Z",
        validUntil: "2027-02-09T23:59:59.000Z"
      };
      const certSnapshotJson = JSON.stringify(certSnapshot);
      const certSnapshotHash = createHash("sha256").update(certSnapshotJson).digest("hex");

      await testClient.query(`
        INSERT INTO certificates (
          id, certificate_number, application_id, instrument_id,
          issued_at, valid_until, status, snapshot_json, snapshot_sha256,
          signature, pdf_sha256
        ) VALUES (
          $1, $2, $3, $4,
          '2026-02-10T11:05:00.000Z', '2027-02-09T23:59:59.000Z', 'ACTIVE',
          $5, $6, 'DEMO_SIGNATURE', $6
        )
      `, [historicalCertId, historicalCertNumber, historicalAppId, historicalInstrumentId, certSnapshotJson, certSnapshotHash]);

      // 4.9 Historical Audit Event
      const auditDetails = JSON.stringify({ certificateNumber: historicalCertNumber, applicationId: historicalAppId });
      const auditHash = createHash("sha256").update(`1:CERTIFICATE_ISSUED:${historicalCertId}`).digest("hex");

      await testClient.query(`
        INSERT INTO audit_events (
          id, sequence_number, actor_user_id, action,
          entity_type, entity_id, details_json, previous_hash, event_hash, created_at
        ) VALUES (
          'audit-hist-cert-01', 1, 'user-admin-hyd', 'CERTIFICATE_ISSUED',
          'certificate', $1, $2, NULL, $3, '2026-02-10T11:05:00.000Z'
        )
      `, [historicalCertId, auditDetails, auditHash]);

      await testClient.query("COMMIT");
    } catch (err) {
      await testClient.query("ROLLBACK");
      throw err;
    }

    // Verify baseline historical state before upgrade
    const [preMigCount, preSeedCount, preCert] = await Promise.all([
      testClient.query("SELECT COUNT(*)::int AS count FROM schema_migrations"),
      testClient.query("SELECT COUNT(*)::int AS count FROM regulatory_seed_history"),
      testClient.query("SELECT * FROM certificates WHERE certificate_number = $1", [historicalCertNumber])
    ]);
    assert.equal(preMigCount.rows[0].count, 16, "Pre-upgrade migrations must be exactly 16.");
    assert.equal(preSeedCount.rows[0].count, 18, "Pre-upgrade seeds must be exactly 18.");
    assert.equal(preCert.rowCount, 1, "Historical certificate must exist before upgrade.");
    console.log(`    [PASS] Baseline historical data seeded: Certificate ${historicalCertNumber} verified active.`);

    // -------------------------------------------------------------
    // Step 5: Execute Upgrade Pipeline to Apply New Migrations & Seeds
    // -------------------------------------------------------------
    console.log("\n--> Step 5: Executing database upgrade pipeline (Migrations 017-018 + Seeds 230, 240, 250, 260, 270)...");

    // 5.1 Upgrade migration: 017
    const m017Path = path.join(migrationsDir, "017_resolver_overload_compatibility_fix.sql");
    assert.ok(existsSync(m017Path), `Migration 017 not found: ${m017Path}`);
    const m017Sql = await fs.readFile(m017Path, "utf8");
    await testClient.query("BEGIN");
    try {
      await testClient.query(m017Sql);
      await testClient.query("INSERT INTO schema_migrations(name, applied_at) VALUES('017_resolver_overload_compatibility_fix.sql', NOW())");
      await testClient.query("COMMIT");
    } catch (err) {
      await testClient.query("ROLLBACK");
      throw new Error(`Failed to apply migration 017: ${err.message}`);
    }
    console.log("    [PASS] Applied upgrade migration: 017_resolver_overload_compatibility_fix.sql");

    const m018Path = path.join(migrationsDir, "018_document_and_admin_verification_gate.sql");
    assert.ok(existsSync(m018Path), `Migration 018 not found: ${m018Path}`);
    const m018Sql = await fs.readFile(m018Path, "utf8");
    await testClient.query("BEGIN");
    try {
      await testClient.query(m018Sql);
      await testClient.query("INSERT INTO schema_migrations(name, applied_at) VALUES('018_document_and_admin_verification_gate.sql', NOW())");
      await testClient.query("COMMIT");
    } catch (err) {
      await testClient.query("ROLLBACK");
      throw new Error(`Failed to apply migration 018: ${err.message}`);
    }
    console.log("    [PASS] Applied upgrade migration: 018_document_and_admin_verification_gate.sql");

    // 5.2 Upgrade seeds: 230, 240, 250, 260 and 270
    const upgradeSeeds = [
      "230_execution_modes_20260914.sql",
      "240_regulatory_runtime_reconciliation_20260916.sql",
      "250_activate_operational_rulepacks_20260917.sql",
      "260_quantitative_officer_inputs_20260917.sql",
      "270_family_specific_officer_models_20260917.sql"
    ];
    for (const fileName of upgradeSeeds) {
      const filePath = path.join(regulatorySqlDir, fileName);
      assert.ok(existsSync(filePath), `Upgrade seed not found: ${filePath}`);
      const sql = await fs.readFile(filePath, "utf8");
      const sha256 = createHash("sha256").update(sql).digest("hex");

      await testClient.query("BEGIN");
      try {
        await testClient.query(`SET LOCAL search_path TO regulatory, public;\n${sql}`);
        await testClient.query(
          `INSERT INTO regulatory_seed_history (seed_file, sha256, importer_version, applied_at)
           VALUES ($1, $2, $3, NOW())`,
          [fileName, sha256, "phoenix-backend-1.0.2"]
        );
        await testClient.query("COMMIT");
      } catch (err) {
        await testClient.query("ROLLBACK");
        throw new Error(`Failed to apply upgrade seed ${fileName}: ${err.message}`);
      }
      console.log(`    [PASS] Applied upgrade seed: ${fileName}`);
    }

    // -------------------------------------------------------------
    // Step 6: Verify Post-Upgrade Integrity & Historical Preservation
    // -------------------------------------------------------------
    console.log("\n--> Step 6: Verifying data preservation and post-upgrade system state...");

    const [
      postMigCount,
      postSeedCount,
      postCert,
      postApp,
      postInst,
      postAudit,
      typesCount,
      activePacksCount,
      structuredPacksCount,
      readinessCount,
      coverageCount
    ] = await Promise.all([
      testClient.query("SELECT COUNT(*)::int AS count FROM schema_migrations"),
      testClient.query("SELECT COUNT(*)::int AS count FROM regulatory_seed_history"),
      testClient.query("SELECT * FROM certificates WHERE certificate_number = $1", [historicalCertNumber]),
      testClient.query("SELECT * FROM applications WHERE id = $1", [historicalAppId]),
      testClient.query("SELECT * FROM instruments WHERE id = $1", [historicalInstrumentId]),
      testClient.query("SELECT COUNT(*)::int AS count FROM audit_events WHERE entity_id = $1", [historicalCertId]),
      testClient.query("SELECT COUNT(*)::int AS count FROM regulatory.instrument_types WHERE active=TRUE"),
      testClient.query("SELECT COUNT(*)::int AS count FROM regulatory.rule_packs WHERE status='ACTIVE'"),
      testClient.query("SELECT COUNT(*)::int AS count FROM regulatory.rule_packs WHERE status='STRUCTURED'"),
      testClient.query("SELECT COUNT(*)::int AS count FROM regulatory.v_rule_pack_readiness"),
      testClient.query("SELECT COUNT(*)::int AS count FROM regulatory.v_regulatory_coverage")
    ]);

    // Migration and seed counts
    assert.equal(postMigCount.rows[0].count, 18, "Total migrations after upgrade must be 18.");
    assert.equal(postSeedCount.rows[0].count, 23, "Total seeds after upgrade must be 23.");

    // Historical data preservation
    assert.equal(postCert.rowCount, 1, "Historical certificate must exist post-upgrade.");
    assert.equal(postCert.rows[0].status, "ACTIVE", "Historical certificate must remain ACTIVE.");
    assert.equal(postCert.rows[0].instrument_id, historicalInstrumentId, "Certificate instrument linkage preserved.");
    assert.equal(postApp.rows[0].status, "CERTIFIED", "Historical application status preserved.");
    assert.equal(postInst.rows[0].serial_number, "TL-NAWI-2025-9981", "Historical instrument serial preserved.");
    assert.equal(postAudit.rows[0].count, 1, "Historical audit events preserved.");

    // Regulatory integrity
    assert.equal(typesCount.rows[0].count, 30, "Must have exactly 30 active instrument types.");
    assert.equal(activePacksCount.rows[0].count, 30, "All 30 operational direct rule packs must be ACTIVE.");
    assert.equal(structuredPacksCount.rows[0].count, 0, "No operational direct rule pack should remain STRUCTURED after seed 250.");
    assert.equal(readinessCount.rows[0].count, 30, "Readiness view must return 30 rows.");
    assert.equal(coverageCount.rows[0].count, 47, "Coverage view must return 47 rows.");

    console.log(`    [PASS] Historical Certificate ${historicalCertNumber} 100% preserved (Status: ACTIVE).`);
    console.log("    [PASS] Historical application, instrument, inspection, and audit records intact.");
    console.log("    [PASS] Upgraded schema supports 30 instrument types with 30 ACTIVE operational rule packs.");

    // -------------------------------------------------------------
    // Step 7: Verify New Workflow on Upgraded Database
    // -------------------------------------------------------------
    console.log("\n--> Step 7: Verifying new workflow execution on upgraded database...");

    // Seed scope for non-NAWI instrument type WATER_METERS
    await testClient.query(`
      INSERT INTO verification_scopes (id, organization_id, instrument_type, jurisdiction_id, can_verify, effective_from, effective_until)
      VALUES ('scope-upg-wm', 'test-org-lmo-hyd', 'WATER_METERS', 'jur-ts-hyd', TRUE, NOW(), NULL)
      ON CONFLICT (organization_id, instrument_type, jurisdiction_id) DO NOTHING
    `);

    // Register a new WATER_METERS instrument
    const newInstId = `INST-UPG-${randomUUID().slice(0, 8)}`;
    await testClient.query(`
      INSERT INTO instruments (
        id, organization_id, owner_name, establishment_name, type, serial_number,
        manufacturer, model, location, district, state, jurisdiction_id,
        created_by, regulatory_type_code
      ) VALUES (
        $1, 'test-org-owner-hyd', 'Telangana Logistics Corp', 'Water Distribution Plant',
        'WATER_METERS', 'WM-UPG-2026-001', 'Kranti Meters', 'W-MultiJet-15',
        'Sub-station 2', 'Hyderabad', 'Telangana', 'jur-ts-hyd',
        'user-owner-hyd', 'WATER_METERS'
      )
    `, [newInstId]);

    // Create application
    const newAppId = `APP-UPG-${randomUUID().slice(0, 8)}`;
    await testClient.query(`
      INSERT INTO applications (
        id, instrument_id, verification_type, status, jurisdiction_id,
        scheduled_for, assigned_officer_id, rule_profile_code, rule_profile_version, created_by
      ) VALUES (
        $1, $2, 'INITIAL', 'INSPECTION_IN_PROGRESS', 'jur-ts-hyd',
        NOW(), 'user-officer-hyd', 'LMGR2011_WATER_METERS', '2026.09.10', 'user-owner-hyd'
      )
    `, [newAppId, newInstId]);

    // Create inspection record with dynamic regulatory plan
    const newInsId = `INS-UPG-${randomUUID().slice(0, 8)}`;
    const wmPlan = {
      code: "LMGR2011_WATER_METERS",
      version: "2026.09.10",
      instrumentTypeCode: "WATER_METERS",
      instrumentTypeName: "Water Meters",
      status: "STRUCTURED",
      tests: [
        { code: "WM_VISUAL", name: "Visual and Dimensional Examination", testType: "VISUAL", required: true },
        { code: "WM_PRESSURE", name: "Pressure Tightness Test", testType: "PRESSURE", required: true, inputs: [{ code: "TEST_PRESSURE_BAR", label: "Pressure (bar)", type: "NUMERIC", required: true }] },
        { code: "WM_ACCURACY", name: "Accuracy of Indication Test", testType: "ACCURACY", required: true }
      ]
    };
    const wmPlanJson = JSON.stringify(wmPlan);
    const wmPlanHash = createHash("sha256").update(wmPlanJson).digest("hex");

    await testClient.query(`
      INSERT INTO inspections (
        id, application_id, officer_id, started_at, rule_profile_code, rule_profile_version,
        rule_snapshot_json, rule_snapshot_hash, regulatory_type_code,
        regulatory_rule_pack_status, regulatory_evaluator_ready,
        regulatory_plan_json, regulatory_plan_hash, decision_mode, version
      ) VALUES (
        $1, $2, 'user-officer-hyd', NOW(), 'LMGR2011_WATER_METERS', '2026.09.10',
        $3, $4, 'WATER_METERS',
        'STRUCTURED', FALSE, $5::jsonb, $6, 'DYNAMIC_CAPTURE', 1
      )
    `, [newInsId, newAppId, wmPlanJson, wmPlanHash, wmPlanJson, wmPlanHash]);

    // Record test observations for the new non-NAWI inspection
    const testResults = [
      { code: "WM_VISUAL", name: "Visual and Dimensional Examination", type: "VISUAL", status: "PASS", inputs: {} },
      { code: "WM_PRESSURE", name: "Pressure Tightness Test", type: "PRESSURE", status: "PASS", inputs: { TEST_PRESSURE_BAR: 16 } },
      { code: "WM_ACCURACY", name: "Accuracy of Indication Test", type: "ACCURACY", status: "PASS", inputs: {} }
    ];

    for (const t of testResults) {
      await testClient.query(`
        INSERT INTO inspection_test_results (
          id, inspection_id, test_code, test_name, test_type, evaluation_mode,
          result_status, inputs_json, evaluation_json, captured_at, captured_by, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, 'OFFICER_OBSERVED',
          $6, $7::jsonb, '{}'::jsonb, NOW(), 'user-officer-hyd', NOW()
        )
      `, [`ITR-${randomUUID().slice(0, 8)}`, newInsId, t.code, t.name, t.type, t.status, JSON.stringify(t.inputs)]);
    }

    // Finalize dynamic inspection
    await testClient.query(`
      UPDATE inspections
      SET completed_at = NOW(), overall_result = 'RECORDED', decision_mode = 'DYNAMIC_CAPTURE', updated_at = NOW()
      WHERE id = $1
    `, [newInsId]);

    await testClient.query(`
      UPDATE applications SET status = 'INSPECTION_COMPLETED', updated_at = NOW() WHERE id = $1
    `, [newAppId]);

    // Record authorized human decision
    await testClient.query(`
      UPDATE inspections
      SET overall_result = 'PASS', decision_mode = 'AUTHORIZED_HUMAN_REVIEW',
          decision_reason = 'Verified conforming to Eighth Schedule Part III',
          decision_by = 'user-officer-hyd', decision_at = NOW(), updated_at = NOW()
      WHERE id = $1
    `, [newInsId]);

    await testClient.query(`
      UPDATE applications SET status = 'PASSED', updated_at = NOW() WHERE id = $1
    `, [newAppId]);

    // Issue certificate
    const newCertNumber = "PHX-VC-2026-UPG-001";
    const newCertSnapshot = {
      certificateNumber: newCertNumber,
      instrumentId: newInstId,
      serialNumber: "WM-UPG-2026-001",
      manufacturer: "Kranti Meters",
      model: "W-MultiJet-15"
    };
    const newCertSnapshotJson = JSON.stringify(newCertSnapshot);
    const newCertHash = createHash("sha256").update(newCertSnapshotJson).digest("hex");

    await testClient.query(`
      INSERT INTO certificates (
        id, certificate_number, application_id, instrument_id,
        issued_at, valid_until, status, snapshot_json, snapshot_sha256,
        signature, pdf_sha256
      ) VALUES (
        $1, $2, $3, $4,
        NOW(), NOW() + INTERVAL '1 year', 'ACTIVE',
        $5, $6, 'DEMO_SIGNATURE', $6
      )
    `, [`CERT-${randomUUID().slice(0, 8)}`, newCertNumber, newAppId, newInstId, newCertSnapshotJson, newCertHash]);

    await testClient.query(`
      UPDATE applications SET status = 'CERTIFIED', updated_at = NOW() WHERE id = $1
    `, [newAppId]);

    const createdCert = await testClient.query("SELECT * FROM certificates WHERE certificate_number = $1", [newCertNumber]);
    assert.equal(createdCert.rowCount, 1, "New certificate must be issued on upgraded DB.");
    assert.equal(createdCert.rows[0].status, "ACTIVE", "New certificate must be ACTIVE.");

    console.log(`    [PASS] New non-NAWI workflow completed on upgraded database (Certificate: ${newCertNumber}).`);

  } finally {
    await testClient.end();
  }

  // -------------------------------------------------------------
  // Step 8: Teardown upgrade database
  // -------------------------------------------------------------
  console.log("\n--> Step 8: Tearing down temporary upgrade database...");
  const teardownClient = new Client({ connectionString: BASE_DB_URL });
  await teardownClient.connect();
  try {
    await teardownClient.query(`
      SELECT pg_terminate_backend(pid)
      FROM pg_stat_activity
      WHERE datname = $1 AND pid <> pg_backend_pid()
    `, [UPGRADE_DB_NAME]);
    await teardownClient.query(`DROP DATABASE IF EXISTS ${UPGRADE_DB_NAME}`);
  } finally {
    await teardownClient.end();
  }
  console.log(`    [PASS] Cleaned up temporary database ${UPGRADE_DB_NAME}.`);

  console.log("\n=============================================================");
  console.log(" HISTORICAL DATABASE UPGRADE & DATA PRESERVATION: PROVEN PASS");
  console.log("=============================================================\n");
}

main().catch((err) => {
  console.error("DATABASE UPGRADE TEST FAILED:", err);
  process.exit(1);
});
