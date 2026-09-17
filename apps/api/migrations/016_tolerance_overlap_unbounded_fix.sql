SET LOCAL search_path TO regulatory, public;

CREATE OR REPLACE FUNCTION prevent_tolerance_overlap() RETURNS trigger LANGUAGE plpgsql AS $func$
DECLARE
  conflict_found BOOLEAN;
BEGIN
  IF NEW.lower_bound IS NULL AND NEW.upper_bound IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM tolerance_rules tr
    WHERE tr.id <> NEW.id
      AND tr.rule_pack_id = NEW.rule_pack_id
      AND COALESCE(tr.test_definition_id,'') = COALESCE(NEW.test_definition_id,'')
      AND COALESCE(tr.accuracy_class,'') = COALESCE(NEW.accuracy_class,'')
      AND tr.bound_basis = NEW.bound_basis
      AND (tr.lower_bound IS NOT NULL OR tr.upper_bound IS NOT NULL)
      AND (tr.verification_stage = NEW.verification_stage OR tr.verification_stage = 'BOTH' OR NEW.verification_stage = 'BOTH')
      AND NOT (
        tr.upper_bound IS NOT NULL AND NEW.lower_bound IS NOT NULL AND (
          tr.upper_bound < NEW.lower_bound OR
          (tr.upper_bound = NEW.lower_bound AND NOT (tr.upper_inclusive AND NEW.lower_inclusive))
        )
      )
      AND NOT (
        NEW.upper_bound IS NOT NULL AND tr.lower_bound IS NOT NULL AND (
          NEW.upper_bound < tr.lower_bound OR
          (NEW.upper_bound = tr.lower_bound AND NOT (NEW.upper_inclusive AND tr.lower_inclusive))
        )
      )
  ) INTO conflict_found;
  IF conflict_found THEN
    RAISE EXCEPTION 'Overlapping tolerance band in rule pack % for class %', NEW.rule_pack_id, NEW.accuracy_class;
  END IF;
  RETURN NEW;
END $func$;