BEGIN;
DELETE FROM verification_period_rules WHERE id LIKE 'VRP_V02_%' OR id LIKE 'PER_%';
-- 24 months per Seventh Amendment Rules, 2025 for the listed classes.
INSERT INTO verification_period_rules(id,catalog_item_id,scope_code,period_months,effective_from,source_section_id,notes)
SELECT 'VRP_V02_'||code,id,code,24,'2025-12-18','SEC_LMGR_2025_7_R27','Current 24-month Rule 27 category; exact instrument/subtype applicability must match the consolidated rule.'
FROM regulatory_catalog_items WHERE code IN ('WEIGHTS_OTHER_THAN_CARAT','CARAT_WEIGHTS','LIQUID_CAPACITY_MEASURES','LENGTH_MEASURES_NON_FLEXIBLE','FABRIC_PLASTIC_TAPES','STEEL_TAPE_MEASURES','OIL_QUANTITY_TAPES','BEAM_SCALES','COUNTER_MACHINES');
-- Fuel dispenser belongs to the liquids-other-than-water family; it is represented as a scoped subtype rather than making the whole family 24 months.
INSERT INTO verification_period_rules(id,instrument_type_id,scope_code,period_months,effective_from,source_section_id,notes)
SELECT 'VRP_V02_FUEL_DISPENSER',id,'FUEL_DISPENSER_SUBTYPE',24,'2025-12-18','SEC_LMGR_2025_7_R27','24-month period applies to petrol/diesel fuel dispensers; it must not be inherited by every Part IV liquid-measuring system.' FROM instrument_types WHERE code='LIQUIDS_OTHER_THAN_WATER'
ON CONFLICT (id) DO UPDATE SET period_months=EXCLUDED.period_months,notes=EXCLUDED.notes;
-- Residual 12-month rule for other weights/measures unless a more specific current provision applies.
INSERT INTO verification_period_rules(id,instrument_type_id,scope_code,period_months,effective_from,source_section_id,notes)
SELECT 'VRP_V02_RESIDUAL_'||code,id,'RESIDUAL_'||code,12,'2025-12-18','SEC_LMGR_2025_7_R27','Residual current period for instruments not covered by a more specific Rule 27 category. Resolver must prefer a subtype/specific rule over this residual row.' FROM instrument_types
ON CONFLICT (id) DO NOTHING;
COMMIT;
