BEGIN;

-- Complete General Rules source registry as listed by the Department of Consumer Affairs
-- on the Legal Metrology Act & Rules page (checked 2026-09-09).
INSERT INTO regulatory_documents
(id,title,authority,document_type,notification_number,publication_date,effective_from,source_url,status,notes)
VALUES
('LMGR_AMD_2021','Legal Metrology (General) (Amendment) Rules, 2021','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 149(E)','2021-03-03','2021-03-03','https://consumeraffairs.gov.in/public/upload/files/LM_General_Amendment_Rules2021_1732709906.pdf','REVIEWED','Updates Rule 27 verification location/periodical verification provisions and selected schedule provisions.'),
('LMGR_AMD_2022','Legal Metrology (General) Amendment Rules, 2022','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 763(E)','2022-10-04','2022-10-04','https://consumeraffairs.gov.in/public/upload/files/239353_1732709948.pdf','REVIEWED','Amends Rule 29 and Thirteenth Schedule; does not introduce an instrument test specification.'),
('LMGR_AMD_2025_1_RADAR','Legal Metrology (General) Amendment Rules, 2025 — Radar Equipment for Measuring Speed of Vehicles','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,'2025-04-17','2025-07-01','https://consumeraffairs.gov.in/public/upload/files/Radar%20Equipment%20Gen%20Rules%20Amendment_1744970258.pdf','REVIEWED','Adds Eighth Schedule Part X for radar speed measurement equipment.'),
('LMGR_AMD_2025_2_GAS','Legal Metrology (General) Second Amendment Rules, 2025 — Gas Meters','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,'2025-04-21',NULL,'https://consumeraffairs.gov.in/public/upload/files/2025.4.21%20Gas%20Meter%20General%20Rules_1746001659.pdf','REVIEWED','Adds gas-meter metrological and technical requirements and model-approval/verification tests.'),
('LMGR_AMD_2025_2_GAS_CORR','Corrigendum — Legal Metrology (General) Second Amendment Rules, 2025 — Gas Meters','Department of Consumer Affairs, Government of India','CORRIGENDUM',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Gas-meter corrigendum listed on official source page; exact changed text must be applied before activation.'),
('LMGR_AMD_2025_3_SPHYG','Legal Metrology (General) Third Amendment Rules, 2025 — Sphygmomanometer','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','REVIEWED','Updates arterial blood pressure measuring instrument specification.'),
('LMGR_AMD_2025_4_MOISTURE','Legal Metrology (General) Fourth Amendment Rules, 2025 — Moisture Meters','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 525(E)','2025-08-04','2026-01-01','https://consumeraffairs.gov.in/public/upload/files/Gen%20Rule-%20Moisture%20Meters_1755669735.pdf','REVIEWED','Adds Eighth Schedule Part XII for moisture meters for cereal grains and oilseeds.'),
('LMGR_AMD_2025_5_THERMO','Legal Metrology (General) Fifth Amendment Rules, 2025 — Thermometers','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/public/upload/files/Gen%20Rules%205th%20Amendment%20Thermometers_1756975842.pdf','REVIEWED','Updates thermometer requirements.'),
('LMGR_AMD_2025_6_BREATH','Legal Metrology (General) Sixth Amendment Rules, 2025 — Evidential Breath Analyser','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,'2026-04-01','https://consumeraffairs.gov.in/public/upload/files/Gen%20Rules%206th%20Amendment%20Breath%20Analyser_1764862018.pdf','REVIEWED','Adds Eighth Schedule Part XIII for evidential breath analysers.'),
('LMGR_AMD_2026_2_CET','Legal Metrology (General) Second Amendment Rules, 2026 — Continuous Electrical Thermometer','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,'2026-02-11',NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','REVIEWED','Adds clinical electrical thermometers for continuous measurement under Eighth Schedule Part VI.'),
('LMGR_AMD_2026_3','Legal Metrology (General) Third Amendment Rules, 2026','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,'2026-03-12','2026-03-12','https://consumeraffairs.gov.in/pages/legal-metrology-act','REVIEWED','Omits selected general rules; retained for consolidated-effect tracking.'),
('LMGR_AMD_2026_4','Legal Metrology (General) Fourth Amendment Rules, 2026','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,'2026-07-03',NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','REVIEWED','Updates weighing-instrument verification methodology and related provisions; retained as an amendment source for affected rule packs.')
ON CONFLICT (id) DO UPDATE SET
  title=EXCLUDED.title,
  authority=EXCLUDED.authority,
  document_type=EXCLUDED.document_type,
  notification_number=COALESCE(EXCLUDED.notification_number, regulatory_documents.notification_number),
  publication_date=COALESCE(EXCLUDED.publication_date, regulatory_documents.publication_date),
  effective_from=COALESCE(EXCLUDED.effective_from, regulatory_documents.effective_from),
  source_url=EXCLUDED.source_url,
  status=EXCLUDED.status,
  notes=EXCLUDED.notes,
  updated_at=NOW();

-- Normalize older placeholder IDs to reviewed/indexed source rows instead of treating them as separate legal instruments.
UPDATE regulatory_documents SET status='REVIEWED', notes='Superseded placeholder source identifier; use LMGR_AMD_2025_3_SPHYG for new mappings.' WHERE id='LMGR_AMD_2025_3';
UPDATE regulatory_documents SET status='REVIEWED', notes='Superseded placeholder source identifier; use LMGR_AMD_2025_4_MOISTURE for new mappings.' WHERE id='LMGR_AMD_2025_4';
UPDATE regulatory_documents SET status='REVIEWED', notes='Superseded placeholder source identifier; use LMGR_AMD_2025_5_THERMO for new mappings.' WHERE id='LMGR_AMD_2025_5';
UPDATE regulatory_documents SET status='REVIEWED', notes='Superseded placeholder source identifier; use LMGR_AMD_2025_6_BREATH for new mappings.' WHERE id='LMGR_AMD_2025_6';
UPDATE regulatory_documents SET status='REVIEWED', notes='Superseded placeholder source identifier; use LMGR_AMD_2026_2_CET for new mappings.' WHERE id='LMGR_AMD_2026_2';

-- Normalize the principal 2026 amendment to the currently retrievable official PDF endpoint.
UPDATE regulatory_documents SET
  source_url='https://consumeraffairs.gov.in/public/upload/files/LM_General_Rule_Amendment_2026_1768192719.pdf',
  status='REVIEWED', updated_at=NOW()
WHERE id='LMGR_AMD_2026_1';

COMMIT;
