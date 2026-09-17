-- Phoenix regulatory database hardening v0.5.7
CREATE SCHEMA IF NOT EXISTS regulatory;
SET search_path TO regulatory, public;

CREATE TABLE IF NOT EXISTS units (
  code TEXT PRIMARY KEY,
  dimension TEXT NOT NULL CHECK (dimension IN ('MASS','LENGTH','VOLUME','TEMPERATURE','PRESSURE','FLOW','TIME','OTHER')),
  name TEXT NOT NULL,
  symbol TEXT NOT NULL,
  canonical_code TEXT NOT NULL,
  to_canonical_factor NUMERIC,
  to_canonical_offset NUMERIC NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  CHECK (code = canonical_code OR to_canonical_factor IS NOT NULL)
);

INSERT INTO units (code,dimension,name,symbol,canonical_code,to_canonical_factor,to_canonical_offset) VALUES
('kg','MASS','kilogram','kg','kg',1,0),
('g','MASS','gram','g','kg',0.001,0),
('mg','MASS','milligram','mg','kg',0.000001,0),
('m','LENGTH','metre','m','m',1,0),
('cm','LENGTH','centimetre','cm','m',0.01,0),
('mm','LENGTH','millimetre','mm','m',0.001,0),
('L','VOLUME','litre','L','L',1,0),
('mL','VOLUME','millilitre','mL','L',0.001,0),
('K','TEMPERATURE','kelvin','K','K',1,0),
('degC','TEMPERATURE','degree Celsius','°C','K',1,273.15),
('Pa','PRESSURE','pascal','Pa','Pa',1,0),
('kPa','PRESSURE','kilopascal','kPa','Pa',1000,0)
ON CONFLICT (code) DO NOTHING;

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_regulatory_documents_updated_at ON regulatory_documents;
CREATE TRIGGER trg_regulatory_documents_updated_at BEFORE UPDATE ON regulatory_documents
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_regulatory_sections_updated_at ON regulatory_sections;
CREATE TRIGGER trg_regulatory_sections_updated_at BEFORE UPDATE ON regulatory_sections
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE FUNCTION prevent_active_rule_pack_overlap() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status <> 'ACTIVE' THEN RETURN NEW; END IF;
  IF EXISTS (
    SELECT 1 FROM rule_packs rp
    WHERE rp.id <> NEW.id
      AND rp.instrument_type_id = NEW.instrument_type_id
      AND rp.status = 'ACTIVE'
      AND COALESCE(rp.effective_until, DATE '9999-12-31') >= COALESCE(NEW.effective_from, DATE '0001-01-01')
      AND COALESCE(NEW.effective_until, DATE '9999-12-31') >= COALESCE(rp.effective_from, DATE '0001-01-01')
  ) THEN
    RAISE EXCEPTION 'Overlapping ACTIVE regulatory rule pack for instrument type %', NEW.instrument_type_id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_no_active_rule_pack_overlap ON rule_packs;
CREATE TRIGGER trg_no_active_rule_pack_overlap
BEFORE INSERT OR UPDATE OF instrument_type_id,status,effective_from,effective_until ON rule_packs
FOR EACH ROW EXECUTE FUNCTION prevent_active_rule_pack_overlap();

CREATE OR REPLACE FUNCTION prevent_tolerance_overlap() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  conflict_found BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM tolerance_rules tr
    WHERE tr.id <> NEW.id
      AND tr.rule_pack_id = NEW.rule_pack_id
      AND COALESCE(tr.test_definition_id,'') = COALESCE(NEW.test_definition_id,'')
      AND COALESCE(tr.accuracy_class,'') = COALESCE(NEW.accuracy_class,'')
      AND tr.bound_basis = NEW.bound_basis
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
END $$;

DROP TRIGGER IF EXISTS trg_no_tolerance_overlap ON tolerance_rules;
CREATE TRIGGER trg_no_tolerance_overlap
BEFORE INSERT OR UPDATE ON tolerance_rules
FOR EACH ROW EXECUTE FUNCTION prevent_tolerance_overlap();

CREATE UNIQUE INDEX IF NOT EXISTS ux_regulatory_period_scope_version
ON verification_period_rules(scope_code, COALESCE(effective_from, DATE '0001-01-01'));

CREATE OR REPLACE VIEW v_active_rule_packs AS
SELECT rp.*, it.code AS instrument_type_code, it.name AS instrument_type_name
FROM rule_packs rp
JOIN instrument_types it ON it.id = rp.instrument_type_id
WHERE rp.status = 'ACTIVE'
  AND (rp.effective_from IS NULL OR rp.effective_from <= CURRENT_DATE)
  AND (rp.effective_until IS NULL OR rp.effective_until >= CURRENT_DATE);

CREATE OR REPLACE VIEW v_regulatory_coverage AS
SELECT
  rc.code,
  rc.name,
  rc.item_kind,
  rc.schedule_no,
  rc.heading,
  rc.part,
  rc.coverage_status,
  it.regulatory_status,
  COUNT(DISTINCT rp.id) AS rule_pack_count,
  COUNT(DISTINCT td.id) AS test_count,
  COUNT(DISTINCT rr.id) AS requirement_count
FROM regulatory_catalog_items rc
LEFT JOIN instrument_types it ON it.catalog_item_id = rc.id
LEFT JOIN rule_packs rp ON rp.instrument_type_id = it.id
LEFT JOIN test_definitions td ON td.rule_pack_id = rp.id
LEFT JOIN regulatory_requirements rr ON rr.rule_pack_id = rp.id
GROUP BY rc.code,rc.name,rc.item_kind,rc.schedule_no,rc.heading,rc.part,rc.coverage_status,it.regulatory_status;

-- Runtime Officer view intentionally exposes ACTIVE rule packs only.
CREATE OR REPLACE VIEW v_officer_test_plan AS
SELECT
  rp.id AS rule_pack_id,
  rp.code AS rule_pack_code,
  rp.version AS rule_pack_version,
  it.code AS instrument_type_code,
  td.id AS test_definition_id,
  td.sequence_no,
  td.code AS test_code,
  td.name AS test_name,
  td.test_type,
  td.required,
  td.performed_by,
  td.evaluation_mode,
  td.instructions,
  rs.source_locator
FROM rule_packs rp
JOIN instrument_types it ON it.id = rp.instrument_type_id
JOIN test_definitions td ON td.rule_pack_id = rp.id
LEFT JOIN regulatory_sections rs ON rs.id = td.source_section_id
WHERE rp.status = 'ACTIVE'
  AND (rp.effective_from IS NULL OR rp.effective_from <= CURRENT_DATE)
  AND (rp.effective_until IS NULL OR rp.effective_until >= CURRENT_DATE)
ORDER BY rp.code, rp.version, td.sequence_no;

CREATE OR REPLACE FUNCTION resolve_active_rule_pack(
  p_instrument_type_code TEXT,
  p_on_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (rule_pack_id TEXT, rule_pack_code TEXT, rule_pack_version TEXT, rule_pack_name TEXT)
LANGUAGE SQL STABLE AS $$
  SELECT rp.id, rp.code, rp.version, rp.name
  FROM rule_packs rp
  JOIN instrument_types it ON it.id = rp.instrument_type_id
  WHERE it.code = p_instrument_type_code
    AND rp.status = 'ACTIVE'
    AND (rp.effective_from IS NULL OR rp.effective_from <= p_on_date)
    AND (rp.effective_until IS NULL OR rp.effective_until >= p_on_date)
  ORDER BY rp.effective_from DESC NULLS LAST, rp.version DESC
  LIMIT 1;
$$;

-- Exact rule-pack-id resolver: no ambiguous code/version selection.
CREATE OR REPLACE FUNCTION resolve_tolerance_rule_by_id(
  p_rule_pack_id TEXT,
  p_accuracy_class TEXT,
  p_load_e NUMERIC,
  p_stage TEXT DEFAULT 'VERIFICATION'
)
RETURNS TABLE (tolerance_rule_id TEXT, mpe_factor NUMERIC, mpe_expression TEXT)
LANGUAGE SQL STABLE AS $$
  SELECT tr.id, tr.mpe_factor, tr.mpe_expression
  FROM tolerance_rules tr
  WHERE tr.rule_pack_id = p_rule_pack_id
    AND tr.accuracy_class = p_accuracy_class
    AND tr.bound_basis = 'LOAD_E'
    AND tr.verification_stage IN ('BOTH', p_stage)
    AND (tr.lower_bound IS NULL OR (CASE WHEN tr.lower_inclusive THEN p_load_e >= tr.lower_bound ELSE p_load_e > tr.lower_bound END))
    AND (tr.upper_bound IS NULL OR (CASE WHEN tr.upper_inclusive THEN p_load_e <= tr.upper_bound ELSE p_load_e < tr.upper_bound END))
  ORDER BY tr.band_index
  LIMIT 1;
$$;

RESET search_path;
