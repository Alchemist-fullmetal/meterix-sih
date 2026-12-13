import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function parseCsv(text) {
  const rows = [];
  for (const rawLine of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    if (!rawLine) continue;
    const row = [];
    let cell = "";
    let quoted = false;
    for (let i = 0; i < rawLine.length; i++) {
      const ch = rawLine[i];
      if (ch === '"') {
        if (quoted && rawLine[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = !quoted;
        }
      } else if (ch === "," && !quoted) {
        row.push(cell);
        cell = "";
      } else {
        cell += ch;
      }
    }
    row.push(cell);
    rows.push(row);
  }
  if (!rows.length) return [];
  const headers = rows[0];
  return rows.slice(1).map((cells) => Object.fromEntries(headers.map((h, i) => [h, cells[i] ?? ""])));
}

const cataloguePath = path.join(root, "artifacts", "REGULATORY_CATALOGUE_42.csv");
const matrixPath = path.join(root, "artifacts", "ALL_FAMILY_VERIFICATION_MATRIX.csv");
const coverageMatrixPath = path.join(root, "docs", "reports", "REGULATORY_COVERAGE_MATRIX.csv");
const familySummaryPath = path.join(root, "artifacts", "family_summary.json");
const amendmentSeedPath = path.join(root, "apps", "api", "regulatory", "170_amendment_instrument_rulepacks.sql");
const familySuitePath = path.join(root, "scripts", "all-family-regression-verify.mjs");

for (const filePath of [cataloguePath, matrixPath, coverageMatrixPath, familySummaryPath, amendmentSeedPath, familySuitePath]) {
  assert.ok(fs.existsSync(filePath), `Required report-consistency input is missing: ${filePath}`);
}

const canonical = new Map();
const catalogue = parseCsv(fs.readFileSync(cataloguePath, "utf8"));
for (const row of catalogue) {
  if (row["Direct Family"] === "YES") canonical.set(row.Code, { schedule: row.Schedule, part: row.Locator });
}
assert.equal(canonical.size, 25, "Base catalogue must contribute exactly 25 direct families.");

const amendmentSql = fs.readFileSync(amendmentSeedPath, "utf8");
const amendmentPattern = /regulatory_catalog_items\([^)]*\) VALUES \('[^']*','[^']*','([^']+)','[^']*','MEASURING_INSTRUMENT','([^']+)','([^']+)'/g;
for (const match of amendmentSql.matchAll(amendmentPattern)) {
  canonical.set(match[1], { schedule: match[2], part: match[3] });
}
assert.equal(canonical.size, 30, "Canonical base + amendment metadata must resolve exactly 30 direct families.");

const verificationRows = parseCsv(fs.readFileSync(matrixPath, "utf8"));
assert.equal(verificationRows.length, 30, "All-family verification matrix must contain 30 rows.");
for (const row of verificationRows) {
  const expected = canonical.get(row["Family Code"]);
  assert.ok(expected, `Unexpected family in verification matrix: ${row["Family Code"]}`);
  assert.equal(row.Schedule, expected.schedule, `${row["Family Code"]}: schedule metadata does not match canonical catalogue.`);
  assert.equal(row.Part, expected.part, `${row["Family Code"]}: part/heading metadata does not match canonical catalogue.`);
}

const coverageRows = parseCsv(fs.readFileSync(coverageMatrixPath, "utf8"));
assert.equal(coverageRows.length, 30, "Regulatory coverage matrix must contain 30 rule-pack rows.");
assert.equal(coverageRows.filter((row) => row["Pack Status"] === "ACTIVE").length, 30,
  "All 30 direct operational rule packs must be reported ACTIVE after seed 250.");

const familySummary = JSON.parse(fs.readFileSync(familySummaryPath, "utf8"));
assert.equal(familySummary.length, 30, "Operational family summary must contain 30 rows.");
assert.equal(familySummary.filter((row) => row.operationalStatus === "ACTIVE").length, 30,
  "Operational family summary must report 30 ACTIVE families.");
assert.equal(familySummary.filter((row) => row.evaluationMode === "SERVER_EVALUATED").length, 1,
  "Operational family summary must report exactly one server-evaluated family.");
assert.equal(familySummary.filter((row) => row.evaluationMode === "AUTHORIZED_HUMAN_REVIEW").length, 29,
  "Operational family summary must report 29 authorized-human-review families.");
assert.equal(familySummary.find((row) => row.code === "NAWI")?.evaluationMode, "SERVER_EVALUATED",
  "NAWI must be the server-evaluated family.");

const familySuite = fs.readFileSync(familySuitePath, "utf8");
assert.ok(familySuite.includes('/admin/regulatory/coverage'), "All-family regression must resolve canonical metadata from the regulatory coverage endpoint.");
assert.equal(/schedule:\s*"Schedule VII"/.test(familySuite), false,
  "All-family regression must not hardcode every family as Schedule VII.");

console.log("Meterix regulatory report-consistency verification passed: 30 canonical schedule mappings, 30 ACTIVE packs, 1 server-evaluated + 29 human-review.");
