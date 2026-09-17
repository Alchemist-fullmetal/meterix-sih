import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, "..");

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(root, "data", "regulatory", name), "utf8"));
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') { field += '"'; i += 1; }
      else quoted = !quoted;
    } else if (ch === "," && !quoted) {
      row.push(field); field = "";
    } else if ((ch === "\n" || ch === "\r") && !quoted) {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field); field = "";
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  const headers = rows.shift();
  return rows.map((values) => Object.fromEntries(headers.map((h, idx) => [h, values[idx] ?? ""])));
}

function readCsv(name) {
  return parseCsv(fs.readFileSync(path.join(root, "data", "regulatory", name), "utf8"));
}

function num(value, fallback = null) {
  if (value === "" || value === undefined || value === null) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`Invalid numeric dataset value: ${value}`);
  return n;
}

function matchingClassRow(rows, accuracyClass, eGrams, n) {
  return rows.find((row) => {
    if (row.accuracy_class !== accuracyClass) return false;
    const eMin = num(row.e_min_g, -Infinity);
    const eMax = num(row.e_max_g, Infinity);
    const nMin = num(row.n_min, -Infinity);
    const nMax = num(row.n_max, Infinity);
    return eGrams >= eMin - 1e-12 && eGrams <= eMax + 1e-12 && n >= nMin && n <= nMax;
  });
}

function mpeForLoad(rows, accuracyClass, loadKg, eKg) {
  const loadE = loadKg / eKg;
  const candidates = rows
    .filter((row) => row.accuracy_class === accuracyClass)
    .sort((a, b) => Number(a.band_index) - Number(b.band_index));
  const band = candidates.find((row) => {
    const minExclusive = num(row.min_load_e_exclusive, -Infinity);
    const maxInclusive = num(row.max_load_e_inclusive, Infinity);
    return loadE > minExclusive && loadE <= maxInclusive;
  });
  if (!band) throw new Error(`No Table 20 band found for Class ${accuracyClass} at ${loadKg} kg.`);
  return num(band.mpe_multiple_e) * eKg * 1000;
}

const profile = readJson("nawi_rulepack_v1.json");
const sources = readJson("legal_metrology_sources.json");
const table17 = readCsv("nawi_table17_classification.csv");
const table20 = readCsv("nawi_table20_mpe.csv");
const periods = readCsv("verification_periods.csv");

assert.equal(profile.code, "LMGR2011_NAWI");
assert.equal(profile.legalStatus, "SOURCE_DERIVED_PROFILE");
assert.equal(profile.schedule, "Seventh Schedule");
assert.equal(profile.heading, "Heading A");
assert.equal(profile.dynamicPoints, true);
assert.equal(Array.isArray(profile.template), true);
assert.equal(profile.points.length, 0);
assert.ok(Array.isArray(sources.sources) && sources.sources.some((source) => source.id === "LMGR2011"));
assert.equal(table17.length, 6);
assert.equal(table20.length, 12);
assert.ok(periods.some((row) => row.category === "other_weight_or_measure" && Number(row.months) === 12));

// Reference instrument used to verify that the structured tables are executable.
const accuracyClass = "III";
const maxKg = 30;
const minKg = 0.2;
const eKg = 0.01;
const eGrams = eKg * 1000;
const n = maxKg / eKg;
const classRow = matchingClassRow(table17, accuracyClass, eGrams, n);
assert.ok(classRow, "Reference Class III instrument must match a Table 17 row.");
const requiredMinKg = Number(classRow.min_capacity_multiple_e) * eKg;
assert.ok(minKg + 1e-12 >= requiredMinKg, "Reference instrument minimum capacity must satisfy Table 17.");

const classBands = table20.filter((row) => row.accuracy_class === accuracyClass).sort((a,b) => Number(a.band_index)-Number(b.band_index));
assert.equal(classBands.length, 3);
const t1 = Number(classBands[0].max_load_e_inclusive) * eKg;
const t2 = Number(classBands[1].max_load_e_inclusive) * eKg;
const points = [minKg, t1, t1 + eKg, t2, t2 + eKg, maxKg].map((v) => Number(v.toFixed(9)));
const mpe = points.map((load) => mpeForLoad(table20, accuracyClass, load, eKg));

assert.deepEqual(points, [0.2, 5, 5.01, 20, 20.01, 30]);
assert.deepEqual(mpe, [5, 5, 10, 10, 15, 15]);

process.stdout.write("Phoenix regulatory dataset verification passed.\n");
process.stdout.write(`Rule pack: ${profile.code}@${profile.version}\n`);
process.stdout.write("Reference NAWI: Class III, Max 30 kg, Min 0.2 kg, e = 0.01 kg\n");
process.stdout.write("Derived boundary points:\n");
for (let i = 0; i < points.length; i += 1) {
  process.stdout.write(`  ${points[i].toFixed(2)} kg -> ±${mpe[i]} g\n`);
}
