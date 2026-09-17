import fs from "node:fs";
import path from "node:path";
const root = process.cwd();
const read = (p) => fs.readFileSync(path.join(root,p),"utf8");
const required = [
  "apps/api/migrations/005_regulatory_schema.sql",
  "apps/api/migrations/006_regulatory_hardening.sql",
  "apps/api/migrations/011_regulatory_source_audit.sql",
  "apps/api/migrations/012_current_verification_policy.sql",
  "apps/api/regulatory/100_sources.sql",
  "apps/api/regulatory/200_general_rules_audit_20260910.sql",
  "apps/api/regulatory/210_current_verification_policy_20260910.sql",
  "apps/api/regulatory/220_nawi_runtime_reconciliation_20260911.sql",
  "regulatory-db/source_data/doca_general_rules_index_2026-09-10.json",
  "apps/api/regulatory/110_catalog.sql",
  "apps/api/regulatory/120_nawi_rulepack.sql",
  "apps/api/regulatory/130_nawi_table17.sql",
  "apps/api/regulatory/140_nawi_table20.sql",
  "apps/api/src/regulatory.service.ts"
];
for (const f of required) if (!fs.existsSync(path.join(root,f))) throw new Error(`Missing ${f}`);
const index = JSON.parse(read("regulatory-db/source_data/doca_general_rules_index_2026-09-10.json"));
if (index.entryCount !== 18 || index.entries.length !== 18) throw new Error("Official General Rules source index must contain 18 canonical entries.");
const canonical = read("apps/api/regulatory/200_general_rules_audit_20260910.sql");
for (const entry of index.entries) if (!canonical.includes(`'${entry.id}'`)) throw new Error(`Consolidation seed missing canonical source ${entry.id}`);
for (const oldId of ['LMGR_AMD_2025_3','LMGR_AMD_2025_4','LMGR_AMD_2025_5','LMGR_AMD_2025_6','LMGR_AMD_2026_2']) {
  if (!canonical.includes(`DELETE FROM regulatory_documents WHERE id='${oldId}'`)) throw new Error(`Legacy duplicate source ${oldId} is not removed by immutable correction seed.`);
}
const rulePack = read("apps/api/regulatory/120_nawi_rulepack.sql");
const reconcilePack = read("apps/api/regulatory/220_nawi_runtime_reconciliation_20260911.sql");
if (!rulePack.includes("'SOURCE_DERIVED','ACTIVE'") && !reconcilePack.includes("'SOURCE_DERIVED','ACTIVE'")) throw new Error("NAWI rule pack is not ACTIVE in SQL runtime data.");
const hard=read("apps/api/migrations/006_regulatory_hardening.sql");
for (const marker of ["prevent_active_rule_pack_overlap","prevent_tolerance_overlap","resolve_tolerance_rule_by_id","WHERE rp.status = 'ACTIVE'"]) if (!hard.includes(marker)) throw new Error(`Missing hardening marker ${marker}`);
const db=read("apps/api/src/database.service.ts");
for (const marker of ["005_regulatory_schema.sql","011_regulatory_source_audit.sql","012_current_verification_policy.sql","200_general_rules_audit_20260910.sql","210_current_verification_policy_20260910.sql","220_nawi_runtime_reconciliation_20260911.sql","PHOENIX_STRICT_REGULATORY_SEED_HASHES","applyRegulatorySeeds"]) if (!db.includes(marker)) throw new Error(`DatabaseService missing ${marker}`);
const reconcile=read("apps/api/regulatory/220_nawi_runtime_reconciliation_20260911.sql");
for (const marker of ["RP_NAWI_2026_09","ON CONFLICT (id) DO UPDATE","classification_rules","tolerance_rules"]) if (!reconcile.includes(marker)) throw new Error(`NAWI reconciliation seed missing ${marker}`);
const registry=read("apps/api/src/registry.service.ts");
if (!registry.includes("this.regulatory.materializeNawiProfile") || !registry.includes("regulatoryPlan:")) throw new Error("RegistryService is not using SQL regulatory runtime data.");
const service=read("apps/api/src/regulatory.service.ts");
for (const marker of ["sourceAudit()","listProvisions(","verificationPolicy("]) if (!service.includes(marker)) throw new Error(`RegulatoryService missing ${marker}`);

const policy=read("apps/api/regulatory/210_current_verification_policy_20260910.sql");
for (const marker of [
  "verification_obligation_rules","CURRENT_24_MONTH_CLASS","CURRENT_STORAGE_TANK_60_MONTHS",
  "CURRENT_RESIDUAL_12_MONTHS","INTERNAL_INDUSTRY_REVERIFICATION_EXEMPTION",
  "FIRST_VERIFY_NAWI_UP_TO_50KG_AT_MANUFACTURE_IMPORT","HIGH_CAPACITY_STANDARD_WEIGHT_SUBSTITUTION_2026",
  "minimumStandardWeightsFractionOfMaximumCapacity", "0.20"
]) if (!policy.includes(marker)) throw new Error(`Current verification policy seed missing ${marker}`);
const policyMigration=read("apps/api/migrations/012_current_verification_policy.sql");
for (const marker of ["verification_obligation_rules","condition_json","priority","is_default"]) if (!policyMigration.includes(marker)) throw new Error(`Current verification policy migration missing ${marker}`);

process.stdout.write(`Phoenix integrated regulatory SQL verification passed. Official General Rules entries: 18; canonical source audit + provisions + current Rule 27 policy layer wired.\n`);
