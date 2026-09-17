\set ON_ERROR_STOP on
\echo 'Phoenix Regulatory DB v0.2.2: applying schema...'
\i migrations/001_regulatory_documents.sql
\i migrations/002_instrument_catalog.sql
\i migrations/003_rule_engine.sql
\i migrations/004_import_audit.sql
\i migrations/005_structured_extraction.sql
\i migrations/006_special_periods_and_provenance.sql
\i migrations/007_general_rules_consolidation.sql
\i migrations/008_current_verification_policy.sql
\echo 'Phoenix Regulatory DB v0.2.2: loading source/index data...'
\i seed/100_sources.sql
\i seed/110_catalog.sql
\i seed/120_nawi_rulepack.sql
\i seed/130_nawi_table17.sql
\i seed/140_nawi_table20.sql
\i seed/150_verification_periods.sql
\i seed/155_sources_complete.sql
\echo 'Phoenix Regulatory DB v0.2.2: loading structured instrument rule packs...'
\i seed/160_base_instrument_rulepacks.sql
\i seed/170_amendment_instrument_rulepacks.sql
\i seed/175_amendment_quantitative_rules.sql
\i seed/176_cross_amendment_mappings.sql
\i seed/165_numeric_rule_matrices.sql
\i seed/177_verified_quantitative_expansion.sql
\i seed/180_standards_and_calibration.sql
\i seed/190_verification_periods_consolidated.sql
\i seed/200_general_rules_audit_20260910.sql
\i seed/210_current_verification_policy_20260910.sql
\i seed/220_nawi_runtime_reconciliation_20260911.sql
\i seed/230_execution_modes_20260914.sql
\i seed/240_regulatory_runtime_reconciliation_20260916.sql
\i seed/250_activate_operational_rulepacks_20260917.sql
\i seed/260_quantitative_officer_inputs_20260917.sql
\i seed/270_family_specific_officer_models_20260917.sql
\echo 'Phoenix Regulatory DB v0.2.2: creating views/functions...'
\i views/001_views.sql
\i views/002_structured_views.sql
\i functions/001_resolvers.sql
\i functions/002_safe_resolvers.sql
\echo 'Phoenix Regulatory DB v0.2.2 load complete.'
