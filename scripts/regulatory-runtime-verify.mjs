import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const root = process.cwd();
const require = createRequire(import.meta.url);
const { deriveNawiRuleProfile, validateNawiInstrument } = require(path.join(root, "packages/core/dist/index.js"));

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(root, "data", "regulatory", name), "utf8"));
}
function readCsv(name) {
  const lines = fs.readFileSync(path.join(root, "data", "regulatory", name), "utf8").trim().split(/\r?\n/);
  const headers = lines.shift().split(",");
  return lines.map((line) => {
    const values = [];
    let current = "";
    let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const char = line[i];
      if (char === '"') quoted = !quoted;
      else if (char === "," && !quoted) { values.push(current); current = ""; }
      else current += char;
    }
    values.push(current);
    return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
  });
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
assert.equal(Array.isArray(profile.template), true);
assert.equal(profile.points.length, 0, "Base source-derived rule pack must materialize measurement points from instrument data.");
assert.ok(sources.sources.some((source) => source.id === "LMGR2011"));
assert.equal(table17.length, 6);
assert.equal(table20.length, 12);
assert.ok(periods.some((row) => row.category === "other_weight_or_measure" && Number(row.months) === 12));
assert.ok(table17.some((row) => row.accuracy_class === "III" && row.e_min_g === "0.1" && row.e_max_g === "2" && row.n_min === "100" && row.n_max === "10000"));
assert.ok(table20.some((row) => row.accuracy_class === "III" && row.band_index === "2" && row.min_load_e_exclusive === "500" && row.max_load_e_inclusive === "2000" && row.mpe_multiple_e === "1.0"));

const instrument = {
  type: "NON_AUTOMATIC_WEIGHING_INSTRUMENT",
  capacityValue: 30,
  capacityUnit: "kg",
  minimumCapacityValue: 0.2,
  verificationScaleInterval: 0.01,
  scaleInterval: 0.01,
  accuracyClass: "III"
};
const validation = validateNawiInstrument(instrument);
assert.equal(validation.verificationIntervals, 3000);
const derived = deriveNawiRuleProfile(profile, instrument);
assert.deepEqual(derived.points.map((point) => point.nominalValueKg), [0.2, 5, 5.01, 20, 20.01, 30]);
assert.deepEqual(derived.points.map((point) => point.allowedErrorGrams), [5, 5, 10, 10, 15, 15]);

process.stdout.write("Phoenix regulatory dataset verification passed: source files, NAWI Table 17/Table 20 rows, Rule 27 period mapping, and runtime rule materialization are consistent.\n");
