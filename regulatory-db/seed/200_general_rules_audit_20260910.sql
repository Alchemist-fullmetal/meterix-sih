BEGIN;
-- Phoenix regulatory consolidation audit, checked against the Department of Consumer Affairs General Rules index on 2026-09-10.
SET LOCAL search_path TO public;
-- 1) Canonicalize the official General Rules source family to exactly the 18 index entries.
INSERT INTO regulatory_documents
(id,title,authority,document_type,notification_number,publication_date,effective_from,source_url,status,notes)
VALUES
('LMGR2011','Legal Metrology (General) Rules, 2011','Department of Consumer Affairs, Government of India','PRINCIPAL_RULES','G.S.R. 71(E)','2011-02-07','2011-04-01','https://consumeraffairs.gov.in/pages/legal-metrology-act','STRUCTURED','Principal General Rules. Current effect must be read with corrigenda and amendments.'),
('LMGR2011_CORR','Corrigendum — Legal Metrology (General) Rules, 2011','Department of Consumer Affairs, Government of India','CORRIGENDUM',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Official index entry confirmed; exact corrigendum text/notification metadata remains unresolved and is explicitly tracked as a blocking source gap.'),
('LMGR_AMD_2012','Legal Metrology (General) Amendment Rules, 2012','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 668(E)','2012-09-04','2012-09-04','https://consumeraffairs.gov.in/pages/legal-metrology-act','REVIEWED','Gazette publication 4 September 2012; amendments to Rules 15, 16, 19, 20, 23 and insertion of Rule 21A structured in the consolidation seed.'),
('LMGR_AMD_2016_ROAD','Legal Metrology (General) Amendment Rules, 2016 — Automatic instruments for weighing road vehicles in motion and measuring axle loads','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 875(E)','2016-09-09','2016-09-09','https://consumeraffairs.gov.in/pages/legal-metrology-act','REVIEWED','Adds Seventh Schedule Heading F for automatic instruments weighing road vehicles in motion and measuring axle loads.'),
('LMGR_AMD_2021','Legal Metrology (General) (Amendment) Rules, 2021','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 149(E)','2021-03-03','2021-03-03','https://consumeraffairs.gov.in/public/upload/files/LM_General_Amendment_Rules2021_1732709906.pdf','REVIEWED','Rule 27 verification-location changes; internal-use proviso; first-verification procedure; tape-measure and Seventh Schedule changes.'),
('LMGR_AMD_2022','Legal Metrology (General) Amendment Rules, 2022','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 763(E)','2022-10-04','2022-10-04','https://consumeraffairs.gov.in/public/upload/files/239353_1732709948.pdf','REVIEWED','Rule 29 company nomination proviso and Thirteenth Schedule update.'),
('LMGR_AMD_2025_1_RADAR','Legal Metrology (General) Amendment Rules, 2025 — Radar Equipment for Measuring Speed of Vehicles','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 34(E)','2025-01-14','2025-07-01','https://consumeraffairs.gov.in/public/upload/files/Radar%20Equipment%20Gen%20Rules%20Amendment_1744970258.pdf','REVIEWED','Adds Eighth Schedule Part X for radar equipment used to measure road-vehicle speed.'),
('LMGR_AMD_2025_2_GAS','Legal Metrology (General) Second Amendment Rules, 2025 — Gas Meters','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 242(E)','2025-04-21','2025-09-01','https://consumeraffairs.gov.in/public/upload/files/2025.4.21%20Gas%20Meter%20General%20Rules_1746001659.pdf','REVIEWED','Adds Rule 27A special re-verification provisions and Eighth Schedule Part XI for gas meters.'),
('LMGR_AMD_2025_2_GAS_CORR','Corrigendum — Legal Metrology (General) Second Amendment Rules, 2025 — Gas Meters','Department of Consumer Affairs, Government of India','CORRIGENDUM',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Official index entry confirmed; exact corrigendum delta has not been source-verified and remains blocking for automatic gas-meter activation.'),
('LMGR_AMD_2025_3_SPHYG','Legal Metrology (General) Third Amendment Rules, 2025 — Sphygmomanometer','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 498(E)','2025-07-28','2025-07-28','https://consumeraffairs.gov.in/pages/legal-metrology-act','REVIEWED','Substitutes/updates the Eighth Schedule provisions for automated sphygmomanometers.'),
('LMGR_AMD_2025_4_MOISTURE','Legal Metrology (General) Fourth Amendment Rules, 2025 — Moisture Meters','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 525(E)','2025-08-04','2026-01-01','https://consumeraffairs.gov.in/public/upload/files/Gen%20Rule-%20Moisture%20Meters_1755669735.pdf','REVIEWED','Adds Eighth Schedule Part XII for moisture meters for cereal grains and oilseeds.'),
('LMGR_AMD_2025_5_THERMO','Legal Metrology (General) Fifth Amendment Rules, 2025 — Thermometers','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 536(E)','2025-08-07','2025-08-07','https://consumeraffairs.gov.in/public/upload/files/Gen%20Rules%205th%20Amendment%20Thermometers_1756975842.pdf','REVIEWED','Amends Eighth Schedule Part VI Part C clinical thermometer requirements.'),
('LMGR_AMD_2025_6_BREATH','Legal Metrology (General) Sixth Amendment Rules, 2025 — Breath Analyser','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 875(E)','2025-11-28','2026-04-01','https://consumeraffairs.gov.in/public/upload/files/Gen%20Rules%206th%20Amendment%20Breath%20Analyser_1764862018.pdf','REVIEWED','Adds Eighth Schedule Part XIII for evidential breath analysers.'),
('LMGR_AMD_2025_7','Legal Metrology (General) Seventh Amendment Rules, 2025','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 905(E)','2025-12-18','2025-12-18','https://consumeraffairs.gov.in/public/upload/files/2025.12.18%20Gen%20Rules%207th%20Amendment%202%20yr%20verification%20period_1766504014.pdf','REVIEWED','Replaces Rule 27(2)(a): twenty-four-month period for listed weights/measures/instruments including petrol/diesel fuel dispensers.'),
('LMGR_AMD_2026_1','Legal Metrology (General) Amendment Rules, 2026','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 10(E)','2026-01-07','2026-01-07','https://consumeraffairs.gov.in/public/upload/files/LM_General_Rule_Amendment_2026_1768192719.pdf','REVIEWED','Substitutes Eighth Schedule Part VII-A for non-invasive non-automated sphygmomanometers.'),
('LMGR_AMD_2026_2_CET','Legal Metrology (General) Second Amendment Rules, 2026 — Continuous Electrical Thermometer','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 122(E)','2026-02-11','2026-02-11','https://consumeraffairs.gov.in/pages/legal-metrology-act','REVIEWED','Adds Eighth Schedule Part VI Part D for clinical electrical thermometers for continuous measurement.'),
('LMGR_AMD_2026_3','Legal Metrology (General) Third Amendment Rules, 2026','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 175(E)','2026-03-12','2026-03-12','https://consumeraffairs.gov.in/pages/legal-metrology-act','REVIEWED','Omits Rules 16, 21 and 21A from the General Rules.'),
('LMGR_AMD_2026_4','Legal Metrology (General) Fourth Amendment Rules, 2026','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 568(E)','2026-07-03','2026-07-03','https://consumeraffairs.gov.in/pages/legal-metrology-act','REVIEWED','Updates weighing-instrument verification methodology and related fee provision; exact official PDF file hash remains to be captured.')
ON CONFLICT (id) DO UPDATE SET
 title=EXCLUDED.title, authority=EXCLUDED.authority, document_type=EXCLUDED.document_type,
 notification_number=EXCLUDED.notification_number, publication_date=EXCLUDED.publication_date,
 effective_from=EXCLUDED.effective_from, source_url=EXCLUDED.source_url, status=EXCLUDED.status,
 notes=EXCLUDED.notes, updated_at=NOW();

-- Older v1.0 seeds created five placeholder IDs. Merge any references before deleting those duplicates.
INSERT INTO rule_pack_sources(rule_pack_id,document_id,source_section_id,source_role) SELECT rule_pack_id,'LMGR_AMD_2025_3_SPHYG',source_section_id,source_role FROM rule_pack_sources WHERE document_id='LMGR_AMD_2025_3' ON CONFLICT DO NOTHING;
DELETE FROM rule_pack_sources WHERE document_id='LMGR_AMD_2025_3';
UPDATE regulatory_sections SET document_id='LMGR_AMD_2025_3_SPHYG', updated_at=NOW() WHERE document_id='LMGR_AMD_2025_3';
UPDATE regulatory_catalog_items SET source_document_id='LMGR_AMD_2025_3_SPHYG' WHERE source_document_id='LMGR_AMD_2025_3';
UPDATE regulatory_change_events SET amending_document_id='LMGR_AMD_2025_3_SPHYG' WHERE amending_document_id='LMGR_AMD_2025_3';
UPDATE regulatory_change_events SET target_document_id='LMGR_AMD_2025_3_SPHYG' WHERE target_document_id='LMGR_AMD_2025_3';
UPDATE regulatory_import_runs SET source_document_id='LMGR_AMD_2025_3_SPHYG' WHERE source_document_id='LMGR_AMD_2025_3';
DELETE FROM special_reverification_period_rules oldr USING special_reverification_period_rules newr WHERE oldr.source_document_id='LMGR_AMD_2025_3' AND newr.source_document_id='LMGR_AMD_2025_3_SPHYG' AND oldr.family_code=newr.family_code AND oldr.meter_type=newr.meter_type AND oldr.subtype=newr.subtype AND oldr.effective_from IS NOT DISTINCT FROM newr.effective_from;
UPDATE special_reverification_period_rules SET source_document_id='LMGR_AMD_2025_3_SPHYG' WHERE source_document_id='LMGR_AMD_2025_3';
UPDATE extraction_provenance SET document_id='LMGR_AMD_2025_3_SPHYG' WHERE document_id='LMGR_AMD_2025_3';
DELETE FROM regulatory_documents WHERE id='LMGR_AMD_2025_3';

INSERT INTO rule_pack_sources(rule_pack_id,document_id,source_section_id,source_role) SELECT rule_pack_id,'LMGR_AMD_2025_4_MOISTURE',source_section_id,source_role FROM rule_pack_sources WHERE document_id='LMGR_AMD_2025_4' ON CONFLICT DO NOTHING;
DELETE FROM rule_pack_sources WHERE document_id='LMGR_AMD_2025_4';
UPDATE regulatory_sections SET document_id='LMGR_AMD_2025_4_MOISTURE', updated_at=NOW() WHERE document_id='LMGR_AMD_2025_4';
UPDATE regulatory_catalog_items SET source_document_id='LMGR_AMD_2025_4_MOISTURE' WHERE source_document_id='LMGR_AMD_2025_4';
UPDATE regulatory_change_events SET amending_document_id='LMGR_AMD_2025_4_MOISTURE' WHERE amending_document_id='LMGR_AMD_2025_4';
UPDATE regulatory_change_events SET target_document_id='LMGR_AMD_2025_4_MOISTURE' WHERE target_document_id='LMGR_AMD_2025_4';
UPDATE regulatory_import_runs SET source_document_id='LMGR_AMD_2025_4_MOISTURE' WHERE source_document_id='LMGR_AMD_2025_4';
DELETE FROM special_reverification_period_rules oldr USING special_reverification_period_rules newr WHERE oldr.source_document_id='LMGR_AMD_2025_4' AND newr.source_document_id='LMGR_AMD_2025_4_MOISTURE' AND oldr.family_code=newr.family_code AND oldr.meter_type=newr.meter_type AND oldr.subtype=newr.subtype AND oldr.effective_from IS NOT DISTINCT FROM newr.effective_from;
UPDATE special_reverification_period_rules SET source_document_id='LMGR_AMD_2025_4_MOISTURE' WHERE source_document_id='LMGR_AMD_2025_4';
UPDATE extraction_provenance SET document_id='LMGR_AMD_2025_4_MOISTURE' WHERE document_id='LMGR_AMD_2025_4';
DELETE FROM regulatory_documents WHERE id='LMGR_AMD_2025_4';

INSERT INTO rule_pack_sources(rule_pack_id,document_id,source_section_id,source_role) SELECT rule_pack_id,'LMGR_AMD_2025_5_THERMO',source_section_id,source_role FROM rule_pack_sources WHERE document_id='LMGR_AMD_2025_5' ON CONFLICT DO NOTHING;
DELETE FROM rule_pack_sources WHERE document_id='LMGR_AMD_2025_5';
UPDATE regulatory_sections SET document_id='LMGR_AMD_2025_5_THERMO', updated_at=NOW() WHERE document_id='LMGR_AMD_2025_5';
UPDATE regulatory_catalog_items SET source_document_id='LMGR_AMD_2025_5_THERMO' WHERE source_document_id='LMGR_AMD_2025_5';
UPDATE regulatory_change_events SET amending_document_id='LMGR_AMD_2025_5_THERMO' WHERE amending_document_id='LMGR_AMD_2025_5';
UPDATE regulatory_change_events SET target_document_id='LMGR_AMD_2025_5_THERMO' WHERE target_document_id='LMGR_AMD_2025_5';
UPDATE regulatory_import_runs SET source_document_id='LMGR_AMD_2025_5_THERMO' WHERE source_document_id='LMGR_AMD_2025_5';
DELETE FROM special_reverification_period_rules oldr USING special_reverification_period_rules newr WHERE oldr.source_document_id='LMGR_AMD_2025_5' AND newr.source_document_id='LMGR_AMD_2025_5_THERMO' AND oldr.family_code=newr.family_code AND oldr.meter_type=newr.meter_type AND oldr.subtype=newr.subtype AND oldr.effective_from IS NOT DISTINCT FROM newr.effective_from;
UPDATE special_reverification_period_rules SET source_document_id='LMGR_AMD_2025_5_THERMO' WHERE source_document_id='LMGR_AMD_2025_5';
UPDATE extraction_provenance SET document_id='LMGR_AMD_2025_5_THERMO' WHERE document_id='LMGR_AMD_2025_5';
DELETE FROM regulatory_documents WHERE id='LMGR_AMD_2025_5';

INSERT INTO rule_pack_sources(rule_pack_id,document_id,source_section_id,source_role) SELECT rule_pack_id,'LMGR_AMD_2025_6_BREATH',source_section_id,source_role FROM rule_pack_sources WHERE document_id='LMGR_AMD_2025_6' ON CONFLICT DO NOTHING;
DELETE FROM rule_pack_sources WHERE document_id='LMGR_AMD_2025_6';
UPDATE regulatory_sections SET document_id='LMGR_AMD_2025_6_BREATH', updated_at=NOW() WHERE document_id='LMGR_AMD_2025_6';
UPDATE regulatory_catalog_items SET source_document_id='LMGR_AMD_2025_6_BREATH' WHERE source_document_id='LMGR_AMD_2025_6';
UPDATE regulatory_change_events SET amending_document_id='LMGR_AMD_2025_6_BREATH' WHERE amending_document_id='LMGR_AMD_2025_6';
UPDATE regulatory_change_events SET target_document_id='LMGR_AMD_2025_6_BREATH' WHERE target_document_id='LMGR_AMD_2025_6';
UPDATE regulatory_import_runs SET source_document_id='LMGR_AMD_2025_6_BREATH' WHERE source_document_id='LMGR_AMD_2025_6';
DELETE FROM special_reverification_period_rules oldr USING special_reverification_period_rules newr WHERE oldr.source_document_id='LMGR_AMD_2025_6' AND newr.source_document_id='LMGR_AMD_2025_6_BREATH' AND oldr.family_code=newr.family_code AND oldr.meter_type=newr.meter_type AND oldr.subtype=newr.subtype AND oldr.effective_from IS NOT DISTINCT FROM newr.effective_from;
UPDATE special_reverification_period_rules SET source_document_id='LMGR_AMD_2025_6_BREATH' WHERE source_document_id='LMGR_AMD_2025_6';
UPDATE extraction_provenance SET document_id='LMGR_AMD_2025_6_BREATH' WHERE document_id='LMGR_AMD_2025_6';
DELETE FROM regulatory_documents WHERE id='LMGR_AMD_2025_6';

INSERT INTO rule_pack_sources(rule_pack_id,document_id,source_section_id,source_role) SELECT rule_pack_id,'LMGR_AMD_2026_2_CET',source_section_id,source_role FROM rule_pack_sources WHERE document_id='LMGR_AMD_2026_2' ON CONFLICT DO NOTHING;
DELETE FROM rule_pack_sources WHERE document_id='LMGR_AMD_2026_2';
UPDATE regulatory_sections SET document_id='LMGR_AMD_2026_2_CET', updated_at=NOW() WHERE document_id='LMGR_AMD_2026_2';
UPDATE regulatory_catalog_items SET source_document_id='LMGR_AMD_2026_2_CET' WHERE source_document_id='LMGR_AMD_2026_2';
UPDATE regulatory_change_events SET amending_document_id='LMGR_AMD_2026_2_CET' WHERE amending_document_id='LMGR_AMD_2026_2';
UPDATE regulatory_change_events SET target_document_id='LMGR_AMD_2026_2_CET' WHERE target_document_id='LMGR_AMD_2026_2';
UPDATE regulatory_import_runs SET source_document_id='LMGR_AMD_2026_2_CET' WHERE source_document_id='LMGR_AMD_2026_2';
DELETE FROM special_reverification_period_rules oldr USING special_reverification_period_rules newr WHERE oldr.source_document_id='LMGR_AMD_2026_2' AND newr.source_document_id='LMGR_AMD_2026_2_CET' AND oldr.family_code=newr.family_code AND oldr.meter_type=newr.meter_type AND oldr.subtype=newr.subtype AND oldr.effective_from IS NOT DISTINCT FROM newr.effective_from;
UPDATE special_reverification_period_rules SET source_document_id='LMGR_AMD_2026_2_CET' WHERE source_document_id='LMGR_AMD_2026_2';
UPDATE extraction_provenance SET document_id='LMGR_AMD_2026_2_CET' WHERE document_id='LMGR_AMD_2026_2';
DELETE FROM regulatory_documents WHERE id='LMGR_AMD_2026_2';

INSERT INTO regulatory_source_audit_snapshots(id,primary_index_url,checked_on,official_last_updated_on,expected_entries,observed_entries,notes) VALUES
('AUDIT_DOCA_GENERAL_20260910','https://consumeraffairs.gov.in/pages/legal-metrology-act','2026-09-10','2026-08-29',18,18,'Official DoCA page lists 18 entries in the Legal Metrology (General) Rules source family. Phoenix canonical IDs were reconciled to that list.')
ON CONFLICT (id) DO UPDATE SET observed_entries=EXCLUDED.observed_entries,notes=EXCLUDED.notes;

-- 2) Normalize the general rule index, including current omission state after the 2026 Third Amendment.
INSERT INTO regulatory_provisions(id,document_id,provision_type,provision_number,parent_provision_id,title,current_status,effective_from,effective_until,source_section_id,source_locator,notes) VALUES
('PROV_RULE_1','LMGR2011','RULE','1',NULL,'Short title and commencement','ACTIVE','2011-04-01',NULL,NULL,'Rule 1',NULL),
('PROV_RULE_2','LMGR2011','RULE','2',NULL,'Definitions','ACTIVE','2011-04-01',NULL,NULL,'Rule 2',NULL),
('PROV_RULE_3','LMGR2011','RULE','3',NULL,'Reference standards','ACTIVE','2011-04-01',NULL,NULL,'Rule 3',NULL),
('PROV_RULE_4','LMGR2011','RULE','4',NULL,'Secondary standards','ACTIVE','2011-04-01',NULL,NULL,'Rule 4',NULL),
('PROV_RULE_5','LMGR2011','RULE','5',NULL,'Working standards','ACTIVE','2011-04-01',NULL,NULL,'Rule 5',NULL),
('PROV_RULE_6','LMGR2011','RULE','6',NULL,'Power to specify any other reference, secondary or working standard','ACTIVE','2011-04-01',NULL,NULL,'Rule 6',NULL),
('PROV_RULE_7','LMGR2011','RULE','7',NULL,'Reference standard balances','ACTIVE','2011-04-01',NULL,NULL,'Rule 7',NULL),
('PROV_RULE_8','LMGR2011','RULE','8',NULL,'Secondary standard balances','ACTIVE','2011-04-01',NULL,NULL,'Rule 8',NULL),
('PROV_RULE_9','LMGR2011','RULE','9',NULL,'Working standard balances','ACTIVE','2011-04-01',NULL,NULL,'Rule 9',NULL),
('PROV_RULE_10','LMGR2011','RULE','10',NULL,'Power to specify the standard equipment','ACTIVE','2011-04-01',NULL,NULL,'Rule 10',NULL),
('PROV_RULE_11','LMGR2011','RULE','11',NULL,'Weights','ACTIVE','2011-04-01',NULL,NULL,'Rule 11',NULL),
('PROV_RULE_12','LMGR2011','RULE','12',NULL,'Measures other than measuring instruments','ACTIVE','2011-04-01',NULL,NULL,'Rule 12',NULL),
('PROV_RULE_13','LMGR2011','RULE','13',NULL,'Weighing and measuring instruments','ACTIVE','2011-04-01',NULL,'SEC_LMGR_R13','Rule 13',NULL),
('PROV_RULE_14','LMGR2011','RULE','14',NULL,'Procedure for carrying out calibration of vehicle tanks, etc.','ACTIVE','2011-04-01',NULL,NULL,'Rule 14',NULL),
('PROV_RULE_15','LMGR2011','RULE','15',NULL,'Registration of importer','AMENDED','2011-04-01',NULL,NULL,'Rule 15',NULL),
('PROV_RULE_16','LMGR2011','RULE','16',NULL,'Conditions for manufacture of a weight or measure exclusively for export','OMITTED','2011-04-01','2026-03-11',NULL,'Rule 16','Omitted with effect from the 2026 Third Amendment.'),
('PROV_RULE_17','LMGR2011','RULE','17',NULL,'Prohibition on sale of non-standard weight or measure within the country','ACTIVE','2011-04-01',NULL,NULL,'Rule 17',NULL),
('PROV_RULE_18','LMGR2011','RULE','18',NULL,'Maintenance of record in relation to non-standard weight or measure','ACTIVE','2011-04-01',NULL,NULL,'Rule 18',NULL),
('PROV_RULE_19','LMGR2011','RULE','19',NULL,'Sample checking of weight and measure','AMENDED','2011-04-01',NULL,NULL,'Rule 19',NULL),
('PROV_RULE_20','LMGR2011','RULE','20',NULL,'Checking of non-standard weights and measures samples intended for export','AMENDED','2011-04-01',NULL,NULL,'Rule 20',NULL),
('PROV_RULE_21','LMGR2011','RULE','21',NULL,'Permission to get manufactured non-standard weight or measure for scientific investigation or research','OMITTED','2011-04-01','2026-03-11',NULL,'Rule 21','Omitted with effect from the 2026 Third Amendment.'),
('PROV_RULE_21A','LMGR_AMD_2012','RULE','21A',NULL,'Conditions for manufacture of a non-standard weight or measure exclusively for scientific investigation or research','OMITTED','2012-09-04','2026-03-11',NULL,'Rule 21A','Omitted with effect from the 2026 Third Amendment.'),
('PROV_RULE_22','LMGR2011','RULE','22',NULL,'Manner of disposal of goods seized','ACTIVE','2011-04-01',NULL,NULL,'Rule 22',NULL),
('PROV_RULE_23','LMGR2011','RULE','23',NULL,'Time within which unverified weight and measure is to be verified and stamped','AMENDED','2011-04-01',NULL,NULL,'Rule 23',NULL),
('PROV_RULE_24','LMGR2011','RULE','24',NULL,'Registers and reports maintained by persons referred to in section 17','ACTIVE','2011-04-01',NULL,NULL,'Rule 24',NULL),
('PROV_RULE_25','LMGR2011','RULE','25',NULL,'Scale of fee','ACTIVE','2011-04-01',NULL,NULL,'Rule 25',NULL),
('PROV_RULE_26','LMGR2011','RULE','26',NULL,'Use of regional languages','ACTIVE','2011-04-01',NULL,NULL,'Rule 26',NULL),
('PROV_RULE_27','LMGR2011','RULE','27',NULL,'Periodical verification of weights or measures','AMENDED','2011-04-01',NULL,'SEC_LMGR_R27','Rule 27',NULL),
('PROV_RULE_28','LMGR2011','RULE','28',NULL,'Qualifications of Legal Metrology Officer','ACTIVE','2011-04-01',NULL,NULL,'Rule 28',NULL),
('PROV_RULE_29','LMGR2011','RULE','29',NULL,'Nomination by company under section 49','AMENDED','2011-04-01',NULL,NULL,'Rule 29',NULL),
('PROV_RULE_30','LMGR2011','RULE','30',NULL,'Repeal and savings','ACTIVE','2011-04-01',NULL,NULL,'Rule 30',NULL)
ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title,current_status=EXCLUDED.current_status,effective_from=EXCLUDED.effective_from,effective_until=EXCLUDED.effective_until,source_section_id=EXCLUDED.source_section_id,source_locator=EXCLUDED.source_locator,notes=EXCLUDED.notes,updated_at=NOW();

-- Schedules X-XIII were missing from the 42-item instrument/standard catalogue because they are administrative forms/registers/fees/formats, not instrument families.
INSERT INTO regulatory_provisions(id,document_id,provision_type,provision_number,parent_provision_id,title,current_status,effective_from,effective_until,source_section_id,source_locator,notes) VALUES
('PROV_SCHED_I','LMGR2011','SCHEDULE','I',NULL,'First Schedule — Reference standards','ACTIVE','2011-04-01',NULL,NULL,'First Schedule',NULL),
('PROV_SCHED_II','LMGR2011','SCHEDULE','II',NULL,'Second Schedule — Secondary standards','ACTIVE','2011-04-01',NULL,NULL,'Second Schedule',NULL),
('PROV_SCHED_III','LMGR2011','SCHEDULE','III',NULL,'Third Schedule — Working standards','ACTIVE','2011-04-01',NULL,NULL,'Third Schedule',NULL),
('PROV_SCHED_IV','LMGR2011','SCHEDULE','IV',NULL,'Fourth Schedule — Standard balances','ACTIVE','2011-04-01',NULL,NULL,'Fourth Schedule',NULL),
('PROV_SCHED_V','LMGR2011','SCHEDULE','V',NULL,'Fifth Schedule — Weights and test weights','ACTIVE','2011-04-01',NULL,NULL,'Fifth Schedule',NULL),
('PROV_SCHED_VI','LMGR2011','SCHEDULE','VI',NULL,'Sixth Schedule — Measures','AMENDED','2011-04-01',NULL,NULL,'Sixth Schedule',NULL),
('PROV_SCHED_VII','LMGR2011','SCHEDULE','VII',NULL,'Seventh Schedule — Weighing instruments','AMENDED','2011-04-01',NULL,NULL,'Seventh Schedule',NULL),
('PROV_SCHED_VIII','LMGR2011','SCHEDULE','VIII',NULL,'Eighth Schedule — Measuring instruments','AMENDED','2011-04-01',NULL,NULL,'Eighth Schedule',NULL),
('PROV_SCHED_IX','LMGR2011','SCHEDULE','IX',NULL,'Ninth Schedule — Calibration procedures for tanks and capacity tables','ACTIVE','2011-04-01',NULL,NULL,'Ninth Schedule',NULL),
('PROV_SCHED_X','LMGR2011','SCHEDULE','X',NULL,'Tenth Schedule — Importer registration form','ACTIVE','2011-04-01',NULL,NULL,'Tenth Schedule',NULL),
('PROV_SCHED_XI','LMGR2011','SCHEDULE','XI',NULL,'Eleventh Schedule — Registers and reports for manufacturers, repairers and dealers','ACTIVE','2011-04-01',NULL,NULL,'Eleventh Schedule',NULL),
('PROV_SCHED_XII','LMGR2011','SCHEDULE','XII',NULL,'Twelfth Schedule — Scale of fee','ACTIVE','2011-04-01',NULL,NULL,'Twelfth Schedule',NULL),
('PROV_SCHED_XIII','LMGR2011','SCHEDULE','XIII',NULL,'Thirteenth Schedule — Company nomination format','AMENDED','2011-04-01',NULL,NULL,'Thirteenth Schedule',NULL)
ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title,current_status=EXCLUDED.current_status,updated_at=NOW();

-- 3) Amendment-level section map. raw_text is a conservative paraphrase; source_locator identifies the official legal location.
INSERT INTO regulatory_sections(id,document_id,schedule_no,heading,part,rule_number,table_number,clause_number,title,raw_text,source_locator,extraction_status) VALUES
('SEC_AMD_2012_RULES','LMGR_AMD_2012',NULL,NULL,NULL,NULL,NULL,NULL,'Rules 15,16,19,20,21A,23 — 2012 General Amendment','Changes notice/timing provisions, substitutes a fee rule for non-standard export samples, inserts Rule 21A and updates opportunity wording.','2012 Amendment > Rules 15, 16, 19, 20, 21A and 23','REVIEWED'),
('SEC_AMD_2016_ROAD_AUDIT','LMGR_AMD_2016_ROAD','Seventh Schedule','Heading F',NULL,NULL,NULL,NULL,'Road vehicles in motion / axle loads — 2016 road-vehicle in-motion amendment','Adds Heading F and the instrument specification for automatic road-vehicle in-motion and axle-load weighing.','2016 Amendment > Seventh Schedule > Heading F','REVIEWED'),
('SEC_AMD_2021_R27_AUDIT','LMGR_AMD_2021',NULL,NULL,NULL,'27',NULL,NULL,'Rule 27 — 2021 Rule 27 amendment','Changes first-verification location rules, adds internal-industry-use re-verification proviso and a uniform first-verification procedure.','2021 Amendment > Rule 27','REVIEWED'),
('SEC_AMD_2021_TAPES_AUDIT','LMGR_AMD_2021','Sixth Schedule',NULL,'Parts VI-VII',NULL,NULL,NULL,'Tape measures — 2021 tape-measure amendment','Adds 7.5 m and 10 m nominal lengths to the relevant fabric/plastic and steel tape provisions.','2021 Amendment > Sixth Schedule > Parts VI-VII','REVIEWED'),
('SEC_AMD_2022_R29_AUDIT','LMGR_AMD_2022',NULL,NULL,NULL,'29',NULL,NULL,'Rule 29 / Thirteenth Schedule — 2022 company nomination amendment','Allows responsible officers to be nominated for establishments, branches or units and updates the Thirteenth Schedule wording.','2022 Amendment > Rule 29 and Thirteenth Schedule','REVIEWED'),
('SEC_AMD_RADAR_2025_AUDIT','LMGR_AMD_2025_1_RADAR','Eighth Schedule',NULL,'Part X',NULL,NULL,NULL,'Radar equipment — 2025 radar equipment amendment','Adds Part X for microwave Doppler radar equipment used for road-vehicle speed measurement.','2025 Amendment > Eighth Schedule > Part X','REVIEWED'),
('SEC_AMD_GAS_2025_R27A_AUDIT','LMGR_AMD_2025_2_GAS',NULL,NULL,NULL,'27A',NULL,NULL,'Rule 27A — 2025 gas-meter special periods','Adds technology-specific special re-verification periods for specified gas-meter families.','2025 Second Amendment > Rule 27A','REVIEWED'),
('SEC_AMD_GAS_2025_PARTXI_AUDIT','LMGR_AMD_2025_2_GAS','Eighth Schedule',NULL,'Part XI',NULL,NULL,NULL,'Gas meters — 2025 gas-meter specification','Adds Eighth Schedule Part XI containing gas-meter metrological/technical requirements and test provisions.','2025 Second Amendment > Eighth Schedule > Part XI','STRUCTURED'),
('SEC_AMD_SPHYG_2025_AUDIT','LMGR_AMD_2025_3_SPHYG','Eighth Schedule',NULL,'Part VII-B',NULL,NULL,NULL,'Automated sphygmomanometers — 2025 sphygmomanometer amendment','Updates/substitutes the specification applicable to automated sphygmomanometers.','2025 Third Amendment > Eighth Schedule > Part VII-B','STRUCTURED'),
('SEC_AMD_MOISTURE_2025_AUDIT','LMGR_AMD_2025_4_MOISTURE','Eighth Schedule',NULL,'Part XII',NULL,NULL,NULL,'Moisture meters — 2025 moisture-meter amendment','Adds Part XII for moisture meters for cereal grains and oilseeds, including metrological, technical and audit-trail requirements.','2025 Fourth Amendment > Eighth Schedule > Part XII','STRUCTURED'),
('SEC_AMD_THERMO_2025_AUDIT','LMGR_AMD_2025_5_THERMO','Eighth Schedule',NULL,'Part VI-C',NULL,NULL,NULL,'Clinical thermometers — 2025 thermometer amendment','Updates complete-thermometer/probe definitions and specified Part VI-C test conditions/correction.','2025 Fifth Amendment > Eighth Schedule > Part VI > Part C','REVIEWED'),
('SEC_AMD_BREATH_2025_AUDIT','LMGR_AMD_2025_6_BREATH','Eighth Schedule',NULL,'Part XIII',NULL,NULL,NULL,'Evidential breath analyser — 2025 breath-analyser amendment','Adds Part XIII for evidential breath analysers, including minimum metrological specifications and verification guidance.','2025 Sixth Amendment > Eighth Schedule > Part XIII','STRUCTURED'),
('SEC_AMD_2025_7_R27_AUDIT','LMGR_AMD_2025_7',NULL,NULL,NULL,'27',NULL,NULL,'Rule 27(2)(a) — 2025 Seventh Amendment verification period','Sets a twenty-four-month re-verification period for the listed weights, measures and instruments.','2025 Seventh Amendment > Rule 27(2)(a)','REVIEWED'),
('SEC_AMD_SPHYG_2026_AUDIT','LMGR_AMD_2026_1','Eighth Schedule',NULL,'Part VII-A',NULL,NULL,NULL,'Non-invasive non-automated sphygmomanometers — 2026 sphygmomanometer amendment','Substitutes Part VII-A with detailed requirements and test procedures for non-invasive non-automated sphygmomanometers.','2026 Amendment > Eighth Schedule > Part VII-A','STRUCTURED'),
('SEC_AMD_CET_2026_AUDIT','LMGR_AMD_2026_2_CET','Eighth Schedule',NULL,'Part VI-D',NULL,NULL,NULL,'Continuous electrical thermometers — 2026 continuous electrical thermometer amendment','Adds Part VI-D for clinical electrical thermometers for continuous measurement.','2026 Second Amendment > Eighth Schedule > Part VI-D','STRUCTURED'),
('SEC_AMD_2026_3_OMISSIONS_AUDIT','LMGR_AMD_2026_3',NULL,NULL,NULL,NULL,NULL,NULL,'Rules 16, 21 and 21A — 2026 rule omissions','Omits Rules 16, 21 and 21A from the General Rules.','2026 Third Amendment > omission of Rules 16, 21 and 21A','REVIEWED'),
('SEC_AMD_2026_4_NAWI_AUDIT','LMGR_AMD_2026_4','Seventh Schedule','Heading A',NULL,NULL,NULL,NULL,'NAWI verification methodology — 2026 weighing methodology amendment','Updates affected weighing-instrument verification methodology, including conditions for reducing the standard-weight portion when prescribed repeatability criteria are met.','2026 Fourth Amendment > Seventh Schedule > weighing verification methodology','STRUCTURED'),
('SEC_AMD_2026_4_FEE_AUDIT','LMGR_AMD_2026_4','Twelfth Schedule',NULL,NULL,NULL,NULL,NULL,'Fee provision — 2026 fee amendment','Updates a related Twelfth Schedule fee provision. Exact official PDF binary/hash is still pending archival verification.','2026 Fourth Amendment > Twelfth Schedule','STRUCTURED')
ON CONFLICT (id) DO UPDATE SET document_id=EXCLUDED.document_id,schedule_no=EXCLUDED.schedule_no,heading=EXCLUDED.heading,part=EXCLUDED.part,rule_number=EXCLUDED.rule_number,table_number=EXCLUDED.table_number,clause_number=EXCLUDED.clause_number,title=EXCLUDED.title,raw_text=EXCLUDED.raw_text,source_locator=EXCLUDED.source_locator,extraction_status=EXCLUDED.extraction_status,updated_at=NOW();

INSERT INTO regulatory_change_events(id,amending_document_id,target_document_id,target_section_id,change_type,prior_text,new_text,effective_from,review_status,notes) VALUES
('CHG_2012_RULE15','LMGR_AMD_2012','LMGR2011',NULL,'REPLACE',NULL,NULL,'2012-09-04','REVIEWED','Rule 15 notice-period wording amended.'),
('CHG_2012_RULE16','LMGR_AMD_2012','LMGR2011',NULL,'REPLACE',NULL,NULL,'2012-09-04','REVIEWED','Rule 16 notice-period wording amended; Rule 16 was later omitted in 2026.'),
('CHG_2012_RULE19_20','LMGR_AMD_2012','LMGR2011',NULL,'REPLACE',NULL,NULL,'2012-09-04','REVIEWED','Rules 19 and 20 sample-verification timing wording amended.'),
('CHG_2012_RULE21A','LMGR_AMD_2012','LMGR2011',NULL,'ADD',NULL,NULL,'2012-09-04','REVIEWED','Rule 21A inserted for scientific investigation/research; later omitted in 2026.'),
('CHG_2012_RULE23','LMGR_AMD_2012','LMGR2011',NULL,'REPLACE',NULL,NULL,'2012-09-04','REVIEWED','Rule 23 opportunity wording amended.'),
('CHG_2016_ROAD','LMGR_AMD_2016_ROAD','LMGR2011','SEC_AMD_2016_ROAD_AUDIT','ADD',NULL,NULL,'2016-09-09','REVIEWED','Seventh Schedule Heading F added.'),
('CHG_2021_R27','LMGR_AMD_2021','LMGR2011','SEC_AMD_2021_R27_AUDIT','REPLACE',NULL,NULL,'2021-03-03','REVIEWED','Rule 27 first-verification/re-verification provisions updated.'),
('CHG_2021_TAPES','LMGR_AMD_2021','LMGR2011','SEC_AMD_2021_TAPES_AUDIT','REPLACE',NULL,NULL,'2021-03-03','REVIEWED','Sixth Schedule tape nominal-length provisions updated.'),
('CHG_2022_R29','LMGR_AMD_2022','LMGR2011','SEC_AMD_2022_R29_AUDIT','ADD',NULL,NULL,'2022-10-04','REVIEWED','Rule 29 proviso and Thirteenth Schedule wording updated.'),
('CHG_2025_RADAR','LMGR_AMD_2025_1_RADAR','LMGR2011','SEC_AMD_RADAR_2025_AUDIT','ADD',NULL,NULL,'2025-07-01','REVIEWED','Eighth Schedule Part X added.'),
('CHG_2025_GAS_R27A','LMGR_AMD_2025_2_GAS','LMGR2011','SEC_AMD_GAS_2025_R27A_AUDIT','ADD',NULL,NULL,'2025-09-01','REVIEWED','Rule 27A added.'),
('CHG_2025_GAS_XI','LMGR_AMD_2025_2_GAS','LMGR2011','SEC_AMD_GAS_2025_PARTXI_AUDIT','ADD',NULL,NULL,'2025-09-01','REVIEWED','Eighth Schedule Part XI added.'),
('CHG_2025_SPHYG','LMGR_AMD_2025_3_SPHYG','LMGR2011','SEC_AMD_SPHYG_2025_AUDIT','REPLACE',NULL,NULL,'2025-07-28','REVIEWED','Automated sphygmomanometer specification updated.'),
('CHG_2025_MOISTURE','LMGR_AMD_2025_4_MOISTURE','LMGR2011','SEC_AMD_MOISTURE_2025_AUDIT','ADD',NULL,NULL,'2026-01-01','REVIEWED','Eighth Schedule Part XII added.'),
('CHG_2025_THERMO','LMGR_AMD_2025_5_THERMO','LMGR2011','SEC_AMD_THERMO_2025_AUDIT','REPLACE',NULL,NULL,'2025-08-07','REVIEWED','Eighth Schedule Part VI-C requirements updated.'),
('CHG_2025_BREATH','LMGR_AMD_2025_6_BREATH','LMGR2011','SEC_AMD_BREATH_2025_AUDIT','ADD',NULL,NULL,'2026-04-01','REVIEWED','Eighth Schedule Part XIII added.'),
('CHG_2025_7_R27','LMGR_AMD_2025_7','LMGR2011','SEC_AMD_2025_7_R27_AUDIT','REPLACE',NULL,NULL,'2025-12-18','REVIEWED','Rule 27(2)(a) verification period updated.'),
('CHG_2026_SPHYG','LMGR_AMD_2026_1','LMGR2011','SEC_AMD_SPHYG_2026_AUDIT','REPLACE',NULL,NULL,'2026-01-07','REVIEWED','Eighth Schedule Part VII-A substituted.'),
('CHG_2026_CET','LMGR_AMD_2026_2_CET','LMGR2011','SEC_AMD_CET_2026_AUDIT','ADD',NULL,NULL,'2026-02-11','REVIEWED','Eighth Schedule Part VI-D added.'),
('CHG_2026_OMIT_R16','LMGR_AMD_2026_3','LMGR2011','SEC_AMD_2026_3_OMISSIONS_AUDIT','DELETE',NULL,NULL,'2026-03-12','REVIEWED','Rule 16 omitted.'),
('CHG_2026_OMIT_R21','LMGR_AMD_2026_3','LMGR2011','SEC_AMD_2026_3_OMISSIONS_AUDIT','DELETE',NULL,NULL,'2026-03-12','REVIEWED','Rule 21 omitted.'),
('CHG_2026_OMIT_R21A','LMGR_AMD_2026_3','LMGR2011','SEC_AMD_2026_3_OMISSIONS_AUDIT','DELETE',NULL,NULL,'2026-03-12','REVIEWED','Rule 21A omitted.'),
('CHG_2026_4_NAWI','LMGR_AMD_2026_4','LMGR2011','SEC_AMD_2026_4_NAWI_AUDIT','REPLACE',NULL,NULL,'2026-07-03','EXTRACTED','Affected weighing-instrument verification methodology updated; keep automatic evaluator activation gated until exact official text is independently archived/checked.'),
('CHG_2026_4_FEE','LMGR_AMD_2026_4','LMGR2011','SEC_AMD_2026_4_FEE_AUDIT','REPLACE',NULL,NULL,'2026-07-03','EXTRACTED','Related Twelfth Schedule fee provision updated; exact official PDF binary/hash still pending archival verification.')
ON CONFLICT (id) DO UPDATE SET target_section_id=EXCLUDED.target_section_id,effective_from=EXCLUDED.effective_from,review_status=EXCLUDED.review_status,notes=EXCLUDED.notes;

INSERT INTO regulatory_source_gaps(id,document_id,gap_type,description,severity,blocks_activation,resolved,resolution_notes) VALUES
('GAP_LMGR2011_CORR_TEXT','LMGR2011_CORR','CORRIGENDUM_PENDING','The official index lists a 2011 General Rules corrigendum, but its exact corrected text and notification metadata have not yet been independently captured in this package.','BLOCKING',TRUE,FALSE,NULL),
('GAP_LMGR2011_CORR_HASH','LMGR2011_CORR','SOURCE_HASH_MISSING','A local/verified SHA-256 of the official 2011 corrigendum PDF is not stored.','HIGH',TRUE,FALSE,NULL),
('GAP_GAS_CORR_TEXT','LMGR_AMD_2025_2_GAS_CORR','CORRIGENDUM_PENDING','The official index lists a gas-meter corrigendum. Its exact legal delta must be source-verified before automatic gas-meter evaluation can be activated.','BLOCKING',TRUE,FALSE,NULL),
('GAP_GAS_CORR_HASH','LMGR_AMD_2025_2_GAS_CORR','SOURCE_HASH_MISSING','A local/verified SHA-256 of the official gas-meter corrigendum PDF is not stored.','HIGH',TRUE,FALSE,NULL),
('GAP_2026_4_HASH','LMGR_AMD_2026_4','SOURCE_HASH_MISSING','The Fourth Amendment 2026 is indexed and its high-level effect is mapped, but the official PDF binary/hash has not been archived into this regulatory package.','MEDIUM',FALSE,FALSE,NULL),
('GAP_PRINCIPAL_CLAUSE_DEPTH','LMGR2011','STRUCTURING_PARTIAL','The complete paragraph/sub-paragraph text of every schedule is not stored verbatim. Phoenix stores the rule/schedule index and structured instrument requirements/tests/numeric criteria instead.','MEDIUM',FALSE,FALSE,NULL)
ON CONFLICT (id) DO UPDATE SET description=EXCLUDED.description,severity=EXCLUDED.severity,blocks_activation=EXCLUDED.blocks_activation,resolved=EXCLUDED.resolved,resolution_notes=EXCLUDED.resolution_notes,updated_at=NOW();

UPDATE rule_pack_coverage rpc SET server_evaluator_ready=FALSE, notes=COALESCE(rpc.notes,'') || ' Automatic evaluator remains gated pending source-verified gas-meter corrigendum.' WHERE rpc.rule_pack_id IN (SELECT rp.id FROM rule_packs rp JOIN instrument_types it ON it.id=rp.instrument_type_id WHERE it.code='GAS_METERS');
UPDATE rule_packs rp SET requires_authority_review=TRUE WHERE rp.instrument_type_id IN (SELECT id FROM instrument_types WHERE code='GAS_METERS');

INSERT INTO extraction_provenance(id,entity_table,entity_id,document_id,source_locator,extraction_method,checked_against_source,checked_at,notes) VALUES
('PROV_SEC_AMD_2012_RULES','regulatory_sections','SEC_AMD_2012_RULES','LMGR_AMD_2012','2012 Amendment > Rules 15, 16, 19, 20, 21A and 23','MANUAL_STRUCTURING',FALSE,NULL,'Mapped from official index plus archival/secondary text; exact official source artifact should still be archived.'),
('PROV_SEC_AMD_2016_ROAD_AUDIT','regulatory_sections','SEC_AMD_2016_ROAD_AUDIT','LMGR_AMD_2016_ROAD','2016 Amendment > Seventh Schedule > Heading F','MANUAL_STRUCTURING',FALSE,NULL,'Mapped from official index plus archival/secondary text; exact official source artifact should still be archived.'),
('PROV_SEC_AMD_2021_R27_AUDIT','regulatory_sections','SEC_AMD_2021_R27_AUDIT','LMGR_AMD_2021','2021 Amendment > Rule 27','MANUAL_STRUCTURING',TRUE,NOW(),'Cross-checked against retrievable official Department of Consumer Affairs source.'),
('PROV_SEC_AMD_2021_TAPES_AUDIT','regulatory_sections','SEC_AMD_2021_TAPES_AUDIT','LMGR_AMD_2021','2021 Amendment > Sixth Schedule > Parts VI-VII','MANUAL_STRUCTURING',TRUE,NOW(),'Cross-checked against retrievable official Department of Consumer Affairs source.'),
('PROV_SEC_AMD_2022_R29_AUDIT','regulatory_sections','SEC_AMD_2022_R29_AUDIT','LMGR_AMD_2022','2022 Amendment > Rule 29 and Thirteenth Schedule','MANUAL_STRUCTURING',TRUE,NOW(),'Cross-checked against retrievable official Department of Consumer Affairs source.'),
('PROV_SEC_AMD_RADAR_2025_AUDIT','regulatory_sections','SEC_AMD_RADAR_2025_AUDIT','LMGR_AMD_2025_1_RADAR','2025 Amendment > Eighth Schedule > Part X','MANUAL_STRUCTURING',TRUE,NOW(),'Cross-checked against retrievable official Department of Consumer Affairs source.'),
('PROV_SEC_AMD_GAS_2025_R27A_AUDIT','regulatory_sections','SEC_AMD_GAS_2025_R27A_AUDIT','LMGR_AMD_2025_2_GAS','2025 Second Amendment > Rule 27A','MANUAL_STRUCTURING',TRUE,NOW(),'Cross-checked against retrievable official Department of Consumer Affairs source.'),
('PROV_SEC_AMD_GAS_2025_PARTXI_AUDIT','regulatory_sections','SEC_AMD_GAS_2025_PARTXI_AUDIT','LMGR_AMD_2025_2_GAS','2025 Second Amendment > Eighth Schedule > Part XI','MANUAL_STRUCTURING',TRUE,NOW(),'Cross-checked against retrievable official Department of Consumer Affairs source.'),
('PROV_SEC_AMD_SPHYG_2025_AUDIT','regulatory_sections','SEC_AMD_SPHYG_2025_AUDIT','LMGR_AMD_2025_3_SPHYG','2025 Third Amendment > Eighth Schedule > Part VII-B','MANUAL_STRUCTURING',TRUE,NOW(),'Cross-checked against retrievable official Department of Consumer Affairs source.'),
('PROV_SEC_AMD_MOISTURE_2025_AUDIT','regulatory_sections','SEC_AMD_MOISTURE_2025_AUDIT','LMGR_AMD_2025_4_MOISTURE','2025 Fourth Amendment > Eighth Schedule > Part XII','MANUAL_STRUCTURING',TRUE,NOW(),'Cross-checked against retrievable official Department of Consumer Affairs source.'),
('PROV_SEC_AMD_THERMO_2025_AUDIT','regulatory_sections','SEC_AMD_THERMO_2025_AUDIT','LMGR_AMD_2025_5_THERMO','2025 Fifth Amendment > Eighth Schedule > Part VI > Part C','MANUAL_STRUCTURING',TRUE,NOW(),'Cross-checked against retrievable official Department of Consumer Affairs source.'),
('PROV_SEC_AMD_BREATH_2025_AUDIT','regulatory_sections','SEC_AMD_BREATH_2025_AUDIT','LMGR_AMD_2025_6_BREATH','2025 Sixth Amendment > Eighth Schedule > Part XIII','MANUAL_STRUCTURING',TRUE,NOW(),'Cross-checked against retrievable official Department of Consumer Affairs source.'),
('PROV_SEC_AMD_2025_7_R27_AUDIT','regulatory_sections','SEC_AMD_2025_7_R27_AUDIT','LMGR_AMD_2025_7','2025 Seventh Amendment > Rule 27(2)(a)','MANUAL_STRUCTURING',TRUE,NOW(),'Cross-checked against retrievable official Department of Consumer Affairs source.'),
('PROV_SEC_AMD_SPHYG_2026_AUDIT','regulatory_sections','SEC_AMD_SPHYG_2026_AUDIT','LMGR_AMD_2026_1','2026 Amendment > Eighth Schedule > Part VII-A','MANUAL_STRUCTURING',TRUE,NOW(),'Cross-checked against retrievable official Department of Consumer Affairs source.'),
('PROV_SEC_AMD_CET_2026_AUDIT','regulatory_sections','SEC_AMD_CET_2026_AUDIT','LMGR_AMD_2026_2_CET','2026 Second Amendment > Eighth Schedule > Part VI-D','MANUAL_STRUCTURING',TRUE,NOW(),'Cross-checked against retrievable official Department of Consumer Affairs source.'),
('PROV_SEC_AMD_2026_3_OMISSIONS_AUDIT','regulatory_sections','SEC_AMD_2026_3_OMISSIONS_AUDIT','LMGR_AMD_2026_3','2026 Third Amendment > omission of Rules 16, 21 and 21A','MANUAL_STRUCTURING',TRUE,NOW(),'Cross-checked against retrievable official Department of Consumer Affairs source.'),
('PROV_SEC_AMD_2026_4_NAWI_AUDIT','regulatory_sections','SEC_AMD_2026_4_NAWI_AUDIT','LMGR_AMD_2026_4','2026 Fourth Amendment > Seventh Schedule > weighing verification methodology','MANUAL_STRUCTURING',FALSE,NULL,'Mapped from official index plus archival/secondary text; exact official source artifact should still be archived.'),
('PROV_SEC_AMD_2026_4_FEE_AUDIT','regulatory_sections','SEC_AMD_2026_4_FEE_AUDIT','LMGR_AMD_2026_4','2026 Fourth Amendment > Twelfth Schedule','MANUAL_STRUCTURING',FALSE,NULL,'Mapped from official index plus archival/secondary text; exact official source artifact should still be archived.')
ON CONFLICT (id) DO UPDATE SET checked_against_source=EXCLUDED.checked_against_source,checked_at=EXCLUDED.checked_at,notes=EXCLUDED.notes;

-- This seed intentionally leaves non-General-Rules regulatory documents alone; the canonical family below is the official 18-entry General Rules index.
UPDATE regulatory_documents SET notes=COALESCE(notes,'') WHERE id IN ('LMGR2011','LMGR2011_CORR','LMGR_AMD_2012','LMGR_AMD_2016_ROAD','LMGR_AMD_2021','LMGR_AMD_2022','LMGR_AMD_2025_1_RADAR','LMGR_AMD_2025_2_GAS','LMGR_AMD_2025_2_GAS_CORR','LMGR_AMD_2025_3_SPHYG','LMGR_AMD_2025_4_MOISTURE','LMGR_AMD_2025_5_THERMO','LMGR_AMD_2025_6_BREATH','LMGR_AMD_2025_7','LMGR_AMD_2026_1','LMGR_AMD_2026_2_CET','LMGR_AMD_2026_3','LMGR_AMD_2026_4');

COMMIT;
