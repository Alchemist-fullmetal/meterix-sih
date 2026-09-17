BEGIN;

-- Metadata corrections/additions discovered during the 2026-09-10 source audit.
-- The 2011 corrigendum publication date is indexed by India Code; its exact
-- legal delta and official PDF hash remain unresolved and therefore stay gated.
UPDATE regulatory_documents
SET publication_date='2011-04-13',
    notes=COALESCE(notes,'') || ' Publication date cross-checked against India Code; exact corrected text and official PDF hash remain unresolved.',
    updated_at=NOW()
WHERE id='LMGR2011_CORR' AND publication_date IS NULL;

UPDATE regulatory_documents
SET source_url='https://consumeraffairs.gov.in/public/upload/files/Continuous_Electrical_Thermometer_1771307554.pdf',
    updated_at=NOW()
WHERE id='LMGR_AMD_2026_2_CET';

-- Official PIB release is retained as supporting evidence for the operative
-- effect of the Fourth Amendment, not as a substitute for the Gazette source.
INSERT INTO regulatory_documents
(id,title,authority,document_type,notification_number,publication_date,effective_from,source_url,status,notes)
VALUES
('SUPPORT_2026_4_PIB','PIB release — verification of high-capacity weighing instruments','Press Information Bureau, Government of India','OTHER',NULL,'2026-07-06','2026-07-03','https://www.pib.gov.in/PressReleasePage.aspx?PRID=2281653&lang=1','REVIEWED','Official government supporting explanation of the Fourth Amendment 2026. It is not the Gazette notification and must not replace the Gazette as the primary legal source.')
ON CONFLICT (id) DO UPDATE SET source_url=EXCLUDED.source_url,status=EXCLUDED.status,notes=EXCLUDED.notes,updated_at=NOW();

INSERT INTO regulatory_sections
(id,document_id,schedule_no,heading,part,rule_number,table_number,clause_number,title,raw_text,source_locator,extraction_status)
VALUES
('SEC_SUPPORT_2026_4_PIB','SUPPORT_2026_4_PIB','Seventh Schedule','Heading A',NULL,NULL,NULL,NULL,'High-capacity weighing-instrument substitution method','For weighing instruments with maximum capacity of one tonne and above, the official PIB release states that after successful repeatability testing the mandatory standard-weight quantity before substitution with constant loads is one-fifth (20 percent) of maximum capacity.','PIB Release ID 2281653 > high-capacity weighing verification','REVIEWED')
ON CONFLICT (id) DO UPDATE SET raw_text=EXCLUDED.raw_text,source_locator=EXCLUDED.source_locator,extraction_status=EXCLUDED.extraction_status,updated_at=NOW();

UPDATE regulatory_sections
SET raw_text='For weighing instruments with maximum capacity of one tonne and above, after successful repeatability testing, the standard-weight quantity required before substitution with constant loads is reduced to one-fifth (20 percent) of maximum capacity. Exact Gazette PDF/hash remains pending archival verification; official PIB Release ID 2281653 independently confirms this operative effect.',
    extraction_status='STRUCTURED', updated_at=NOW()
WHERE id='SEC_AMD_2026_4_NAWI_AUDIT';

-- Make existing Rule 27 period rows explicitly resolvable. Catalogue-specific
-- rows outrank the residual family rule. The petrol/diesel dispenser period is
-- conditional and must never become the default for every Part IV system.
UPDATE verification_period_rules p
SET source_document_id='LMGR_AMD_2025_7', priority=100, is_default=TRUE,
    condition_json='{}'::jsonb
WHERE p.id LIKE 'VRP_V02_%'
  AND p.catalog_item_id IS NOT NULL;

UPDATE verification_period_rules
SET source_document_id='LMGR_AMD_2025_7', priority=200, is_default=FALSE,
    condition_json='{"subtype":{"in":["PETROL_FUEL_DISPENSER","DIESEL_FUEL_DISPENSER"]}}'::jsonb
WHERE id='VRP_V02_FUEL_DISPENSER';

UPDATE verification_period_rules
SET source_document_id='LMGR2011', priority=0, is_default=TRUE,
    condition_json='{"fallback":true}'::jsonb
WHERE id LIKE 'VRP_V02_RESIDUAL_%';

-- Rule 27(2)(b) and (c), unchanged by the 2025 replacement of clause (a).
INSERT INTO verification_period_rules
(id,catalog_item_id,scope_code,period_months,effective_from,source_section_id,source_document_id,condition_json,priority,is_default,notes)
SELECT 'VRP_CURRENT_STORAGE_TANK',id,'STORAGE_TANK',60,'2011-04-01','SEC_LMGR_R27','LMGR2011','{"subject":"STORAGE_TANK"}'::jsonb,150,TRUE,'Rule 27(2)(b): sixty months for storage tanks. The Ninth Schedule vertical-oil-storage-tank calibration catalogue item anchors this lifecycle subject.'
FROM regulatory_catalog_items WHERE code='CAL_VERTICAL_OIL_TANKS'
ON CONFLICT (id) DO UPDATE SET period_months=EXCLUDED.period_months,source_document_id=EXCLUDED.source_document_id,condition_json=EXCLUDED.condition_json,priority=EXCLUDED.priority,is_default=EXCLUDED.is_default,notes=EXCLUDED.notes;

INSERT INTO verification_period_rules
(id,catalog_item_id,scope_code,period_months,effective_from,source_section_id,source_document_id,condition_json,priority,is_default,notes)
SELECT 'VRP_CURRENT_TANK_LORRY',id,'TANK_LORRY',12,'2011-04-01','SEC_LMGR_R27','LMGR2011','{"subject":"TANK_LORRY"}'::jsonb,100,TRUE,'Rule 27(2)(c) expressly includes tank lorry in the residual twelve-month class. The Ninth Schedule vehicle-tank calibration item anchors this lifecycle subject.'
FROM regulatory_catalog_items WHERE code='CAL_VEHICLE_TANKS'
ON CONFLICT (id) DO UPDATE SET period_months=EXCLUDED.period_months,source_document_id=EXCLUDED.source_document_id,condition_json=EXCLUDED.condition_json,priority=EXCLUDED.priority,is_default=EXCLUDED.is_default,notes=EXCLUDED.notes;

-- Current Rule 27 operational policy. These records are machine-readable legal
-- applicability/location/lifecycle rules; they do not themselves authorize an
-- automatic PASS/FAIL result for a physical metrological test.
INSERT INTO verification_obligation_rules
(id,code,rule_kind,title,applies_to_json,condition_json,outcome_json,priority,effective_from,source_document_id,source_section_id,review_status,notes)
VALUES
('VOR_SCOPE_TRANSACTION_PROTECTION','VERIFY_TRANSACTION_OR_PROTECTION','VERIFICATION_SCOPE','Verification and periodic re-verification for transaction/protection use','{"subjects":["WEIGHT","MEASURE","WEIGHING_INSTRUMENT","MEASURING_INSTRUMENT"]}'::jsonb,'{"useCase":{"in":["TRANSACTION","PROTECTION_OF_LIVING_BEINGS_OR_THINGS"]}}'::jsonb,'{"verificationRequired":true,"periodicReverificationRequired":true,"firstVerificationAuthority":"LMO_STATE_OF_MANUFACTURE_IMPORT_OR_INSTALLATION_AS_APPLICABLE","reverificationAuthority":"LMO_STATE_OF_USE"}'::jsonb,100,'2021-03-03','LMGR_AMD_2021','SEC_AMD_2021_R27_AUDIT','REVIEWED','Rule 27(1) as substituted in 2021.'),
('VOR_EXEMPT_INTERNAL_INDUSTRY','INTERNAL_INDUSTRY_REVERIFICATION_EXEMPTION','REVERIFICATION_EXEMPTION','Internal-industry re-verification exemption','{"subjects":["WEIGHT","MEASURE"]}'::jsonb,'{"industryInternalUse":true,"anyOf":[{"affectsQuantityDeliveredToConsumers":false},{"allOf":[{"usedInTransaction":false},{"usedForProtection":false}]}]}'::jsonb,'{"reverificationRequired":false}'::jsonb,200,'2021-03-03','LMGR_AMD_2021','SEC_AMD_2021_R27_AUDIT','REVIEWED','2021 proviso to Rule 27(2).'),
('VOR_FIRST_NOT_INSTALL','FIRST_VERIFY_AT_MANUFACTURE_IMPORT_NOT_INSTALL_CALIBRATION','FIRST_VERIFICATION_LOCATION','First verification where installation/calibration at use is not required','{"subjects":["WEIGHT","MEASURE","WEIGHING_INSTRUMENT","MEASURING_INSTRUMENT"]}'::jsonb,'{"sentFromOneStateToAnother":true,"requiresInstallationAtUse":false,"requiresCalibrationAtUse":false}'::jsonb,'{"firstVerificationLocation":"STATE_OF_MANUFACTURE_OR_IMPORT"}'::jsonb,100,'2021-03-03','LMGR_AMD_2021','SEC_AMD_2021_R27_AUDIT','REVIEWED','Rule 27(5)(i).'),
('VOR_FIRST_DOMESTIC','FIRST_VERIFY_DOMESTIC_AT_MANUFACTURE_IMPORT','FIRST_VERIFICATION_LOCATION','First verification for domestic-use weights/measures','{"subjects":["WEIGHT","MEASURE"]}'::jsonb,'{"sentFromOneStateToAnother":true,"domesticUse":true}'::jsonb,'{"firstVerificationLocation":"STATE_OF_MANUFACTURE_OR_IMPORT"}'::jsonb,150,'2021-03-03','LMGR_AMD_2021','SEC_AMD_2021_R27_AUDIT','REVIEWED','Rule 27(5)(ii).'),
('VOR_FIRST_NAWI_50KG','FIRST_VERIFY_NAWI_UP_TO_50KG_AT_MANUFACTURE_IMPORT','FIRST_VERIFICATION_LOCATION','First verification for eligible NAWI up to 50 kg','{"instrumentTypeCode":"NAWI"}'::jsonb,'{"sentFromOneStateToAnother":true,"maximumCapacityKg":{"lte":50},"anyOf":[{"dismantledBeforeUse":false},{"requiresCalibrationBeforeUse":false}]}'::jsonb,'{"firstVerificationLocation":"STATE_OF_MANUFACTURE_OR_IMPORT"}'::jsonb,200,'2021-03-03','LMGR_AMD_2021','SEC_AMD_2021_R27_AUDIT','REVIEWED','Rule 27(5)(iii).'),
('VOR_FIRST_INSTALL','FIRST_VERIFY_AT_PLACE_OF_INSTALLATION','FIRST_VERIFICATION_LOCATION','First verification at place of installation','{"subjects":["WEIGHT","MEASURE","WEIGHING_INSTRUMENT","MEASURING_INSTRUMENT"]}'::jsonb,'{"sentFromOneStateToAnother":true,"anyOf":[{"requiresInstallationAtUse":true},{"requiresCalibrationAtUse":true}]}'::jsonb,'{"firstVerificationLocation":"PLACE_OF_INSTALLATION"}'::jsonb,100,'2021-03-03','LMGR_AMD_2021','SEC_AMD_2021_R27_AUDIT','REVIEWED','Rule 27(5)(iv).'),
('VOR_TRIGGER_REINSTALL','REVERIFY_AFTER_DISMANTLE_REINSTALL','REVERIFICATION_TRIGGER','Re-verification after dismantling and re-installation','{"subjects":["WEIGHT","MEASURE"]}'::jsonb,'{"previouslyVerifiedInSitu":true,"dismantledAndReinstalledBeforeDueDate":true}'::jsonb,'{"reverificationRequiredBeforeUse":true}'::jsonb,150,'2011-04-01','LMGR2011','SEC_LMGR_R27','REVIEWED','Rule 27(3).'),
('VOR_TRIGGER_REPAIR','REVERIFY_AFTER_REPAIR','REVERIFICATION_TRIGGER','Re-verification after repair','{"subjects":["WEIGHT","MEASURE"]}'::jsonb,'{"repairedBeforeDueDate":true}'::jsonb,'{"reverificationRequiredBeforeUse":true}'::jsonb,150,'2011-04-01','LMGR2011','SEC_LMGR_R27','REVIEWED','Rule 27(4).'),
('VOR_PERIOD_24_CURRENT','CURRENT_24_MONTH_CLASS','PERIOD_POLICY','Current twenty-four-month Rule 27(2)(a) class','{"subjects":["ALL_WEIGHTS","CAPACITY_MEASURES","LENGTH_MEASURES","TAPE","BEAM_SCALE","COUNTER_MACHINE","PETROL_FUEL_DISPENSER","DIESEL_FUEL_DISPENSER"]}'::jsonb,'{}'::jsonb,'{"reverificationPeriodMonths":24}'::jsonb,200,'2025-12-18','LMGR_AMD_2025_7','SEC_AMD_2025_7_R27_AUDIT','REVIEWED','Rule 27(2)(a) as replaced by the Seventh Amendment Rules, 2025.'),
('VOR_PERIOD_STORAGE_60','CURRENT_STORAGE_TANK_60_MONTHS','PERIOD_POLICY','Storage-tank re-verification period','{"subject":"STORAGE_TANK"}'::jsonb,'{}'::jsonb,'{"reverificationPeriodMonths":60}'::jsonb,150,'2011-04-01','LMGR2011','SEC_LMGR_R27','REVIEWED','Rule 27(2)(b), unaffected by the 2025 replacement of clause (a).'),
('VOR_PERIOD_RESIDUAL_12','CURRENT_RESIDUAL_12_MONTHS','PERIOD_POLICY','Residual re-verification period','{"subjects":"OTHER_WEIGHT_OR_MEASURE_INCLUDING_TANK_LORRY"}'::jsonb,'{"notCoveredByMoreSpecificRule27Period":true}'::jsonb,'{"reverificationPeriodMonths":12}'::jsonb,10,'2011-04-01','LMGR2011','SEC_LMGR_R27','REVIEWED','Rule 27(2)(c).'),
('VOR_GAS_SPECIAL_PERIODS','GAS_METER_SPECIAL_REVERIFICATION_PERIODS','SPECIAL_PERIOD_POLICY','Gas-meter technology-specific Rule 27A periods','{"instrumentTypeCode":"GAS_METERS"}'::jsonb,'{}'::jsonb,'{"resolver":"special_reverification_period_rules"}'::jsonb,250,'2025-09-01','LMGR_AMD_2025_2_GAS','SEC_AMD_GAS_2025_R27A_AUDIT','REVIEWED','Rule 27A has technology-specific initial and subsequent periods; use the dedicated special-period table rather than the generic residual period.'),
('VOR_HIGH_CAPACITY_SUBSTITUTION_2026','HIGH_CAPACITY_STANDARD_WEIGHT_SUBSTITUTION','TEST_METHOD','High-capacity weighing-instrument substitution method','{"instrumentTypeCode":"NAWI","minimumMaximumCapacityKg":1000}'::jsonb,'{"maximumCapacityKg":{"gte":1000},"repeatabilityTestResult":"PASS","usesSubstitutionWithConstantLoads":true}'::jsonb,'{"minimumStandardWeightsFractionOfMaximumCapacity":0.20,"minimumStandardWeightsPercentOfMaximumCapacity":20}'::jsonb,300,'2026-07-03','LMGR_AMD_2026_4','SEC_AMD_2026_4_NAWI_AUDIT','REVIEWED','Operative effect independently confirmed by official PIB Release ID 2281653. Keep Gazette artifact/hash gap visible; this row is not wired as an automatic legal evaluator.')
ON CONFLICT (code) DO UPDATE SET rule_kind=EXCLUDED.rule_kind,title=EXCLUDED.title,applies_to_json=EXCLUDED.applies_to_json,condition_json=EXCLUDED.condition_json,outcome_json=EXCLUDED.outcome_json,priority=EXCLUDED.priority,effective_from=EXCLUDED.effective_from,effective_until=EXCLUDED.effective_until,source_document_id=EXCLUDED.source_document_id,source_section_id=EXCLUDED.source_section_id,review_status=EXCLUDED.review_status,notes=EXCLUDED.notes,updated_at=NOW();

-- Attach the 2026 weighing-method amendment to the NAWI rule pack as a source,
-- and expose the 20% rule through the generic metrological-limits endpoint.
INSERT INTO rule_pack_sources(rule_pack_id,document_id,source_section_id,source_role)
VALUES ('RP_NAWI_2026_09','LMGR_AMD_2026_4','SEC_AMD_2026_4_NAWI_AUDIT','AMENDMENT')
ON CONFLICT DO NOTHING;

INSERT INTO regulatory_requirements
(id,rule_pack_id,code,requirement_type,title,requirement_text,mandatory,evaluation_mode,sequence_no,source_section_id)
VALUES
('REQ_NAWI_HIGH_CAPACITY_SUBSTITUTION_2026','RP_NAWI_2026_09','HIGH_CAPACITY_SUBSTITUTION_2026','METROLOGICAL','High-capacity substitution method','For maximum capacity of one tonne and above, where substitution with constant loads is used, successful repeatability testing is a prerequisite to the reduced standard-weight portion described by the 2026 amendment.',TRUE,'OFFICER_OBSERVED',65,'SEC_AMD_2026_4_NAWI_AUDIT')
ON CONFLICT (id) DO UPDATE SET requirement_text=EXCLUDED.requirement_text,evaluation_mode=EXCLUDED.evaluation_mode,sequence_no=EXCLUDED.sequence_no,source_section_id=EXCLUDED.source_section_id;

INSERT INTO metrological_limit_rules
(id,rule_pack_id,test_definition_id,code,criterion,condition_json,limit_json,verification_stage,source_section_id,review_status,notes)
VALUES
('MLR_NAWI_HIGH_CAPACITY_SUBSTITUTION_2026','RP_NAWI_2026_09','TEST_NAWI_REPEAT','HIGH_CAPACITY_STANDARD_WEIGHT_SUBSTITUTION_2026','Minimum standard weights before substitution with constant loads after successful repeatability test','{"maximumCapacityKg":{"gte":1000},"repeatabilityTestResult":"PASS","usesSubstitutionWithConstantLoads":true}'::jsonb,'{"minimumStandardWeightsFractionOfMaximumCapacity":0.20,"minimumStandardWeightsPercentOfMaximumCapacity":20}'::jsonb,'BOTH','SEC_AMD_2026_4_NAWI_AUDIT','REVIEWED','Structured from the 2026 Fourth Amendment effect confirmed by official PIB Release ID 2281653; automatic evaluator remains intentionally disabled for this method until the Gazette artifact is archived and independently checked.')
ON CONFLICT (rule_pack_id,code) DO UPDATE SET criterion=EXCLUDED.criterion,condition_json=EXCLUDED.condition_json,limit_json=EXCLUDED.limit_json,source_section_id=EXCLUDED.source_section_id,review_status=EXCLUDED.review_status,notes=EXCLUDED.notes;

INSERT INTO extraction_provenance
(id,entity_table,entity_id,document_id,source_locator,extraction_method,checked_against_source,checked_at,notes)
VALUES
('PROV_VOR_2021_R27','verification_obligation_rules','VOR_SCOPE_TRANSACTION_PROTECTION','LMGR_AMD_2021','2021 Amendment > Rule 27','MANUAL_STRUCTURING',TRUE,NOW(),'Current verification scope, internal-use exemption and first-verification-location rules were cross-checked against the official DoCA amendment PDF.'),
('PROV_VOR_2025_R27','verification_obligation_rules','VOR_PERIOD_24_CURRENT','LMGR_AMD_2025_7','2025 Seventh Amendment > Rule 27(2)(a)','MANUAL_STRUCTURING',TRUE,NOW(),'Current 24-month class cross-checked against official DoCA Seventh Amendment PDF.'),
('PROV_VOR_2026_HIGHCAP','verification_obligation_rules','VOR_HIGH_CAPACITY_SUBSTITUTION_2026','LMGR_AMD_2026_4','2026 Fourth Amendment > Seventh Schedule > high-capacity weighing method','MANUAL_STRUCTURING',FALSE,NULL,'Operative 20% rule cross-checked against official PIB explanation; primary Gazette PDF/hash is still an explicit source gap.'),
('PROV_MLR_NAWI_HIGHCAP_2026','metrological_limit_rules','MLR_NAWI_HIGH_CAPACITY_SUBSTITUTION_2026','LMGR_AMD_2026_4','2026 Fourth Amendment > Seventh Schedule > high-capacity weighing method','MANUAL_STRUCTURING',FALSE,NULL,'Official PIB confirms the 20% threshold after successful repeatability; primary Gazette artifact still required for source-complete activation.')
ON CONFLICT (id) DO UPDATE SET checked_against_source=EXCLUDED.checked_against_source,checked_at=EXCLUDED.checked_at,notes=EXCLUDED.notes;

-- The exact Gazette text/hash remains outstanding, but the operative high-
-- capacity effect is no longer an unstructured gap.
UPDATE regulatory_source_gaps
SET description='The Fourth Amendment 2026 is indexed and its 20% high-capacity weighing-method effect is structured from official PIB material, but the exact Gazette PDF binary/text and verified SHA-256 are not archived in this package.',
    severity='MEDIUM', blocks_activation=FALSE, resolved=FALSE, updated_at=NOW()
WHERE id='GAP_2026_4_HASH';

INSERT INTO regulatory_source_gaps
(id,document_id,gap_type,description,severity,blocks_activation,resolved,resolution_notes)
VALUES
('GAP_2026_4_FEE_EXACT_DELTA','LMGR_AMD_2026_4','STRUCTURING_PARTIAL','A related Twelfth Schedule fee change is indexed, but its exact Gazette delta is not represented as an executable fee calculation in Phoenix.','MEDIUM',FALSE,FALSE,NULL)
ON CONFLICT (id) DO UPDATE SET description=EXCLUDED.description,severity=EXCLUDED.severity,blocks_activation=EXCLUDED.blocks_activation,resolved=EXCLUDED.resolved,resolution_notes=EXCLUDED.resolution_notes,updated_at=NOW();

COMMIT;
