SET LOCAL search_path TO regulatory, public;

-- Additive reconciliation seed for upgrades from earlier Meterix/Phoenix local databases.
-- Historical numbered seeds remain immutable. This seed converges the active NAWI runtime
-- profile to the V1.6 definition without deleting user/application/certificate data.

INSERT INTO parameter_definitions
(id,instrument_type_id,code,label,data_type,canonical_unit,required,sequence_no,enum_values_json,validation_json,source_section_id)
VALUES
('PAR_NAWI_MAX','TYPE_NAWI','MAX_CAPACITY','Maximum capacity (Max)','NUMBER','kg',TRUE,10,NULL,'{"gt":0}'::jsonb,'SEC_LMGR_7A_T17'),
('PAR_NAWI_MIN','TYPE_NAWI','MIN_CAPACITY','Minimum capacity (Min)','NUMBER','kg',TRUE,20,NULL,'{"gte":0}'::jsonb,'SEC_LMGR_7A_T17'),
('PAR_NAWI_E','TYPE_NAWI','VERIFICATION_SCALE_INTERVAL','Verification scale interval (e)','NUMBER','kg',TRUE,30,NULL,'{"gt":0}'::jsonb,'SEC_LMGR_7A_T17'),
('PAR_NAWI_D','TYPE_NAWI','SCALE_INTERVAL','Actual scale interval (d)','NUMBER','kg',TRUE,40,NULL,'{"gt":0}'::jsonb,'SEC_LMGR_7A_T17'),
('PAR_NAWI_CLASS','TYPE_NAWI','ACCURACY_CLASS','Accuracy class','ENUM',NULL,TRUE,50,'["I","II","III","IV"]'::jsonb,'{}'::jsonb,'SEC_LMGR_7A_T17')
ON CONFLICT (id) DO UPDATE SET
  instrument_type_id=EXCLUDED.instrument_type_id, code=EXCLUDED.code, label=EXCLUDED.label,
  data_type=EXCLUDED.data_type, canonical_unit=EXCLUDED.canonical_unit, required=EXCLUDED.required,
  sequence_no=EXCLUDED.sequence_no, enum_values_json=EXCLUDED.enum_values_json,
  validation_json=EXCLUDED.validation_json, source_section_id=EXCLUDED.source_section_id;

INSERT INTO rule_packs
(id,instrument_type_id,code,version,name,legal_status,status,effective_from,notes)
VALUES
('RP_NAWI_2026_09','TYPE_NAWI','LMGR2011_NAWI','2026.09.08','NAWI — Legal Metrology General Rules source-derived profile','SOURCE_DERIVED','ACTIVE','2026-09-08','Table 17 classification and Table 20 verification/re-verification MPE bands are structured. ACTIVE inside the Phoenix SIH prototype only; source-derived and not authority-approved. Does not replace statutory physical verification by authorized personnel.')
ON CONFLICT (id) DO UPDATE SET
  instrument_type_id=EXCLUDED.instrument_type_id, code=EXCLUDED.code, version=EXCLUDED.version,
  name=EXCLUDED.name, legal_status=EXCLUDED.legal_status, status=EXCLUDED.status,
  effective_from=EXCLUDED.effective_from, notes=EXCLUDED.notes;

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
ON CONFLICT (id) DO UPDATE SET
  rule_pack_id=EXCLUDED.rule_pack_id, code=EXCLUDED.code, requirement_type=EXCLUDED.requirement_type,
  title=EXCLUDED.title, requirement_text=EXCLUDED.requirement_text, mandatory=EXCLUDED.mandatory,
  evaluation_mode=EXCLUDED.evaluation_mode, sequence_no=EXCLUDED.sequence_no,
  source_section_id=EXCLUDED.source_section_id;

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
ON CONFLICT (id) DO UPDATE SET
  rule_pack_id=EXCLUDED.rule_pack_id, code=EXCLUDED.code, name=EXCLUDED.name,
  test_type=EXCLUDED.test_type, sequence_no=EXCLUDED.sequence_no, required=EXCLUDED.required,
  performed_by=EXCLUDED.performed_by, evaluation_mode=EXCLUDED.evaluation_mode,
  instructions=EXCLUDED.instructions, source_section_id=EXCLUDED.source_section_id;

INSERT INTO test_input_definitions
(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
VALUES
('IN_NAWI_LOAD','TEST_NAWI_ACC','REFERENCE_LOAD','Reference load','NUMBER','kg',TRUE,10,'{"gt":0}'::jsonb),
('IN_NAWI_OBS','TEST_NAWI_ACC','OBSERVED_INDICATION','Observed indication','NUMBER','kg',TRUE,20,'{}'::jsonb)
ON CONFLICT (id) DO UPDATE SET
  test_definition_id=EXCLUDED.test_definition_id, code=EXCLUDED.code, label=EXCLUDED.label,
  data_type=EXCLUDED.data_type, canonical_unit=EXCLUDED.canonical_unit, required=EXCLUDED.required,
  sequence_no=EXCLUDED.sequence_no, constraints_json=EXCLUDED.constraints_json;

INSERT INTO classification_rules
(id,rule_pack_id,code,accuracy_class,sequence_no,condition_json,outcome_json,source_section_id)
VALUES
('CL_NAWI_I_1','RP_NAWI_2026_09','CLASS_I','I',10,'{"e_min_g":0.001,"e_max_g":null,"n_min":50000,"n_max":null,"min_capacity_multiple_e":100}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17'),
('CL_NAWI_II_1','RP_NAWI_2026_09','CLASS_II_LOW_E','II',20,'{"e_min_g":0.001,"e_max_g":0.05,"n_min":100,"n_max":100000,"min_capacity_multiple_e":20}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17'),
('CL_NAWI_II_2','RP_NAWI_2026_09','CLASS_II_HIGH_E','II',21,'{"e_min_g":0.1,"e_max_g":null,"n_min":5000,"n_max":100000,"min_capacity_multiple_e":50}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17'),
('CL_NAWI_III_1','RP_NAWI_2026_09','CLASS_III_LOW_E','III',30,'{"e_min_g":0.1,"e_max_g":2,"n_min":100,"n_max":10000,"min_capacity_multiple_e":20}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17'),
('CL_NAWI_III_2','RP_NAWI_2026_09','CLASS_III_HIGH_E','III',31,'{"e_min_g":5,"e_max_g":null,"n_min":500,"n_max":10000,"min_capacity_multiple_e":20}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17'),
('CL_NAWI_IV_1','RP_NAWI_2026_09','CLASS_IV','IV',40,'{"e_min_g":5,"e_max_g":null,"n_min":100,"n_max":1000,"min_capacity_multiple_e":10}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17')
ON CONFLICT (id) DO UPDATE SET
  rule_pack_id=EXCLUDED.rule_pack_id, code=EXCLUDED.code, accuracy_class=EXCLUDED.accuracy_class,
  sequence_no=EXCLUDED.sequence_no, condition_json=EXCLUDED.condition_json,
  outcome_json=EXCLUDED.outcome_json, source_section_id=EXCLUDED.source_section_id;

INSERT INTO tolerance_rules
(id,rule_pack_id,test_definition_id,code,accuracy_class,band_index,lower_bound,lower_inclusive,upper_bound,upper_inclusive,bound_basis,mpe_factor,mpe_expression,result_unit,verification_stage,source_section_id)
VALUES
('TOL_NAWI_I_1','RP_NAWI_2026_09','TEST_NAWI_ACC','I_B1','I',1,NULL,FALSE,50000,TRUE,'LOAD_E',0.5,'±0.5e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_I_2','RP_NAWI_2026_09','TEST_NAWI_ACC','I_B2','I',2,50000,FALSE,200000,TRUE,'LOAD_E',1.0,'±1.0e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_I_3','RP_NAWI_2026_09','TEST_NAWI_ACC','I_B3','I',3,200000,FALSE,NULL,TRUE,'LOAD_E',1.5,'±1.5e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_II_1','RP_NAWI_2026_09','TEST_NAWI_ACC','II_B1','II',1,NULL,FALSE,5000,TRUE,'LOAD_E',0.5,'±0.5e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_II_2','RP_NAWI_2026_09','TEST_NAWI_ACC','II_B2','II',2,5000,FALSE,20000,TRUE,'LOAD_E',1.0,'±1.0e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_II_3','RP_NAWI_2026_09','TEST_NAWI_ACC','II_B3','II',3,20000,FALSE,100000,TRUE,'LOAD_E',1.5,'±1.5e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_III_1','RP_NAWI_2026_09','TEST_NAWI_ACC','III_B1','III',1,NULL,FALSE,500,TRUE,'LOAD_E',0.5,'±0.5e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_III_2','RP_NAWI_2026_09','TEST_NAWI_ACC','III_B2','III',2,500,FALSE,2000,TRUE,'LOAD_E',1.0,'±1.0e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_III_3','RP_NAWI_2026_09','TEST_NAWI_ACC','III_B3','III',3,2000,FALSE,10000,TRUE,'LOAD_E',1.5,'±1.5e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_IV_1','RP_NAWI_2026_09','TEST_NAWI_ACC','IV_B1','IV',1,NULL,FALSE,50,TRUE,'LOAD_E',0.5,'±0.5e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_IV_2','RP_NAWI_2026_09','TEST_NAWI_ACC','IV_B2','IV',2,50,FALSE,200,TRUE,'LOAD_E',1.0,'±1.0e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_IV_3','RP_NAWI_2026_09','TEST_NAWI_ACC','IV_B3','IV',3,200,FALSE,1000,TRUE,'LOAD_E',1.5,'±1.5e','e','BOTH','SEC_LMGR_7A_T20')
ON CONFLICT (id) DO UPDATE SET
  rule_pack_id=EXCLUDED.rule_pack_id, test_definition_id=EXCLUDED.test_definition_id,
  code=EXCLUDED.code, accuracy_class=EXCLUDED.accuracy_class, band_index=EXCLUDED.band_index,
  lower_bound=EXCLUDED.lower_bound, lower_inclusive=EXCLUDED.lower_inclusive,
  upper_bound=EXCLUDED.upper_bound, upper_inclusive=EXCLUDED.upper_inclusive,
  bound_basis=EXCLUDED.bound_basis, mpe_factor=EXCLUDED.mpe_factor,
  mpe_expression=EXCLUDED.mpe_expression, result_unit=EXCLUDED.result_unit,
  verification_stage=EXCLUDED.verification_stage, source_section_id=EXCLUDED.source_section_id;
