-- 1) What regulatory coverage is currently digitized?
SELECT * FROM v_regulatory_coverage
ORDER BY schedule_no, heading, part;

-- 2) Show the officer test plan for the NAWI rule pack.
SELECT * FROM v_officer_test_plan
WHERE rule_pack_code = 'LMGR2011_NAWI';

-- 3) Resolve the MPE band for Class III at 500 verification intervals e.
SELECT * FROM resolve_tolerance_rule('LMGR2011_NAWI', 'III', 500, 'VERIFICATION');

-- 4) Resolve the MPE band immediately above the 500e boundary.
SELECT * FROM resolve_tolerance_rule('LMGR2011_NAWI', 'III', 501, 'VERIFICATION');

-- 5) Source trace for NAWI Table 20 rules.
SELECT tr.code, tr.accuracy_class, tr.lower_bound, tr.upper_bound, tr.mpe_expression,
       rd.title AS source_document, rs.source_locator
FROM tolerance_rules tr
JOIN rule_packs rp ON rp.id = tr.rule_pack_id
LEFT JOIN regulatory_sections rs ON rs.id = tr.source_section_id
LEFT JOIN regulatory_documents rd ON rd.id = rs.document_id
WHERE rp.code = 'LMGR2011_NAWI'
ORDER BY tr.accuracy_class, tr.band_index;
