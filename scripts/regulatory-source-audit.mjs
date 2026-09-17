import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const failures = [];
const indexPath = path.join(root, 'regulatory-db/source_data/doca_general_rules_index_2026-09-10.json');
const migrationPath = path.join(root, 'apps/api/migrations/011_regulatory_source_audit.sql');
const seedPath = path.join(root, 'apps/api/regulatory/200_general_rules_audit_20260910.sql');
const policyMigrationPath = path.join(root, 'apps/api/migrations/012_current_verification_policy.sql');
const policySeedPath = path.join(root, 'apps/api/regulatory/210_current_verification_policy_20260910.sql');

for (const p of [indexPath,migrationPath,seedPath,policyMigrationPath,policySeedPath]) if (!fs.existsSync(p)) failures.push(`missing ${path.relative(root,p)}`);
if (failures.length) fail();

const index = JSON.parse(fs.readFileSync(indexPath,'utf8'));
const seed = fs.readFileSync(seedPath,'utf8');
const migration = fs.readFileSync(migrationPath,'utf8');
const policyMigration = fs.readFileSync(policyMigrationPath,'utf8');
const policySeed = fs.readFileSync(policySeedPath,'utf8');

if (index.entryCount !== 18 || index.entries?.length !== 18) failures.push(`official General Rules index must contain exactly 18 canonical entries; got ${index.entries?.length}`);
const ids = index.entries.map((x) => x.id);
if (new Set(ids).size !== 18) failures.push('official General Rules index contains duplicate canonical IDs');

const expectedIds = [
  'LMGR2011','LMGR2011_CORR','LMGR_AMD_2012','LMGR_AMD_2016_ROAD','LMGR_AMD_2021','LMGR_AMD_2022',
  'LMGR_AMD_2025_1_RADAR','LMGR_AMD_2025_2_GAS','LMGR_AMD_2025_2_GAS_CORR','LMGR_AMD_2025_3_SPHYG',
  'LMGR_AMD_2025_4_MOISTURE','LMGR_AMD_2025_5_THERMO','LMGR_AMD_2025_6_BREATH','LMGR_AMD_2025_7',
  'LMGR_AMD_2026_1','LMGR_AMD_2026_2_CET','LMGR_AMD_2026_3','LMGR_AMD_2026_4'
];
for (const id of expectedIds) {
  if (!ids.includes(id)) failures.push(`official index JSON missing ${id}`);
  if (!seed.includes(`'${id}'`)) failures.push(`consolidation seed missing ${id}`);
}

for (const oldId of ['LMGR_AMD_2025_3','LMGR_AMD_2025_4','LMGR_AMD_2025_5','LMGR_AMD_2025_6','LMGR_AMD_2026_2']) {
  if (!seed.includes(`DELETE FROM regulatory_documents WHERE id='${oldId}'`)) failures.push(`legacy placeholder ${oldId} is not canonicalized/deleted`);
}

for (const table of ['regulatory_provisions','regulatory_source_gaps','regulatory_source_audit_snapshots']) {
  if (!migration.includes(`CREATE TABLE IF NOT EXISTS ${table}`)) failures.push(`audit migration missing ${table}`);
}

const ruleRows = [...seed.matchAll(/'PROV_RULE_[^']+'/g)].map((m)=>m[0]);
const scheduleRows = [...seed.matchAll(/'PROV_SCHED_[^']+'/g)].map((m)=>m[0]);
if (new Set(ruleRows).size !== 31) failures.push(`expected 31 rule provision rows (Rules 1-30 plus 21A), found ${new Set(ruleRows).size}`);
if (new Set(scheduleRows).size !== 13) failures.push(`expected 13 schedule provision rows, found ${new Set(scheduleRows).size}`);
for (const omitted of ['PROV_RULE_16','PROV_RULE_21','PROV_RULE_21A']) {
  const around = seed.slice(Math.max(0,seed.indexOf(`'${omitted}'`)), seed.indexOf(`'${omitted}'`)+700);
  if (!around.includes(`'OMITTED'`)) failures.push(`${omitted} is not marked OMITTED after the 2026 Third Amendment`);
}
for (const requiredGap of ['GAP_LMGR2011_CORR_TEXT','GAP_GAS_CORR_TEXT','GAP_2026_4_HASH']) {
  if (!seed.includes(`'${requiredGap}'`)) failures.push(`missing explicit audit gap ${requiredGap}`);
}
for (const marker of ["'G.S.R. 34(E)'","'2025-01-14'","'G.S.R. 242(E)'","'2025-09-01'","'G.S.R. 525(E)'","'2026-01-01'","'G.S.R. 905(E)'","'G.S.R. 10(E)'","'G.S.R. 122(E)'","'G.S.R. 175(E)'","'G.S.R. 568(E)'"]) {
  if (!seed.includes(marker)) failures.push(`consolidation seed missing corrected source metadata marker ${marker}`);
}
if (!seed.includes("server_evaluator_ready=FALSE") || !seed.includes("code='GAS_METERS'")) failures.push('gas-meter automatic evaluator is not explicitly gated pending corrigendum verification');


for (const marker of ['verification_obligation_rules','condition_json','priority','is_default']) {
  if (!policyMigration.includes(marker)) failures.push(`policy migration missing ${marker}`);
}
for (const marker of [
  'VERIFY_TRANSACTION_OR_PROTECTION','INTERNAL_INDUSTRY_REVERIFICATION_EXEMPTION',
  'FIRST_VERIFY_NAWI_UP_TO_50KG_AT_MANUFACTURE_IMPORT','REVERIFY_AFTER_DISMANTLE_REINSTALL',
  'REVERIFY_AFTER_REPAIR','CURRENT_24_MONTH_CLASS','CURRENT_STORAGE_TANK_60_MONTHS',
  'CURRENT_RESIDUAL_12_MONTHS','GAS_METER_SPECIAL_REVERIFICATION_PERIODS',
  'HIGH_CAPACITY_STANDARD_WEIGHT_SUBSTITUTION_2026','minimumStandardWeightsFractionOfMaximumCapacity',
  "'VRP_CURRENT_STORAGE_TANK'","'VRP_CURRENT_TANK_LORRY'"
]) if (!policySeed.includes(marker)) failures.push(`policy seed missing ${marker}`);
const cet=index.entries.find((x)=>x.id==='LMGR_AMD_2026_2_CET');
if (!cet?.url?.includes('Continuous_Electrical_Thermometer_1771307554.pdf')) failures.push('2026 continuous thermometer official source URL missing');
const corr=index.entries.find((x)=>x.id==='LMGR2011_CORR');
if (corr?.publicationDate !== '2011-04-13') failures.push('2011 General Rules corrigendum publication date is not recorded as 2011-04-13');
const fourth=index.entries.find((x)=>x.id==='LMGR_AMD_2026_4');
if (!fourth?.supportingOfficialUrl?.includes('pib.gov.in')) failures.push('2026 Fourth Amendment official supporting PIB source is missing');

if (failures.length) fail();
process.stdout.write('Phoenix General Rules source audit validation passed: 18 canonical source entries, 31 rule provisions, 13 schedules, explicit unresolved-source gaps, current Rule 27 verification policy, and legacy placeholder canonicalization.\n');

function fail() {
  console.error('Phoenix General Rules source audit validation FAILED:');
  for (const f of failures) console.error(` - ${f}`);
  process.exit(1);
}
