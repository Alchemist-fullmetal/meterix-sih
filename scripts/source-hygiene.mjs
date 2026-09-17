import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const ignored = new Set([".git", "node_modules", "dist", ".dist", "coverage", ".phoenix-storage"]);
const extensions = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".css", ".md", ".json", ".sql"]);
const prohibited = [
  [/\bTODO\b/i, "TODO"], [/\bFIXME\b/i, "FIXME"], [/Lorem ipsum/i, "Lorem ipsum"],
  [/console\.log\s*\(/, "console.log"]
];
const allowedConsole = new Set([
  "apps/api/scripts/migrate.mjs",
  "apps/api/scripts/bootstrap-admin.mjs",
  "apps/api/scripts/ensure-admin-setup-code.mjs",
  "apps/api/src/main.ts",
  "apps/api/test/auth-persistence.mjs",
  "apps/api/test/integration.mjs",
  "packages/core/test/domain.test.cjs",
  "scripts/static-verify.mjs",
  "scripts/source-hygiene.mjs",
  "scripts/backend-contract-verify.mjs",
  "scripts/auth-registration-verify.mjs",
  "scripts/source-transpile-check.cjs",
  "scripts/production-data-integrity-verify.mjs",
  "scripts/organization-scope-verify.mjs",
  "scripts/check-local-ports.mjs",
  "scripts/reclaim-meterix-ports.mjs",
  "scripts/embedded-postgres-runner.mjs",
  "scripts/qr-certificate-regression-verify.mjs",
  "scripts/regulatory-runtime-verify.mjs",
  "scripts/auth-flow-regression-verify.mjs",
  "scripts/frontend-integration-verify.mjs",
  "scripts/regulatory-source-audit.mjs",
  "scripts/regulatory-sql-verify.mjs",
  "scripts/regulatory-verify.mjs",
  "scripts/all-family-regression-verify.mjs",
  "scripts/db-fresh-upgrade-verify.mjs",
  "scripts/db-upgrade-verify.mjs",
  "scripts/generate-catalogue-42.mjs",
  "scripts/negative-inspection-verify.mjs",
  "scripts/active-rulepacks-verify.mjs",
  "scripts/clean-runtime-regression-verify.mjs",
  "scripts/regulatory-report-consistency-verify.mjs",
  "scripts/quantitative-officer-plan-verify.mjs",
  "scripts/family-specific-officer-plan-verify.mjs",
  "scripts/verification-workflow-gates-verify.mjs",
  "scripts/family-model-semantic-audit.mjs"
]);
let failed = false;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(abs);
    else if (extensions.has(path.extname(entry.name))) {
      const rel = path.relative(root, abs).replaceAll(path.sep, "/");
      if (rel === "scripts/source-hygiene.mjs") continue;
      const text = fs.readFileSync(abs, "utf8");
      for (const [pattern, label] of prohibited) {
        if (label === "console.log" && allowedConsole.has(rel)) continue;
        if (pattern.test(text)) { console.error(`${rel}: contains ${label}`); failed = true; }
      }
    }
  }
}
walk(root);
if (failed) process.exit(1);
console.log("Phoenix source hygiene verification passed.");
