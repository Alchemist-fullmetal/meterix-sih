import { Client } from 'pg';
import fs from 'fs';
import path from 'path';

const connectionString = process.env.DATABASE_URL || 'postgresql://phoenix:phoenix_dev_only@127.0.0.1:5432/phoenix';

async function generateCatalogue42() {
  const client = new Client({ connectionString });
  await client.connect();

  const query = `
    SELECT 
      c.id AS catalog_id,
      c.code,
      c.name,
      c.schedule_no,
      COALESCE(c.heading, c.part, 'General') AS locator,
      c.item_kind,
      c.source_document_id,
      c.coverage_status,
      t.id AS instrument_type_id,
      t.code AS instrument_type_code,
      r.rule_pack_code,
      r.version AS rule_pack_version,
      r.status AS rule_pack_status,
      r.officer_plan_ready,
      r.server_evaluator_ready
    FROM regulatory.regulatory_catalog_items c
    LEFT JOIN regulatory.instrument_types t ON t.catalog_item_id = c.id
    LEFT JOIN regulatory.v_rule_pack_readiness r ON r.instrument_type_code = c.code
    WHERE c.source_document_id = 'LMGR2011'
    ORDER BY c.schedule_no, c.heading, c.part, c.code;
  `;

  const res = await client.query(query);
  await client.end();

  const rows = res.rows;
  if (rows.length !== 42) {
    throw new Error(`Expected exactly 42 LMGR2011 catalogue entries, got ${rows.length}`);
  }

  // Generate CSV
  const csvHeaders = [
    'Catalog ID',
    'Code',
    'Name',
    'Schedule',
    'Locator',
    'Item Kind',
    'Direct Family',
    'Rule Pack Code',
    'Rule Pack Version',
    'Rule Pack Status',
    'Evaluation Mode',
    'Source Document'
  ];

  const csvRows = rows.map(r => {
    const isDirect = Boolean(r.instrument_type_id);
    let evalMode = 'STANDARDS_CALIBRATION';
    if (r.code === 'NAWI' || r.server_evaluator_ready) {
      evalMode = 'AUTOMATIC_EVALUATION';
    } else if (isDirect) {
      evalMode = 'AUTHORIZED_HUMAN_REVIEW';
    }

    return [
      r.catalog_id,
      r.code,
      `"${r.name.replace(/"/g, '""')}"`,
      r.schedule_no,
      r.locator,
      r.item_kind,
      isDirect ? 'YES' : 'NO',
      r.rule_pack_code || 'N/A',
      r.rule_pack_version || 'N/A',
      r.rule_pack_status || 'CATALOGUED',
      evalMode,
      r.source_document_id
    ].join(',');
  });

  const csvContent = [csvHeaders.join(','), ...csvRows].join('\n');
  const artifactsDir = path.resolve('artifacts');
  if (!fs.existsSync(artifactsDir)) fs.mkdirSync(artifactsDir, { recursive: true });

  const csvPath = path.join(artifactsDir, 'REGULATORY_CATALOGUE_42.csv');
  fs.writeFileSync(csvPath, csvContent, 'utf8');
  console.log(`Wrote ${rows.length} entries to ${csvPath}`);

  // Generate Markdown
  const mdLines = [
    '# Legal Metrology (General) Rules, 2011 — Statutory 42-Entry Catalogue Matrix',
    '',
    '## Executive Summary',
    '',
    '- **Statutory Source**: Legal Metrology (General) Rules, 2011 (LMGR 2011), Schedules I through IX.',
    '- **Total Statutory Entries**: **42 entries**.',
    '- **Direct Inspectable Commercial Families from LMGR 2011**: **25 families** (Schedules VI, VII, VIII).',
    '- **Reference / Secondary / Working Standards & Balances**: **14 entries** (Schedules I, II, III, IV, V).',
    '- **Calibration Procedures**: **3 entries** (Schedule IX: Vehicle Tanks, Vertical Tanks, Capacity Tables).',
    '- **Subsequent Amendment Additions (2025–2026)**: **5 modern commercial families** (Radar Speed, Gas Meters, Moisture Meters, Evidential Breath Analysers, Continuous Electrical Thermometers).',
    '- **Total Commercial Families in Meterix Registry**: **30 families** (25 base + 5 amendments).',
    '- **Evaluation Architecture**:',
    '  - **Automatic Evaluator**: 1 family (`NAWI` algorithmic MPE evaluator).',
    '  - **Authorized Human Review**: 29 families (structured officer tests + authorized regulatory decision).',
    '',
    '## Schedule Distribution',
    '',
    '| Schedule | Title / Domain | Entries | Commercial Inspectable | Type of Items |',
    '|---|---|---|---|---|',
    '| First Schedule | Reference Standards | 2 | 0 | Weights & Metre Bar |',
    '| Second Schedule | Secondary Standards | 3 | 0 | Weights, Metre Bar & Capacity Measures |',
    '| Third Schedule | Working Standards | 3 | 0 | Weights, Metre Bar & Capacity Measures |',
    '| Fourth Schedule | Standard Balances | 3 | 0 | Reference, Secondary & Working Balances |',
    '| Fifth Schedule | Commercial Weights | 3 | 0 | Non-carat, Carat & High-capacity test weights |',
    '| Sixth Schedule | Measures | 9 | 9 | Liquid capacity, Dispensing, Liquor, Tapes, Chains |',
    '| Seventh Schedule | Weighing Instruments | 7 | 7 | NAWI, Beam scales, Counter, Hopper, Rail, Axle |',
    '| Eighth Schedule | Measuring Instruments | 9 | 9 | Volumetric, Bulk, Water, Liquids, Clinical, Taximeter, CNG |',
    '| Ninth Schedule | Calibration Procedures | 3 | 0 | Vehicle tanks, Vertical oil tanks & Capacity tables |',
    '| **Total** | **Base LMGR 2011 Catalogue** | **42** | **25** | **Statutory Base Dataset** |',
    '',
    '## Complete 42-Item Catalogue Matrix',
    '',
    '| # | ID | Code | Instrument / Measure Name | Schedule | Kind | Direct Family | Pack Code | Evaluation Architecture |',
    '|---|---|---|---|---|---|---|---|---|'
  ];

  rows.forEach((r, idx) => {
    const isDirect = Boolean(r.instrument_type_id);
    let evalArch = 'Standards / Lab Cal';
    if (r.code === 'NAWI') {
      evalArch = '**Automatic Algorithmic (MPE Engine)**';
    } else if (isDirect) {
      evalArch = 'Authorized Human Review (Officer Observed)';
    }

    mdLines.push(
      `| ${idx + 1} | \`${r.catalog_id}\` | \`${r.code}\` | ${r.name} | ${r.schedule_no} | ${r.item_kind} | ${isDirect ? 'Yes' : 'No'} | ${r.rule_pack_code ? `\`${r.rule_pack_code}\`` : '—'} | ${evalArch} |`
    );
  });

  mdLines.push('');
  mdLines.push('## Modern Amendment Families (Expanding Commercial Registry to 30 Direct Families)');
  mdLines.push('');
  mdLines.push('The following 5 modern families were introduced via Ministry Amendments (2025–2026) and bring total direct inspectable families to 30:');
  mdLines.push('');
  mdLines.push('1. `RADAR_SPEED` — Radar Equipment for Measuring Speed of Vehicles (Eighth Schedule Amendment)');
  mdLines.push('2. `GAS_METERS` — Gas Meters (Eighth Schedule Amendment)');
  mdLines.push('3. `MOISTURE_METERS` — Moisture Meters for Cereal Grains and Oilseeds (Eighth Schedule Amendment)');
  mdLines.push('4. `EVIDENTIAL_BREATH_ANALYSER` — Evidential Breath Analyser (Eighth Schedule Amendment)');
  mdLines.push('5. `CONTINUOUS_ELECTRICAL_THERMOMETER` — Clinical Electrical Thermometers for Continuous Measurement (Eighth Schedule Amendment)');
  mdLines.push('');
  mdLines.push('Combined total: **42 base statutory catalogue entries + 5 amendment families = 47 total regulatory items**, of which **30 are direct commercial families** (1 Automatic + 29 Authorized Human Review).');
  mdLines.push('');

  const mdPath = path.join(artifactsDir, 'REGULATORY_CATALOGUE_42.md');
  fs.writeFileSync(mdPath, mdLines.join('\n'), 'utf8');
  console.log(`Wrote documentation to ${mdPath}`);
}

generateCatalogue42().catch(err => {
  console.error(err);
  process.exit(1);
});
