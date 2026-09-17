SET LOCAL search_path TO regulatory, public;

-- Table 17 rows already validated in the Phoenix prototype source-derived data.
-- e values are stored in grams; n = Max / e. Conditions remain data, not executable SQL code.
INSERT INTO classification_rules
(id,rule_pack_id,code,accuracy_class,sequence_no,condition_json,outcome_json,source_section_id)
VALUES
('CL_NAWI_I_1','RP_NAWI_2026_09','CLASS_I','I',10,'{"e_min_g":0.001,"e_max_g":null,"n_min":50000,"n_max":null,"min_capacity_multiple_e":100}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17'),
('CL_NAWI_II_1','RP_NAWI_2026_09','CLASS_II_LOW_E','II',20,'{"e_min_g":0.001,"e_max_g":0.05,"n_min":100,"n_max":100000,"min_capacity_multiple_e":20}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17'),
('CL_NAWI_II_2','RP_NAWI_2026_09','CLASS_II_HIGH_E','II',21,'{"e_min_g":0.1,"e_max_g":null,"n_min":5000,"n_max":100000,"min_capacity_multiple_e":50}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17'),
('CL_NAWI_III_1','RP_NAWI_2026_09','CLASS_III_LOW_E','III',30,'{"e_min_g":0.1,"e_max_g":2,"n_min":100,"n_max":10000,"min_capacity_multiple_e":20}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17'),
('CL_NAWI_III_2','RP_NAWI_2026_09','CLASS_III_HIGH_E','III',31,'{"e_min_g":5,"e_max_g":null,"n_min":500,"n_max":10000,"min_capacity_multiple_e":20}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17'),
('CL_NAWI_IV_1','RP_NAWI_2026_09','CLASS_IV','IV',40,'{"e_min_g":5,"e_max_g":null,"n_min":100,"n_max":1000,"min_capacity_multiple_e":10}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17')
ON CONFLICT (id) DO NOTHING;
