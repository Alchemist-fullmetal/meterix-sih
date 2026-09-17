import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const matrixPath = path.join(root, 'artifacts', 'FAMILY_SPECIFIC_OFFICER_MODEL_MATRIX.csv');
const seedPath = path.join(root, 'apps', 'api', 'regulatory', '270_family_specific_officer_models_20260917.sql');
const registryPath = path.join(root, 'apps', 'api', 'src', 'registry.service.ts');

function parseCsv(text) {
  const rows=[]; let row=[]; let cell=''; let quoted=false;
  for (let i=0;i<text.length;i++) {
    const c=text[i];
    if (c==='"') { if (quoted && text[i+1]==='"') { cell+='"'; i++; } else quoted=!quoted; }
    else if (c===',' && !quoted) { row.push(cell); cell=''; }
    else if ((c==='\n' || c==='\r') && !quoted) {
      if (c==='\r' && text[i+1]==='\n') i++;
      row.push(cell); cell=''; if (row.some((v)=>v!=='')) rows.push(row); row=[];
    } else cell+=c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const headers=rows.shift() ?? [];
  return rows.map((cells)=>Object.fromEntries(headers.map((h,i)=>[h,cells[i] ?? ''])));
}

const rows=parseCsv(fs.readFileSync(matrixPath,'utf8').replace(/^\uFEFF/,''));
assert.equal(rows.length,98,'Expected 98 family-specific quantitative test models.');
const families=new Set(rows.map((r)=>r.instrument_family));
assert.equal(families.size,29,'Expected 29 non-NAWI families.');
for (const row of rows) {
  assert.ok(row.measurement_fields.trim(), `${row.instrument_family}/${row.test_code} has no instrument-specific measurement fields.`);
  assert.ok(row.instruction.trim(), `${row.instrument_family}/${row.test_code} has no instrument-specific instruction.`);
  assert.ok(!/Reference \/ standard value|Observed \/ indicated value/i.test(row.measurement_fields), `${row.instrument_family}/${row.test_code} fell back to the old generic measurement model.`);
}

// Strong domain terms that would be clear cross-family contamination if they appeared outside their intended family group.
const exclusives=[
  [/wagon|train mass|number of wagons/i, new Set(['AUTOMATIC_RAIL_WEIGHBRIDGE'])],
  [/breath analyser|breath alcohol|breath sample/i, new Set(['EVIDENTIAL_BREATH_ANALYSER'])],
  [/radar-indicated|radar indication|target speed/i, new Set(['RADAR_SPEED'])],
  [/sphygmomanometer|cuff pressure/i, new Set(['SPHYGMOMANOMETER'])],
  [/clinical thermometer/i, new Set(['CLINICAL_THERMOMETER'])],
  [/surveying chain/i, new Set(['SURVEYING_CHAINS'])],
  [/CNG mass|CNG delivery|gas temperature.*delivery pressure/i, new Set(['CNG_MEASURING_SYSTEM'])],
];
for (const row of rows) {
  const corpus=`${row.test_name} ${row.measurement_fields} ${row.instruction}`;
  for (const [pattern, allowed] of exclusives) {
    if (pattern.test(corpus) && !allowed.has(row.instrument_family)) {
      throw new Error(`Cross-family measurement contamination: ${row.instrument_family}/${row.test_code} contains ${pattern}`);
    }
  }
}

const seed=fs.readFileSync(seedPath,'utf8');
const explicitRows=(seed.match(/INSERT INTO test_input_definitions\(/g) ?? []).length;
assert.ok(explicitRows>=300,`Expected >=300 explicit family-specific input rows, got ${explicitRows}`);
for (const row of rows) {
  const testId=`TEST_${row.instrument_family}_${row.test_code}`;
  assert.ok(seed.includes(testId),`Seed 270 is missing ${testId}`);
}
const registry=fs.readFileSync(registryPath,'utf8');
assert.ok(registry.includes('Regulatory plan mismatch:'),'Runtime start-inspection family mismatch guard is missing.');
assert.ok(registry.includes('Inspection test plan mismatch:'),'Runtime test-save family mismatch guard is missing.');

console.log(`Family-model semantic audit: PASS (${families.size} families, ${rows.length} quantitative tests, ${explicitRows} explicit input definitions)`);
console.log(' - no generic reference/observed fallback fields');
console.log(' - no obvious cross-family domain contamination');
console.log(' - runtime frozen-plan family mismatch guards present');
