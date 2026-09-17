BEGIN;

INSERT INTO regulatory_documents
(id,title,authority,document_type,notification_number,publication_date,effective_from,source_url,status,notes)
VALUES
('LMGR2011','Legal Metrology (General) Rules, 2011','Department of Consumer Affairs, Government of India','PRINCIPAL_RULES','G.S.R. 71(E)','2011-02-07','2011-04-01','https://consumeraffairs.gov.in/pages/legal-metrology-act','STRUCTURED','Principal source for the base schedule catalogue. Exact consolidated effect must be read with corrigenda and amendments.'),
('LMGR2011_CORR','Corrigendum — Legal Metrology (General) Rules, 2011','Department of Consumer Affairs, Government of India','CORRIGENDUM',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Indexed from the official Legal Metrology Act & Rules page; detailed extraction pending.'),
('LMGR_AMD_2012','Legal Metrology (General) Amendment Rules, 2012','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.'),
('LMGR_AMD_2016_ROAD','Legal Metrology (General Rule) Amendment Rules, 2016 — automatic instruments for weighing road vehicles in motion and measuring axle loads','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.'),
('LMGR_AMD_2025_3','Legal Metrology (General) Third Amendment Rules, 2025 — sphygmomanometer','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.'),
('LMGR_AMD_2025_4','Legal Metrology (General) Fourth Amendment Rules, 2025 — moisture meters','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.'),
('LMGR_AMD_2025_5','Legal Metrology (General) Fifth Amendment Rules, 2025 — thermometers','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.'),
('LMGR_AMD_2025_6','Legal Metrology (General) Sixth Amendment Rules, 2025 — breath analyser','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.'),
('LMGR_AMD_2025_7','Legal Metrology (General) Seventh Amendment Rules, 2025','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 905(E)','2025-12-18','2025-12-18','https://consumeraffairs.gov.in/public/upload/files/2025.12.18%20Gen%20Rules%207th%20Amendment%202%20yr%20verification%20period_1766504014.pdf','STRUCTURED','Rule 27(2)(a) re-verification period amendment.'),
('LMGR_AMD_2026_1','Legal Metrology (General) Amendment Rules, 2026','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 10(E)','2026-01-07','2026-01-07','https://consumeraffairs.gov.in/public/upload/files/LM_General_Rule_Amendment_2026_1768192818.pdf','INDEXED','Official 2026 amendment; detailed section extraction pending.'),
('LMGR_AMD_2026_2','Legal Metrology (General) Second Amendment Rules, 2026 — Continuous Electrical Thermometer','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.'),
('LMGR_AMD_2026_3','Legal Metrology (General) Third Amendment Rules, 2026','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.'),
('LMGR_AMD_2026_4','Legal Metrology (General) Fourth Amendment Rules, 2026','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO regulatory_sections
(id,document_id,schedule_no,heading,part,rule_number,table_number,title,source_locator,extraction_status)
VALUES
('SEC_LMGR_R13','LMGR2011',NULL,NULL,NULL,'13',NULL,'Weighing and measuring instruments','Rule 13','REVIEWED'),
('SEC_LMGR_R27','LMGR2011',NULL,NULL,NULL,'27',NULL,'Periodical verification of weights or measures','Rule 27','STRUCTURED'),
('SEC_LMGR_7A_T17','LMGR2011','Seventh Schedule','Heading A','Part II',NULL,'17','Classification of non-automatic weighing instruments','Seventh Schedule > Heading A > Part II > Table 17','REVIEWED'),
('SEC_LMGR_7A_T20','LMGR2011','Seventh Schedule','Heading A','Part II',NULL,'20','Maximum permissible errors on verification/re-verification','Seventh Schedule > Heading A > Part II > Table 20','REVIEWED'),
('SEC_LMGR_2025_7_R27','LMGR_AMD_2025_7',NULL,NULL,NULL,'27',NULL,'Substitution of Rule 27(2)(a)','Rule 2 of Seventh Amendment Rules, 2025','REVIEWED')
ON CONFLICT (id) DO NOTHING;

COMMIT;
