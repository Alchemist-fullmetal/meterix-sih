from __future__ import annotations
from pathlib import Path
import csv, json, re

ROOT=Path(__file__).resolve().parents[1]
base=list(csv.DictReader((ROOT/'source_data/base_schedule_catalog.csv').open(encoding='utf-8')))
coverage=list(csv.DictReader((ROOT/'source_data/instrument_rule_coverage_v02.csv').open(encoding='utf-8')))
direct=list(csv.DictReader((ROOT/'source_data/direct_instrument_coverage_v02.csv').open(encoding='utf-8')))
manifest=json.loads((ROOT/'source_data/source_manifest_v02.json').read_text(encoding='utf-8'))

assert len(base)==42, f'Expected 42 base catalogue rows, got {len(base)}'
assert len(coverage)==29, f'Expected 29 newly structured direct families (24 base + 5 amendment-added), got {len(coverage)}'
assert len(direct)==30, f'Expected NAWI + 29 structured families = 30, got {len(direct)}'
assert len({r['instrument_code'] for r in direct})==30
assert len(manifest['sources'])==18, f"Expected 18 canonical General Rules source entries, got {len(manifest['sources'])}"

base_direct={r['code'] for r in base if r['item_kind'] in {'MEASURE','WEIGHING_INSTRUMENT','MEASURING_INSTRUMENT'}}
assert len(base_direct)==25
assert 'NAWI' in base_direct
newly={r['instrument_code'] for r in coverage}
assert base_direct-{'NAWI'} <= newly
amend={'RADAR_SPEED','GAS_METERS','MOISTURE_METERS','EVIDENTIAL_BREATH_ANALYSER','CONTINUOUS_ELECTRICAL_THERMOMETER'}
assert amend <= newly
assert {r['instrument_code'] for r in direct} == base_direct | amend

s160=(ROOT/'seed/160_base_instrument_rulepacks.sql').read_text(encoding='utf-8')
s165=(ROOT/'seed/165_numeric_rule_matrices.sql').read_text(encoding='utf-8')
s170=(ROOT/'seed/170_amendment_instrument_rulepacks.sql').read_text(encoding='utf-8')
s177=(ROOT/'seed/177_verified_quantitative_expansion.sql').read_text(encoding='utf-8')
s180=(ROOT/'seed/180_standards_and_calibration.sql').read_text(encoding='utf-8')
build=(ROOT/'build_all.sql').read_text(encoding='utf-8')

# Every non-NAWI base direct type is explicitly moved from catalogue-only to STRUCTURED.
for code in sorted(base_direct-{'NAWI'}):
    assert f"WHERE code='{code}'" in s160, f'Missing structured update for {code}'
# Every amendment-added family has type, rule pack and tests.
for code in sorted(amend):
    assert f"'TYPE_{code}'" in s170, f'Missing type {code}'
    assert f"'RP_{code}_CURRENT'" in s170, f'Missing rule pack {code}'
    assert f"'TEST_{code}_" in s170, f'Missing tests {code}'
# Standards and all 3 calibration schedule parts are no longer dead catalogue rows.
assert s180.count("coverage_status='STRUCTURED'") >= 17
assert s180.count('calibration_procedure_steps') >= 18

# Numerical rule depth added in v0.2.
assert s165.count('INSERT INTO metrological_limit_rules') >= 58, 'Numeric matrix seed unexpectedly incomplete'
for token in [
    'LIM_COUNTER_500G','LIM_BEAM_A_0_002','LIM_RAIL_0_2',
    'LIM_HOPPER_0_2','LIM_WATER_LOW','LIM_WIM_AXLE_A'
]:
    assert token in s165, f'Missing numeric matrix {token}'
for token in [
    'LIM_TAXI_INITIAL_DISTANCE','LIM_GAS_C05_LOWER','LIM_GAS_WME_C05',
    'SP_GAS_DIAPHRAGM','LIM_EBA_MPE_LOW','LIM_EBA_REPEATABILITY',
    'LIM_CET_COMPLETE_32_42','LIM_CET_ESD'
]:
    assert token in s177, f'Missing expanded quantitative rule {token}'

# Build ordering matters: WIM numeric matrix references a source section created in 176.
order=[
    'seed/160_base_instrument_rulepacks.sql','seed/170_amendment_instrument_rulepacks.sql',
    'seed/175_amendment_quantitative_rules.sql','seed/176_cross_amendment_mappings.sql',
    'seed/165_numeric_rule_matrices.sql','seed/177_verified_quantitative_expansion.sql',
    'seed/180_standards_and_calibration.sql','seed/190_verification_periods_consolidated.sql'
]
pos=[build.index(x) for x in order]
assert pos==sorted(pos), f'Unsafe seed load order: {order}'
assert 'migrations/006_special_periods_and_provenance.sql' in build
assert 'migrations/008_current_verification_policy.sql' in build
assert 'seed/210_current_verification_policy_20260910.sql' in build
policy=(ROOT/'seed/210_current_verification_policy_20260910.sql').read_text(encoding='utf-8')
for token in ['CURRENT_STORAGE_TANK_60_MONTHS','CURRENT_RESIDUAL_12_MONTHS','INTERNAL_INDUSTRY_REVERIFICATION_EXEMPTION','HIGH_CAPACITY_STANDARD_WEIGHT_SUBSTITUTION_2026','minimumStandardWeightsFractionOfMaximumCapacity']:
    assert token in policy, f'Missing current verification-policy token {token}'

# Runtime-safe view must be ACTIVE-only; preview view may expose structured packs.
views=(ROOT/'views/002_structured_views.sql').read_text(encoding='utf-8')
assert "WHERE rp.status = 'ACTIVE'" in views
assert 'v_structured_officer_plan_preview' in views
# Exact rule pack id resolver exists.
func=(ROOT/'functions/002_safe_resolvers.sql').read_text(encoding='utf-8')
assert 'resolve_tolerance_rule_by_id' in func
assert 'tr.rule_pack_id = p_rule_pack_id' in func
# New special period/provenance schema exists.
m6=(ROOT/'migrations/006_special_periods_and_provenance.sql').read_text(encoding='utf-8')
assert 'special_reverification_period_rules' in m6
assert 'extraction_provenance' in m6

# Historical extraction/structure seeds must never bulk-promote packs to ACTIVE.
for p in [ROOT/'seed/160_base_instrument_rulepacks.sql',ROOT/'seed/170_amendment_instrument_rulepacks.sql',ROOT/'seed/177_verified_quantitative_expansion.sql']:
    t=p.read_text(encoding='utf-8')
    assert not re.search(r"SET\s+status\s*=\s*'ACTIVE'", t, re.I), f'Unsafe ACTIVE promotion in historical seed {p.name}'

# Operational activation is isolated to the dedicated post-verification reconciliation seed.
s250=(ROOT/'seed/250_activate_operational_rulepacks_20260917.sql').read_text(encoding='utf-8')
assert "ci.item_kind IN ('MEASURE','WEIGHING_INSTRUMENT','MEASURING_INSTRUMENT')" in s250
assert "rpc.officer_plan_ready = TRUE" in s250
assert "rpc.tests_structured = TRUE" in s250
assert "SET status = 'ACTIVE'" in s250
assert 'server_evaluator_ready' in s250
assert 'seed/250_activate_operational_rulepacks_20260917.sql' in build

# Quantitative Officer capture expansion must cover every non-NAWI non-checklist test without changing legal evaluator gating.
s260=(ROOT/'seed/260_quantitative_officer_inputs_20260917.sql').read_text(encoding='utf-8')
assert 'test_input_definitions' in s260
assert "td.test_type <> 'CHECKLIST'" in s260
assert 'Quantitative Officer input expansion incomplete' in s260
assert 'authorized human review' in s260.lower()
assert 'seed/260_quantitative_officer_inputs_20260917.sql' in build

# Family-specific Officer models replace generic seed-260 templates for future frozen plans.
s270=(ROOT/'seed/270_family_specific_officer_models_20260917.sql').read_text(encoding='utf-8')
assert 'DELETE FROM test_input_definitions' in s270
assert 'Family-specific Officer model incomplete' in s270
assert 'summaryRole' in s270
assert 'seed/270_family_specific_officer_models_20260917.sql' in build

print('Phoenix Regulatory DB v0.2 coverage validation passed')
print('Base schedule catalogue:',len(base))
print('Base direct measure/instrument families:',len(base_direct))
print('Amendment-added structured families:',len(amend))
print('Total direct families structurally represented:',len(direct))
print('Canonical General Rules source entries:',len(manifest['sources']))
print('Detailed numeric matrix rows (seed 165):',s165.count('INSERT INTO metrological_limit_rules'))
print('Safety: historical seeds remain non-promoting; seed 250 activates only inspection-ready direct families while automatic evaluation stays separately gated')
