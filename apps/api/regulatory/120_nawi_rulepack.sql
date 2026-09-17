SET LOCAL search_path TO regulatory, public;

INSERT INTO parameter_definitions
(id,instrument_type_id,code,label,data_type,canonical_unit,required,sequence_no,enum_values_json,validation_json,source_section_id)
VALUES
('PAR_NAWI_MAX','TYPE_NAWI','MAX_CAPACITY','Maximum capacity (Max)','NUMBER','kg',TRUE,10,NULL,'{"gt":0}'::jsonb,'SEC_LMGR_7A_T17'),
('PAR_NAWI_MIN','TYPE_NAWI','MIN_CAPACITY','Minimum capacity (Min)','NUMBER','kg',TRUE,20,NULL,'{"gte":0}'::jsonb,'SEC_LMGR_7A_T17'),
('PAR_NAWI_E','TYPE_NAWI','VERIFICATION_SCALE_INTERVAL','Verification scale interval (e)','NUMBER','kg',TRUE,30,NULL,'{"gt":0}'::jsonb,'SEC_LMGR_7A_T17'),
('PAR_NAWI_D','TYPE_NAWI','SCALE_INTERVAL','Actual scale interval (d)','NUMBER','kg',TRUE,40,NULL,'{"gt":0}'::jsonb,'SEC_LMGR_7A_T17'),
('PAR_NAWI_CLASS','TYPE_NAWI','ACCURACY_CLASS','Accuracy class','ENUM',NULL,TRUE,50,'["I","II","III","IV"]'::jsonb,'{}'::jsonb,'SEC_LMGR_7A_T17')
ON CONFLICT (id) DO NOTHING;

INSERT INTO rule_packs
(id,instrument_type_id,code,version,name,legal_status,status,effective_from,notes)
VALUES
('RP_NAWI_2026_09','TYPE_NAWI','LMGR2011_NAWI','2026.09.08','NAWI — Legal Metrology General Rules source-derived profile','SOURCE_DERIVED','REVIEWED','2026-09-08','Table 17 classification and Table 20 verification/re-verification MPE bands are structured. Does not claim to replace the complete statutory physical verification procedure.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO rule_pack_sources (rule_pack_id,document_id,source_section_id,source_role) VALUES
('RP_NAWI_2026_09','LMGR2011','SEC_LMGR_7A_T17','PRIMARY'),
('RP_NAWI_2026_09','LMGR2011','SEC_LMGR_7A_T20','PRIMARY'),
('RP_NAWI_2026_09','LMGR2011','SEC_LMGR_R27','REFERENCE'),
('RP_NAWI_2026_09','LMGR_AMD_2025_7','SEC_LMGR_2025_7_R27','AMENDMENT')
ON CONFLICT DO NOTHING;

INSERT INTO regulatory_requirements
(id,rule_pack_id,code,requirement_type,title,requirement_text,mandatory,evaluation_mode,sequence_no,source_section_id)
VALUES
('REQ_NAWI_ID','RP_NAWI_2026_09','IDENTITY','IDENTITY','Instrument identity','Confirm that the inspected instrument corresponds to the registered instrument and its recorded identity/markings.',TRUE,'OFFICER_OBSERVED',10,'SEC_LMGR_R13'),
('REQ_NAWI_MARK','RP_NAWI_2026_09','MARKINGS','MARKING','Required markings','Record the result of the applicable markings/visual checks from the governing specification.',TRUE,'OFFICER_OBSERVED',20,'SEC_LMGR_R13'),
('REQ_NAWI_MPE','RP_NAWI_2026_09','MPE','METROLOGICAL','Maximum permissible error','Measurement error evaluation is resolved from Table 20 using accuracy class and load expressed in verification scale intervals e.',TRUE,'SERVER_CALCULATED',30,'SEC_LMGR_7A_T20')
ON CONFLICT (id) DO NOTHING;

INSERT INTO test_definitions
(id,rule_pack_id,code,name,test_type,sequence_no,required,performed_by,evaluation_mode,instructions,source_section_id)
VALUES
('TEST_NAWI_ID','RP_NAWI_2026_09','IDENTITY','Identity and markings','CHECKLIST',10,TRUE,'OFFICER','OFFICER_OBSERVED','Record identity and applicable marking checks.','SEC_LMGR_R13'),
('TEST_NAWI_SEAL','RP_NAWI_2026_09','SEAL','Seal / stamping condition','CHECKLIST',20,TRUE,'OFFICER','OFFICER_OBSERVED','Record physical seal/stamping condition.','SEC_LMGR_R13'),
('TEST_NAWI_VISUAL','RP_NAWI_2026_09','VISUAL','Visual inspection','CHECKLIST',30,TRUE,'OFFICER','OFFICER_OBSERVED','Record applicable physical/visual verification observations.','SEC_LMGR_R13'),
('TEST_NAWI_REPEAT','RP_NAWI_2026_09','REPEATABILITY','Repeatability','REPEATABILITY',40,TRUE,'OFFICER','OFFICER_OBSERVED','Officer records the result of the physical repeatability test.','SEC_LMGR_R13'),
('TEST_NAWI_ECC','RP_NAWI_2026_09','ECCENTRIC','Eccentric loading','ECCENTRICITY',50,TRUE,'OFFICER','OFFICER_OBSERVED','Officer records the result of the physical eccentric loading test.','SEC_LMGR_R13'),
('TEST_NAWI_DISC','RP_NAWI_2026_09','DISCRIMINATION','Discrimination / sensitivity','DISCRIMINATION',60,TRUE,'OFFICER','OFFICER_OBSERVED','Officer records the physical test result.','SEC_LMGR_R13'),
('TEST_NAWI_ACC','RP_NAWI_2026_09','INDICATION_ERROR','Indication error / MPE evaluation','MEASUREMENT',70,TRUE,'OFFICER_AND_SYSTEM','SERVER_CALCULATED','Officer enters reference load and observed indication; Phoenix resolves MPE server-side.','SEC_LMGR_7A_T20')
ON CONFLICT (id) DO NOTHING;

INSERT INTO test_input_definitions
(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
VALUES
('IN_NAWI_LOAD','TEST_NAWI_ACC','REFERENCE_LOAD','Reference load','NUMBER','kg',TRUE,10,'{"gt":0}'::jsonb),
('IN_NAWI_OBS','TEST_NAWI_ACC','OBSERVED_INDICATION','Observed indication','NUMBER','kg',TRUE,20,'{}'::jsonb)
ON CONFLICT (id) DO NOTHING;
