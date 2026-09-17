import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { canonicalJson } from "@phoenix/core";
import type { RuleProfile } from "@phoenix/contracts";
import { newDb } from "pg-mem";
import { Pool } from "pg";

export interface QueryResultLike {
  rows: any[];
  rowCount?: number | null;
}

export interface QueryableClient {
  query(text: string, params?: unknown[]): Promise<QueryResultLike>;
  release?: () => void;
}

export interface QueryablePool extends QueryableClient {
  connect?: () => Promise<QueryableClient>;
  end(): Promise<void>;
}

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private pool!: QueryablePool;
  private usingMemory = false;

  async onModuleInit() {
    const testMemoryRequested = process.env.NODE_ENV === "test" || process.env.PHOENIX_TEST_DATABASE === "pg-mem";
    if (process.env.DATABASE_URL) {
      const pgPool = new Pool({ connectionString: process.env.DATABASE_URL });
      pgPool.on("connect", (client: any) => {
        client.query("SET search_path TO public, regulatory;");
      });
      this.pool = pgPool as unknown as QueryablePool;
      this.logger.log("Using persistent PostgreSQL from DATABASE_URL");
    } else if (testMemoryRequested) {
      const memoryDb = newDb({ autoCreateForeignKeyIndices: true });
      const adapter = memoryDb.adapters.createPg();
      this.pool = new adapter.Pool() as unknown as QueryablePool;
      this.usingMemory = true;
      this.logger.warn("Using pg-mem because Phoenix is running in automated-test database mode.");
    } else {
      throw new Error(
        "DATABASE_URL is required for normal Phoenix startup. Start infra/docker-compose.yml and configure the persistent PostgreSQL connection. pg-mem is reserved for automated tests."
      );
    }

    await this.applyMigrations();
    await this.applyRegulatorySeeds();
    await this.seed();
  }

  query(text: string, params: unknown[] = []) {
    return this.pool.query(text, params);
  }

  async transaction<T>(work: (client: QueryableClient) => Promise<T>): Promise<T> {
    const client = this.pool.connect ? await this.pool.connect() : this.pool;
    await client.query("BEGIN");
    try {
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch { /* preserve original failure */ }
      throw error;
    } finally {
      client.release?.();
    }
  }

  async onModuleDestroy() {
    if (this.pool) await this.pool.end();
  }

  private migrationPath(fileName: string) {
    const candidates = [
      join(process.cwd(), "apps", "api", "migrations", fileName),
      join(__dirname, "..", "migrations", fileName),
      join(__dirname, "..", "..", "migrations", fileName)
    ];
    return candidates.find((candidate) => existsSync(candidate));
  }

  private regulatoryPath(fileName: string) {
    const candidates = [
      join(process.cwd(), "data", "regulatory", fileName),
      join(__dirname, "..", "..", "..", "data", "regulatory", fileName),
      join(__dirname, "..", "..", "..", "..", "data", "regulatory", fileName)
    ];
    return candidates.find((candidate) => existsSync(candidate));
  }

  private regulatorySqlPath(fileName: string) {
    const candidates = [
      join(process.cwd(), "apps", "api", "regulatory", fileName),
      join(__dirname, "..", "regulatory", fileName),
      join(__dirname, "..", "..", "regulatory", fileName)
    ];
    return candidates.find((candidate) => existsSync(candidate));
  }

  private async applyRegulatorySeeds() {
    if (this.usingMemory) return;
    const files = [
      "100_sources.sql","110_catalog.sql","120_nawi_rulepack.sql","130_nawi_table17.sql","140_nawi_table20.sql","150_verification_periods.sql",
      "155_sources_complete.sql","160_base_instrument_rulepacks.sql","170_amendment_instrument_rulepacks.sql","175_amendment_quantitative_rules.sql",
      "176_cross_amendment_mappings.sql","165_numeric_rule_matrices.sql","177_verified_quantitative_expansion.sql","180_standards_and_calibration.sql",
      "190_verification_periods_consolidated.sql","200_general_rules_audit_20260910.sql","210_current_verification_policy_20260910.sql",
      "220_nawi_runtime_reconciliation_20260911.sql",
      "230_execution_modes_20260914.sql",
      "240_regulatory_runtime_reconciliation_20260916.sql",
      "250_activate_operational_rulepacks_20260917.sql",
      "260_quantitative_officer_inputs_20260917.sql",
      "270_family_specific_officer_models_20260917.sql"
    ];
    let applied = 0;
    for (const fileName of files) {
      const path = this.regulatorySqlPath(fileName);
      if (!path) throw new Error(`Phoenix regulatory SQL seed not found: ${fileName}`);
      const sql = await readFile(path, "utf8");
      const sha256 = createHash("sha256").update(sql).digest("hex");
      const normalizedSha256 = createHash("sha256").update(sql.replace(/\r\n/g, "\n")).digest("hex");
      const crlfSha256 = createHash("sha256").update(sql.replace(/\r?\n/g, "\r\n")).digest("hex");
      const previous = await this.query("SELECT sha256 FROM regulatory_seed_history WHERE seed_file=$1", [fileName]);
      if (previous.rows[0]) {
        const prevSha = previous.rows[0].sha256;
        if (prevSha !== sha256 && prevSha !== normalizedSha256 && prevSha !== crlfSha256) {
          const strictSeedHashes = process.env.PHOENIX_STRICT_REGULATORY_SEED_HASHES === "true";
          if (strictSeedHashes) {
            throw new Error(`Regulatory seed ${fileName} changed after it was applied. Phoenix regulatory seed files are immutable; add a new numbered seed for corrections instead of editing historical source data.`);
          }
          this.logger.warn(
            `Regulatory seed ${fileName} differs from the checksum already recorded by this local database. ` +
            `Meterix will preserve the previously-applied historical seed, skip re-running that file, and continue to numbered reconciliation seeds. ` +
            `Set PHOENIX_STRICT_REGULATORY_SEED_HASHES=true to make this mismatch fatal outside local/demo upgrades.`
          );
          continue;
        }
        continue;
      }
      await this.transaction(async (client) => {
        await client.query(`SET LOCAL search_path TO regulatory, public;\n${sql}`);
        await client.query(
          "INSERT INTO regulatory_seed_history(seed_file,sha256,importer_version,applied_at) VALUES($1,$2,$3,NOW())",
          [fileName, sha256, "phoenix-backend-1.0.2"]
        );
      });
      applied += 1;
    }
    this.logger.log(`Phoenix regulatory seed history verified; ${applied} new seed file(s) applied.`);
  }

  private async applyMigrations() {
    const migrations = this.usingMemory
      ? ["001_v0_5_0_schema.sql", "002_v0_5_0_search_indexes.sql"]
      : [
          "001_v0_5_0_schema.sql", "002_v0_5_0_search_indexes.sql", "003_auth_role_workspace_repair.sql",
          "004_nawi_regulatory_profile.sql", "005_regulatory_schema.sql", "006_regulatory_hardening.sql",
          "007_regulatory_expansion.sql", "008_frontend_ready_backend.sql", "009_dynamic_inspection_engine.sql",
          "010_backend_release_hardening.sql", "011_regulatory_source_audit.sql", "012_current_verification_policy.sql",
          "013_privileged_self_registration.sql", "014_privileged_identity_binding.sql",
          "015_regulatory_execution_layer.sql", "016_tolerance_overlap_unbounded_fix.sql",
          "017_resolver_overload_compatibility_fix.sql", "018_document_and_admin_verification_gate.sql"
        ];

    await this.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);

    let applied = 0;
    for (const fileName of migrations) {
      const existing = await this.query("SELECT 1 FROM schema_migrations WHERE name=$1", [fileName]);
      if (existing.rows.length) continue;
      const path = this.migrationPath(fileName);
      if (!path) throw new Error(`Phoenix database migration not found: ${fileName}`);
      const sql = await readFile(path, "utf8");
      await this.transaction(async (client) => {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations(name,applied_at) VALUES($1,NOW())", [fileName]);
      });
      applied += 1;
    }
    this.logger.log(`Phoenix migration history verified; ${applied} new migration(s) applied${this.usingMemory ? " to automated-test pg-mem" : " to persistent PostgreSQL"}.`);
  }

  private async seed() {
    // Seed only regulatory/reference material. Production jurisdictions, offices, users,
    // applications and certificates must originate from real setup/user actions.
    // pg-mem keeps a tiny jurisdiction fixture solely for automated tests.
    if (this.usingMemory) {
      const jurisdictionSeeds = [
        ["jur-test-hyd", "TEST-HYD", "Automated Test Jurisdiction", "Hyderabad", "Telangana"]
      ] as const;
      for (const [id, code, name, district, state] of jurisdictionSeeds) {
        const existing = await this.query("SELECT id FROM jurisdictions WHERE id = $1 OR code = $2 LIMIT 1", [id, code]);
        if (!existing.rows.length) {
          await this.query(
            "INSERT INTO jurisdictions (id, code, name, district, state, active) VALUES ($1,$2,$3,$4,$5,TRUE)",
            [id, code, name, district, state]
          );
        }
      }
    }

    let activeRuleCode = "LMGR2011_NAWI";
    let activeRuleVersion = "2026.09.08";
    let activeRuleDisclaimer = "Source-derived Phoenix configuration; competent-authority requirements must be confirmed before production deployment.";

    if (this.usingMemory) {
      // pg-mem automated tests retain the legacy JSON compatibility profile. Persistent Phoenix uses regulatory.* SQL as source of truth.
      const regulatoryProfilePath = this.regulatoryPath("nawi_rulepack_v1.json");
      if (!regulatoryProfilePath) throw new Error("Phoenix test regulatory rule pack not found: data/regulatory/nawi_rulepack_v1.json");
      const ruleProfile = JSON.parse(await readFile(regulatoryProfilePath, "utf8")) as RuleProfile;
      if (ruleProfile.code !== "LMGR2011_NAWI" || ruleProfile.legalStatus !== "SOURCE_DERIVED_PROFILE") {
        throw new Error("Phoenix test regulatory rule pack failed identity/status validation.");
      }
      activeRuleCode = ruleProfile.code;
      activeRuleVersion = ruleProfile.version;
      activeRuleDisclaimer = ruleProfile.disclaimer;
      const existingRule = await this.query("SELECT code FROM rule_profiles WHERE code = $1 AND version = $2", [ruleProfile.code, ruleProfile.version]);
      if (!existingRule.rows.length) {
        await this.query(
          `INSERT INTO rule_profiles
           (code, version, name, instrument_type, authority, source_reference, effective_from, legal_status, disclaimer, validity_months, template_json, points_json)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [ruleProfile.code, ruleProfile.version, ruleProfile.name, ruleProfile.instrumentType, ruleProfile.authority,
            ruleProfile.sourceReference, ruleProfile.effectiveFrom, ruleProfile.legalStatus, ruleProfile.disclaimer,
            ruleProfile.validityMonths, canonicalJson(ruleProfile.template), canonicalJson(ruleProfile.points)]
        );
      }
    } else {
      const active = await this.query(
        `SELECT code, version, notes FROM regulatory.v_active_rule_packs WHERE instrument_type_code = 'NAWI' ORDER BY effective_from DESC NULLS LAST LIMIT 1`
      );
      if (!active.rows[0]) throw new Error("Phoenix regulatory database has no ACTIVE NAWI rule pack after seeding.");
      activeRuleCode = active.rows[0].code;
      activeRuleVersion = active.rows[0].version;
      activeRuleDisclaimer = active.rows[0].notes ?? activeRuleDisclaimer;
    }

    const requirements = [
      ["req-init-invoice", "INITIAL", "PURCHASE_INVOICE"],
      ["req-init-model", "INITIAL", "MODEL_APPROVAL"],
      ["req-reverify-prev", "REVERIFICATION", "PREVIOUS_CERTIFICATE"]
    ] as const;
    for (const [id, verificationType, documentKind] of requirements) {
      const existingRequirement = await this.query("SELECT id FROM document_requirements WHERE id = $1", [id]);
      if (!existingRequirement.rows.length) {
        await this.query(
          `INSERT INTO document_requirements
           (id, verification_type, instrument_type, document_kind, required, effective_from, rule_profile_code, rule_profile_version, disclaimer)
           VALUES ($1,$2,'NON_AUTOMATIC_WEIGHING_INSTRUMENT',$3,TRUE,'2026-09-08T00:00:00.000Z',$4,$5,$6)`,
          [id, verificationType, documentKind, activeRuleCode, activeRuleVersion, activeRuleDisclaimer]
        );
      }
    }

    await this.query("INSERT INTO audit_chain_state (id, last_sequence, last_hash) SELECT 1,0,NULL WHERE NOT EXISTS (SELECT 1 FROM audit_chain_state WHERE id = 1)");
    this.logger.log(`Phoenix reference configuration ready: ${activeRuleCode}@${activeRuleVersion}; operational data remains empty.`);
  }

}
