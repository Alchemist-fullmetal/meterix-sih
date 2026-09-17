SET LOCAL search_path TO regulatory, public;

INSERT INTO verification_period_rules
(id,catalog_item_id,scope_code,period_months,effective_from,source_section_id,notes)
SELECT 'PER_' || code, id, code, 24, '2025-12-18', 'SEC_LMGR_2025_7_R27',
       'Twenty-four months under amended Rule 27(2)(a), source-derived mapping.'
FROM regulatory_catalog_items
WHERE code IN (
  'WEIGHTS_OTHER_THAN_CARAT','CARAT_WEIGHTS','LIQUID_CAPACITY_MEASURES','DISPENSING_MEASURES','LIQUOR_MEASURES',
  'LENGTH_MEASURES_NON_FLEXIBLE','FOLDING_SCALES','FABRIC_PLASTIC_TAPES','STEEL_TAPE_MEASURES','OIL_QUANTITY_TAPES',
  'BEAM_SCALE','COUNTER_MACHINE'
)
ON CONFLICT (id) DO NOTHING;

-- Fuel dispenser is explicitly retained as a source-indexed scope until its exact catalogue code is structured from the applicable measuring-system section.
INSERT INTO verification_period_rules
(id,instrument_type_id,scope_code,period_months,effective_from,source_section_id,notes)
VALUES
('PER_NAWI_GENERIC','TYPE_NAWI','NAWI_GENERIC_RESIDUAL',12,'2011-04-01','SEC_LMGR_R27','Residual 12-month rule for generic NAWI only when no more-specific period applies.')
ON CONFLICT (id) DO NOTHING;
