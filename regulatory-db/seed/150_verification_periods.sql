BEGIN;

-- Rule 27 period mapping. The 24-month list reflects the Seventh Amendment Rules, 2025.
INSERT INTO verification_period_rules
(id,catalog_item_id,scope_code,period_months,effective_from,source_section_id,notes)
VALUES
('PER_BEAM_SCALE','CAT_7_B1','BEAM_SCALE',24,'2025-12-18','SEC_LMGR_2025_7_R27','Twenty-four months under amended Rule 27(2)(a).'),
('PER_COUNTER_MACHINE','CAT_7_B2','COUNTER_MACHINE',24,'2025-12-18','SEC_LMGR_2025_7_R27','Twenty-four months under amended Rule 27(2)(a).')
ON CONFLICT (id) DO NOTHING;

-- Generic residual period used by the current Phoenix NAWI prototype. This intentionally does not override categories specifically enumerated by Rule 27.
INSERT INTO verification_period_rules
(id,instrument_type_id,scope_code,period_months,effective_from,source_section_id,notes)
VALUES
('PER_NAWI_GENERIC','TYPE_NAWI','NAWI_GENERIC_RESIDUAL',12,'2011-04-01','SEC_LMGR_R27','Residual 12-month rule for a generic NAWI profile only when it is not a category with a different specific period.')
ON CONFLICT (id) DO NOTHING;

COMMIT;
