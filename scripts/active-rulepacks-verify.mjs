import assert from "node:assert/strict";
import pg from "pg";

const { Client } = pg;
const DATABASE_URL = process.env.DATABASE_URL ?? "postgresql://phoenix:phoenix_dev_only@127.0.0.1:5432/phoenix";
const client = new Client({ connectionString: DATABASE_URL });

await client.connect();
try {
  const q = await client.query(`
    SELECT
      COUNT(*) FILTER (WHERE rp.status='ACTIVE')::int AS active_packs,
      COUNT(*) FILTER (WHERE rp.status='STRUCTURED')::int AS structured_packs,
      COUNT(*) FILTER (WHERE rpc.server_evaluator_ready=TRUE)::int AS automatic_packs,
      COUNT(*) FILTER (WHERE rpc.server_evaluator_ready IS DISTINCT FROM TRUE)::int AS human_review_packs,
      COUNT(*)::int AS direct_packs
    FROM regulatory.rule_packs rp
    JOIN regulatory.instrument_types it ON it.id=rp.instrument_type_id
    JOIN regulatory.regulatory_catalog_items ci ON ci.id=it.catalog_item_id
    JOIN regulatory.rule_pack_coverage rpc ON rpc.rule_pack_id=rp.id
    WHERE ci.item_kind IN ('MEASURE','WEIGHING_INSTRUMENT','MEASURING_INSTRUMENT')
      AND ci.active=TRUE AND it.active=TRUE
      AND rpc.tests_structured=TRUE AND rpc.officer_plan_ready=TRUE
  `);
  const r=q.rows[0];
  assert.equal(r.direct_packs,30,"Expected 30 operational direct rule packs");
  assert.equal(r.active_packs,30,"Expected all 30 operational direct rule packs to be ACTIVE");
  assert.equal(r.structured_packs,0,"Expected zero operational direct packs to remain STRUCTURED");
  assert.equal(r.automatic_packs,1,"Expected exactly one automatic evaluator-ready pack");
  assert.equal(r.human_review_packs,29,"Expected 29 ACTIVE human-review packs");

  const bad = await client.query(`
    SELECT ci.code,ci.item_kind,ci.coverage_status
    FROM regulatory.regulatory_catalog_items ci
    WHERE ci.coverage_status='ACTIVE'
      AND ci.item_kind NOT IN ('MEASURE','WEIGHING_INSTRUMENT','MEASURING_INSTRUMENT')
  `);
  assert.equal(bad.rowCount,0,"Non-instrument catalogue entries must not be promoted to ACTIVE");

  console.log("Meterix ACTIVE rule-pack verification passed: 30 ACTIVE operational families; 1 automatic + 29 authorized-human-review; non-instrument catalogue entries unchanged.");
} finally {
  await client.end();
}
