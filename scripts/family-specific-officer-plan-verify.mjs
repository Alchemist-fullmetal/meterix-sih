import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = process.cwd();
const regDir = path.join(root, 'apps', 'api', 'regulatory');
const mirrorDir = path.join(root, 'regulatory-db', 'seed');
const seedName = '270_family_specific_officer_models_20260917.sql';
const seed = fs.readFileSync(path.join(regDir, seedName), 'utf8');
const mirror = fs.readFileSync(path.join(mirrorDir, seedName), 'utf8');
assert.equal(crypto.createHash('sha256').update(seed).digest('hex'), crypto.createHash('sha256').update(mirror).digest('hex'), 'Seed 270 API/mirror copies differ');

const sqlFiles = fs.readdirSync(regDir).filter((name) => name.endsWith('.sql') && !['260_quantitative_officer_inputs_20260917.sql','270_family_specific_officer_models_20260917.sql'].includes(name));
const tests = [];
for (const name of sqlFiles) {
  const text = fs.readFileSync(path.join(regDir, name), 'utf8');
  const re = /INSERT INTO test_definitions\([^)]*\)\s*VALUES\s*\(\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'([^']+)'/g;
  let match;
  while ((match = re.exec(text))) {
    const [, id, rulePack, code, label, testType] = match;
    if (rulePack === 'RP_NAWI_CURRENT' || testType === 'CHECKLIST') continue;
    tests.push({ id, rulePack, code, label, testType, family: rulePack.replace(/^RP_/, '').replace(/_CURRENT$/, '') });
  }
}
const families = new Set(tests.map((t) => t.family));
assert.equal(families.size, 29, `Expected 29 non-NAWI families, got ${families.size}`);
assert.equal(tests.length, 98, `Expected 98 non-NAWI quantitative tests, got ${tests.length}`);

const insertedPortion = seed.split('DO $$')[0];
const genericLabels = ['Reference / standard value','Observed / indicated value'];
for (const label of genericLabels) assert.ok(!insertedPortion.includes(`'${label}'`), `Seed 270 still inserts generic label: ${label}`);
for (const test of tests) {
  assert.ok(seed.includes(`'${test.id}'`), `Seed 270 has no family-specific model for ${test.family}/${test.code}`);
  assert.ok(seed.includes(`WHERE id='${test.id}'`) || seed.includes(`WHERE id = '${test.id}'`), `Seed 270 has no family-specific instruction for ${test.family}/${test.code}`);
}

const inputRows = [...seed.matchAll(/INSERT INTO test_input_definitions\(/g)].length;
assert.ok(inputRows >= 300, `Expected at least 300 explicit family-specific input rows, got ${inputRows}`);
assert.ok(seed.includes('summaryRole'), 'Seed 270 must tag input semantics for calculation summaries');
assert.ok(seed.includes("DELETE FROM test_input_definitions"), 'Seed 270 must replace seed-260 generic quantitative inputs');

const officerUi = fs.readFileSync(path.join(root, 'apps', 'web', 'src', 'dashboards', 'OfficerDashboard.tsx'), 'utf8');
assert.ok(officerUi.includes('Instrument-specific measurements'), 'Officer UI does not identify instrument-specific measurements');
assert.ok(officerUi.includes('measurementSummaries(test'), 'Officer UI does not calculate semantic measurement summaries');
assert.ok(!officerUi.includes('Enter the reference and observed values used for this test'), 'Old generic Officer input copy still present');

const registry = fs.readFileSync(path.join(root, 'apps', 'api', 'src', 'registry.service.ts'), 'utf8');
assert.ok(registry.includes('deriveMeasurementSummary(test.inputs ?? [], inputs)'), 'Backend does not persist summaries using frozen family-specific input semantics');
assert.ok(registry.includes('summaryRole'), 'Backend does not recognize semantic roles from the family-specific model');

const dbService = fs.readFileSync(path.join(root, 'apps', 'api', 'src', 'database.service.ts'), 'utf8');
assert.ok(dbService.includes(seedName), 'DatabaseService does not load seed 270');
const buildAll = fs.readFileSync(path.join(root, 'regulatory-db', 'build_all.sql'), 'utf8');
assert.ok(buildAll.includes(`seed/${seedName}`), 'regulatory-db/build_all.sql does not include seed 270');

console.log('=============================================================');
console.log(' Meterix Family-Specific Officer Model Verification');
console.log('=============================================================');
console.log(`Non-NAWI families: ${families.size}`);
console.log(`Quantitative tests: ${tests.length}`);
console.log(`Explicit input rows: ${inputRows}`);
console.log('Generic reference/observed labels remaining in seed 270: 0');
console.log('Semantic calculated-evidence support: present');
console.log('Seed mirror parity: PASS');
console.log('FAMILY-SPECIFIC OFFICER MODELS: PASS');
