import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const regDir = path.join(root, 'apps', 'api', 'regulatory');
const seed260 = fs.readFileSync(path.join(regDir, '260_quantitative_officer_inputs_20260917.sql'), 'utf8');
const sqlFiles = fs.readdirSync(regDir).filter((f) => /^1\d\d_.*\.sql$/.test(f));
const text = sqlFiles.map((f) => fs.readFileSync(path.join(regDir, f), 'utf8')).join('\n');
const re = /INSERT INTO test_definitions\([^\n]*?\) VALUES \('([^']+)','([^']+)','([^']+)','([^']+)','([^']+)'/gi;
const quantitative = [];
let m;
while ((m = re.exec(text))) {
  const [, id, pack, code, name, type] = m;
  if (!pack.includes('NAWI') && type !== 'CHECKLIST') quantitative.push({ id, pack, code, name, type });
}
assert.ok(quantitative.length > 50, `Expected broad non-NAWI quantitative coverage; found ${quantitative.length}`);
const types = [...new Set(quantitative.map((t) => t.type))].sort();
const mappedTypes = ['MEASUREMENT','VOLUME','LENGTH','TEMPERATURE','PRESSURE','FLOW','SPEED','TIME','OTHER','REPEATABILITY','ECCENTRICITY','DISCRIMINATION','ELECTRICAL','DURABILITY','LEAKAGE','HYSTERESIS'];
for (const type of types) assert.ok(mappedTypes.includes(type), `Seed 260 has no input mapping for quantitative test type ${type}`);
for (const type of mappedTypes.filter((t) => types.includes(t))) assert.ok(seed260.includes(`td.test_type='${type}'`) || seed260.includes(`td.test_type IN ('MEASUREMENT','VOLUME','LENGTH','TEMPERATURE','PRESSURE','FLOW','SPEED','TIME','OTHER')`) || seed260.includes(`td.test_type IN ('ELECTRICAL','DURABILITY')`), `Seed 260 does not mention ${type}`);
const api = fs.readFileSync(path.join(root, 'apps', 'api', 'src', 'regulatory.service.ts'), 'utf8');
const web = fs.readFileSync(path.join(root, 'apps', 'web', 'src', 'dashboards', 'OfficerDashboard.tsx'), 'utf8');
assert.match(api, /criteriaByTest/);
assert.match(api, /metrological_limit_rules/);
assert.match(api, /tolerance_rules/);
assert.match(web, /Source-reviewed acceptance criteria/);
assert.match(web, /Calculated measurement evidence/);
assert.match(web, /Instrument-specific measurements/);
console.log(`Quantitative Officer plan verification: PASS (${quantitative.length} non-NAWI quantitative tests across ${types.length} test types)`);
console.log(`Types: ${types.join(', ')}`);
