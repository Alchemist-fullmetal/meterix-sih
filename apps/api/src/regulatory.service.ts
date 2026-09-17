import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { Instrument, RuleProfile } from "@phoenix/contracts";
import { DatabaseService, type QueryableClient } from "./database.service";

export interface RegulatoryParameterDefinition {
  code: string;
  label: string;
  dataType: string;
  canonicalUnit?: string | null;
  required: boolean;
  sequenceNo: number;
  enumValues?: unknown[] | null;
  validation?: Record<string, unknown>;
}

export interface RegulatoryTestInputPlan {
  code: string;
  label: string;
  dataType: string;
  canonicalUnit?: string | null;
  required: boolean;
  sequenceNo: number;
  constraints?: Record<string, unknown>;
}

export interface RegulatoryTestCriterionPlan {
  kind: "METROLOGICAL_LIMIT" | "TOLERANCE";
  code: string;
  criterion?: string | null;
  condition?: Record<string, unknown>;
  limit?: Record<string, unknown>;
  mpeExpression?: string | null;
  resultUnit?: string | null;
  stage?: string | null;
  reviewStatus?: string | null;
  sourceLocator?: string | null;
}

export interface RegulatoryTestPlanItem {
  id?: string;
  code: string;
  name: string;
  testType: string;
  sequenceNo: number;
  required: boolean;
  performedBy: string;
  evaluationMode: string;
  instructions?: string | null;
  sourceLocator?: string | null;
  inputs: RegulatoryTestInputPlan[];
  steps?: Array<{
    code: string;
    sequenceNo: number;
    instruction: string;
    expectedObservation?: string | null;
    evaluationHint?: string | null;
    sourceLocator?: string | null;
  }>;
  criteria?: RegulatoryTestCriterionPlan[];
}

export interface RegulatoryOfficerPlan {
  rulePackId: string;
  code: string;
  version: string;
  name: string;
  instrumentTypeCode: string;
  instrumentTypeName?: string;
  status: string;
  coverageLevel?: string;
  legalStatus: string;
  sourceDerived: boolean;
  executable: boolean;
  authorityReviewRequired: boolean;
  tests: RegulatoryTestPlanItem[];
}

const LEGACY_TYPE_MAP: Record<string, string> = {
  NON_AUTOMATIC_WEIGHING_INSTRUMENT: "NAWI",
  WEIGHBRIDGE: "NAWI",
  FUEL_DISPENSER: "LIQUIDS_OTHER_THAN_WATER",
  LENGTH_MEASURE: "LENGTH_MEASURES_NON_FLEXIBLE",
  CAPACITY_MEASURE: "LIQUID_CAPACITY_MEASURES"
};

@Injectable()
export class RegulatoryService {
  constructor(private readonly db: DatabaseService) {}

  canonicalInstrumentTypeCode(type: string | null | undefined, explicit?: string | null): string {
    const candidate = String(explicit || type || "").trim().toUpperCase();
    if (!candidate) throw new BadRequestException("A regulatory instrument type is required.");
    return LEGACY_TYPE_MAP[candidate] ?? candidate;
  }

  async isAvailable(): Promise<boolean> {
    try {
      await this.db.query("SELECT 1 FROM regulatory.rule_packs LIMIT 1");
      return true;
    } catch {
      return false;
    }
  }

  async listCoverage() {
    const result = await this.db.query(
      `SELECT c.*, r.rule_pack_code, r.version AS rule_pack_version, r.status AS rule_pack_status,
              r.coverage_level, r.parameters_structured, r.requirements_structured, r.tests_structured,
              r.numerical_criteria_structured, r.source_mapping_structured, r.officer_plan_ready,
              r.server_evaluator_ready
       FROM regulatory.v_regulatory_coverage c
       LEFT JOIN regulatory.v_rule_pack_readiness r ON r.instrument_type_code = c.code
       ORDER BY c.schedule_no, c.heading, c.part, c.code`
    );
    return result.rows.map((row) => ({
      code: row.code,
      name: row.name,
      itemKind: row.item_kind,
      schedule: row.schedule_no,
      heading: row.heading ?? null,
      part: row.part ?? null,
      coverageStatus: row.coverage_status,
      regulatoryStatus: row.regulatory_status ?? null,
      rulePackCount: Number(row.rule_pack_count ?? 0),
      testCount: Number(row.test_count ?? 0),
      requirementCount: Number(row.requirement_count ?? 0),
      rulePackCode: row.rule_pack_code ?? null,
      rulePackVersion: row.rule_pack_version ?? null,
      rulePackStatus: row.rule_pack_status ?? null,
      coverageLevel: row.coverage_level ?? null,
      parametersStructured: row.parameters_structured == null ? null : Boolean(row.parameters_structured),
      requirementsStructured: row.requirements_structured == null ? null : Boolean(row.requirements_structured),
      testsStructured: row.tests_structured == null ? null : Boolean(row.tests_structured),
      numericalCriteriaStructured: row.numerical_criteria_structured == null ? null : Boolean(row.numerical_criteria_structured),
      sourceMappingStructured: row.source_mapping_structured == null ? null : Boolean(row.source_mapping_structured),
      officerPlanReady: row.officer_plan_ready == null ? null : Boolean(row.officer_plan_ready),
      serverEvaluatorReady: row.server_evaluator_ready == null ? null : Boolean(row.server_evaluator_ready)
    }));
  }

  async listSources() {
    const result = await this.db.query(
      `SELECT id,title,document_type,notification_number,publication_date,effective_from,effective_until,source_url,status,sha256,notes
       FROM regulatory.regulatory_documents ORDER BY COALESCE(publication_date, DATE '9999-12-31'), id`
    );
    return result.rows.map((row) => ({
      id: row.id,
      title: row.title,
      documentType: row.document_type,
      notificationNumber: row.notification_number ?? null,
      publicationDate: row.publication_date ? String(row.publication_date).slice(0, 10) : null,
      effectiveFrom: row.effective_from ? String(row.effective_from).slice(0, 10) : null,
      effectiveUntil: row.effective_until ? String(row.effective_until).slice(0, 10) : null,
      sourceUrl: row.source_url,
      status: row.status,
      sha256: row.sha256 ?? null,
      notes: row.notes ?? null
    }));
  }

  async sourceAudit() {
    const [sources, gaps, provisions, schedules, catalogue, types, activePacks, executablePacks, obligations, reviewedObligations, highCapacityRules, snapshot] = await Promise.all([
      this.db.query(`SELECT COUNT(*)::int AS count FROM regulatory.regulatory_documents
                     WHERE id IN ('LMGR2011','LMGR2011_CORR') OR id LIKE 'LMGR_AMD_%'`),
      this.db.query(`SELECT id,document_id,gap_type,description,severity,blocks_activation,resolved,resolution_notes,created_at,updated_at
                     FROM regulatory.regulatory_source_gaps
                     WHERE resolved=FALSE
                     ORDER BY blocks_activation DESC,
                              CASE severity WHEN 'BLOCKING' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END,
                              id`),
      this.db.query(`SELECT COUNT(*)::int AS count FROM regulatory.regulatory_provisions WHERE provision_type='RULE'`),
      this.db.query(`SELECT COUNT(*)::int AS count FROM regulatory.regulatory_provisions WHERE provision_type='SCHEDULE'`),
      this.db.query(`SELECT COUNT(*)::int AS count FROM regulatory.regulatory_catalog_items WHERE active=TRUE`),
      this.db.query(`SELECT COUNT(*)::int AS count FROM regulatory.instrument_types WHERE active=TRUE`),
      this.db.query(`SELECT COUNT(*)::int AS count FROM regulatory.rule_packs WHERE status='ACTIVE'`),
      this.db.query(`SELECT COUNT(*)::int AS count FROM regulatory.rule_pack_coverage WHERE server_evaluator_ready=TRUE`),
      this.db.query(`SELECT COUNT(*)::int AS count FROM regulatory.verification_obligation_rules`),
      this.db.query(`SELECT COUNT(*)::int AS count FROM regulatory.verification_obligation_rules WHERE review_status IN ('REVIEWED','ACTIVE')`),
      this.db.query(`SELECT COUNT(*)::int AS count FROM regulatory.metrological_limit_rules WHERE code='HIGH_CAPACITY_STANDARD_WEIGHT_SUBSTITUTION_2026' AND review_status IN ('REVIEWED','ACTIVE')`),
      this.db.query(`SELECT * FROM regulatory.regulatory_source_audit_snapshots ORDER BY checked_on DESC,created_at DESC LIMIT 1`)
    ]);
    const openGaps = gaps.rows.map((row) => ({
      id: row.id,
      documentId: row.document_id ?? null,
      type: row.gap_type,
      description: row.description,
      severity: row.severity,
      blocksActivation: Boolean(row.blocks_activation),
      resolved: Boolean(row.resolved),
      resolutionNotes: row.resolution_notes ?? null
    }));
    const snap = snapshot.rows[0];
    return {
      scope: 'Legal Metrology (General) Rules, 2011 source family and listed amendments/corrigenda',
      primaryIndexUrl: snap?.primary_index_url ?? 'https://consumeraffairs.gov.in/pages/legal-metrology-act',
      checkedOn: snap?.checked_on ? String(snap.checked_on).slice(0, 10) : null,
      officialLastUpdatedOn: snap?.official_last_updated_on ? String(snap.official_last_updated_on).slice(0, 10) : null,
      officialIndexExpectedEntries: Number(snap?.expected_entries ?? 18),
      canonicalSourceEntries: Number(sources.rows[0]?.count ?? 0),
      ruleProvisionsIndexed: Number(provisions.rows[0]?.count ?? 0),
      schedulesIndexed: Number(schedules.rows[0]?.count ?? 0),
      catalogueItems: Number(catalogue.rows[0]?.count ?? 0),
      instrumentTypes: Number(types.rows[0]?.count ?? 0),
      activeRulePacks: Number(activePacks.rows[0]?.count ?? 0),
      automaticEvaluatorReadyRulePacks: Number(executablePacks.rows[0]?.count ?? 0),
      verificationObligationRules: Number(obligations.rows[0]?.count ?? 0),
      reviewedVerificationObligationRules: Number(reviewedObligations.rows[0]?.count ?? 0),
      highCapacity2026MethodStructured: Number(highCapacityRules.rows[0]?.count ?? 0) > 0,
      openGapCount: openGaps.length,
      blockingGapCount: openGaps.filter((gap) => gap.blocksActivation).length,
      completeForFrontendDiscovery:
        Number(sources.rows[0]?.count ?? 0) === Number(snap?.expected_entries ?? 18) &&
        Number(provisions.rows[0]?.count ?? 0) === 31 &&
        Number(schedules.rows[0]?.count ?? 0) === 13 &&
        Number(obligations.rows[0]?.count ?? 0) >= 13,
      completeForAutomaticLegalEvaluation: openGaps.every((gap) => !gap.blocksActivation),
      gaps: openGaps,
      notes: snap?.notes ?? null
    };
  }

  async verificationPolicy(kind?: string, currentOnly = true) {
    const normalized = String(kind ?? '').trim().toUpperCase();
    const allowed = new Set([
      'VERIFICATION_SCOPE','REVERIFICATION_EXEMPTION','FIRST_VERIFICATION_LOCATION',
      'REVERIFICATION_TRIGGER','PERIOD_POLICY','SPECIAL_PERIOD_POLICY','TEST_METHOD'
    ]);
    if (normalized && !allowed.has(normalized)) {
      throw new BadRequestException(`Unknown verification policy kind ${normalized}.`);
    }
    const params: unknown[] = [];
    const where: string[] = [];
    if (normalized) {
      params.push(normalized);
      where.push(`vor.rule_kind=$${params.length}`);
    }
    if (currentOnly) {
      where.push(`(vor.effective_from IS NULL OR vor.effective_from<=CURRENT_DATE)`);
      where.push(`(vor.effective_until IS NULL OR vor.effective_until>=CURRENT_DATE)`);
    }
    const result = await this.db.query(
      `SELECT vor.*,rd.title AS document_title,rd.notification_number,rd.source_url,rs.source_locator
       FROM regulatory.verification_obligation_rules vor
       JOIN regulatory.regulatory_documents rd ON rd.id=vor.source_document_id
       LEFT JOIN regulatory.regulatory_sections rs ON rs.id=vor.source_section_id
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY vor.priority DESC,vor.rule_kind,vor.code`, params
    );
    return result.rows.map((row) => ({
      code: row.code,
      kind: row.rule_kind,
      title: row.title,
      appliesTo: parseJson(row.applies_to_json, {}),
      condition: parseJson(row.condition_json, {}),
      outcome: parseJson(row.outcome_json, {}),
      priority: Number(row.priority ?? 0),
      effectiveFrom: row.effective_from ? String(row.effective_from).slice(0,10) : null,
      effectiveUntil: row.effective_until ? String(row.effective_until).slice(0,10) : null,
      reviewStatus: row.review_status,
      sourceDocumentId: row.source_document_id,
      sourceDocumentTitle: row.document_title,
      notificationNumber: row.notification_number ?? null,
      sourceUrl: row.source_url,
      sourceLocator: row.source_locator ?? null,
      notes: row.notes ?? null
    }));
  }

  async listProvisions(type?: string, currentOnly = true) {
    const normalized = String(type ?? '').trim().toUpperCase();
    const allowed = new Set(['CHAPTER','RULE','SCHEDULE','FORM','REGISTER','FEE','FORMAT']);
    if (normalized && !allowed.has(normalized)) {
      throw new BadRequestException(`Unknown regulatory provision type ${normalized}.`);
    }
    const params: unknown[] = [];
    const where: string[] = [];
    if (normalized) {
      params.push(normalized);
      where.push(`rp.provision_type=$${params.length}`);
    }
    if (currentOnly) where.push(`rp.current_status IN ('ACTIVE','AMENDED')`);
    const result = await this.db.query(
      `SELECT rp.*,rd.title AS document_title,rd.notification_number,rs.source_locator AS section_locator
       FROM regulatory.regulatory_provisions rp
       JOIN regulatory.regulatory_documents rd ON rd.id=rp.document_id
       LEFT JOIN regulatory.regulatory_sections rs ON rs.id=rp.source_section_id
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY CASE rp.provision_type WHEN 'RULE' THEN 0 WHEN 'SCHEDULE' THEN 1 ELSE 2 END,
                CASE WHEN rp.provision_number ~ '^[0-9]+$' THEN rp.provision_number::int ELSE 9999 END,
                rp.provision_number`
      , params
    );
    return result.rows.map((row) => ({
      id: row.id,
      type: row.provision_type,
      number: row.provision_number,
      title: row.title,
      status: row.current_status,
      effectiveFrom: row.effective_from ? String(row.effective_from).slice(0, 10) : null,
      effectiveUntil: row.effective_until ? String(row.effective_until).slice(0, 10) : null,
      documentId: row.document_id,
      documentTitle: row.document_title,
      notificationNumber: row.notification_number ?? null,
      sourceLocator: row.source_locator ?? row.section_locator ?? null,
      notes: row.notes ?? null
    }));
  }

  async listInstrumentTypes() {
    const types = await this.db.query(
      `SELECT it.id,it.code,it.name,it.description,it.schedule_no,it.heading,it.part,it.regulatory_status,
              rc.item_kind,rc.coverage_status,
              rr.rule_pack_id,rr.rule_pack_code,rr.version AS rule_pack_version,rr.status AS rule_pack_status,
              rr.coverage_level,rr.officer_plan_ready,rr.server_evaluator_ready
       FROM regulatory.instrument_types it
       LEFT JOIN regulatory.regulatory_catalog_items rc ON rc.id=it.catalog_item_id
       LEFT JOIN LATERAL (
         SELECT * FROM regulatory.v_rule_pack_readiness x
         WHERE x.instrument_type_code=it.code
         ORDER BY CASE x.status WHEN 'ACTIVE' THEN 0 WHEN 'REVIEWED' THEN 1 WHEN 'STRUCTURED' THEN 2 ELSE 3 END,
                  x.version DESC LIMIT 1
       ) rr ON TRUE
       WHERE it.active=TRUE
       ORDER BY it.schedule_no,it.heading,it.part,it.name`
    );
    return Promise.all(types.rows.map(async (row) => {
      const params = await this.parameterDefinitions(row.code);
      return {
        code: row.code,
        name: row.name,
        description: row.description ?? null,
        schedule: row.schedule_no,
        heading: row.heading ?? null,
        part: row.part ?? null,
        itemKind: row.item_kind ?? null,
        coverageStatus: row.coverage_status ?? null,
        regulatoryStatus: row.regulatory_status,
        rulePack: row.rule_pack_id ? {
          id: row.rule_pack_id,
          code: row.rule_pack_code,
          version: row.rule_pack_version,
          status: row.rule_pack_status,
          coverageLevel: row.coverage_level,
          officerPlanReady: Boolean(row.officer_plan_ready),
          serverEvaluatorReady: Boolean(row.server_evaluator_ready)
        } : null,
        parameters: params
      };
    }));
  }

  async instrumentDefinition(typeCode: string) {
    const code = this.canonicalInstrumentTypeCode(typeCode);
    const typeResult = await this.db.query(
      `SELECT it.*,rc.item_kind,rc.coverage_status,rc.source_document_id,rc.source_section_id
       FROM regulatory.instrument_types it
       LEFT JOIN regulatory.regulatory_catalog_items rc ON rc.id=it.catalog_item_id
       WHERE it.code=$1 AND it.active=TRUE`, [code]
    );
    const row = typeResult.rows[0];
    if (!row) throw new NotFoundException(`Unknown regulatory instrument type ${code}.`);
    const parameters = await this.parameterDefinitions(code);
    const pack = await this.resolveRulePackForInstrumentType(code, true);
    const period = await this.verificationPeriod(code);
    return {
      code: row.code,
      name: row.name,
      description: row.description ?? null,
      schedule: row.schedule_no,
      heading: row.heading ?? null,
      part: row.part ?? null,
      itemKind: row.item_kind ?? null,
      coverageStatus: row.coverage_status ?? null,
      regulatoryStatus: row.regulatory_status,
      parameters,
      rulePack: pack,
      verificationPeriod: period
    };
  }

  async parameterDefinitions(typeCode: string): Promise<RegulatoryParameterDefinition[]> {
    const code = this.canonicalInstrumentTypeCode(typeCode);
    const result = await this.db.query(
      `SELECT pd.* FROM regulatory.parameter_definitions pd
       JOIN regulatory.instrument_types it ON it.id=pd.instrument_type_id
       WHERE it.code=$1 ORDER BY pd.sequence_no,pd.code`, [code]
    );
    return result.rows.map((row) => ({
      code: row.code,
      label: row.label,
      dataType: row.data_type,
      canonicalUnit: row.canonical_unit ?? null,
      required: Boolean(row.required),
      sequenceNo: Number(row.sequence_no),
      enumValues: parseJson(row.enum_values_json, null),
      validation: parseJson(row.validation_json, {})
    }));
  }

  async validateAndStoreInstrumentParameters(
    queryable: Pick<QueryableClient, "query">,
    instrumentId: string,
    typeCode: string,
    values: Record<string, string | number | boolean | null | undefined>
  ) {
    const code = this.canonicalInstrumentTypeCode(typeCode);
    const type = await queryable.query("SELECT id FROM regulatory.instrument_types WHERE code=$1 AND active=TRUE", [code]);
    if (!type.rows[0]) throw new BadRequestException(`Unsupported regulatory instrument type ${code}.`);
    const defs = await queryable.query(
      `SELECT * FROM regulatory.parameter_definitions WHERE instrument_type_id=$1 ORDER BY sequence_no,code`, [type.rows[0].id]
    );
    const byCode = new Map(defs.rows.map((d: any) => [String(d.code), d]));
    const unknown = Object.keys(values ?? {}).filter((key) => !byCode.has(key));
    if (unknown.length) throw new BadRequestException(`Unknown regulatory parameter(s) for ${code}: ${unknown.join(", ")}.`);

    for (const def of defs.rows) {
      const value = values?.[def.code];
      if (Boolean(def.required) && (value === undefined || value === null || value === "")) {
        throw new BadRequestException(`${def.label} (${def.code}) is required for ${code}.`);
      }
      if (value === undefined || value === null || value === "") continue;
      validateParameterValue(def, value);
      const columns = parameterColumns(def.data_type, value);
      await queryable.query(
        `INSERT INTO regulatory.instrument_parameter_values
         (instrument_id,parameter_definition_id,numeric_value,text_value,boolean_value,date_value,captured_at)
         VALUES ($1,$2,$3,$4,$5,$6,NOW())
         ON CONFLICT (instrument_id,parameter_definition_id) DO UPDATE SET
           numeric_value=EXCLUDED.numeric_value,text_value=EXCLUDED.text_value,
           boolean_value=EXCLUDED.boolean_value,date_value=EXCLUDED.date_value,captured_at=NOW()`,
        [instrumentId, def.id, columns.numeric, columns.text, columns.boolean, columns.date]
      );
    }
    return this.getInstrumentParameters(instrumentId, queryable);
  }

  async getInstrumentParameters(instrumentId: string, queryable: Pick<QueryableClient, "query"> = this.db) {
    const result = await queryable.query(
      `SELECT pd.code,pd.label,pd.data_type,pd.canonical_unit,
              ipv.numeric_value,ipv.text_value,ipv.boolean_value,ipv.date_value
       FROM regulatory.instrument_parameter_values ipv
       JOIN regulatory.parameter_definitions pd ON pd.id=ipv.parameter_definition_id
       WHERE ipv.instrument_id=$1 ORDER BY pd.sequence_no,pd.code`, [instrumentId]
    );
    const values: Record<string, string | number | boolean | null> = {};
    for (const row of result.rows) {
      values[row.code] = row.numeric_value != null ? Number(row.numeric_value)
        : row.boolean_value != null ? Boolean(row.boolean_value)
        : row.date_value != null ? String(row.date_value).slice(0, 10)
        : row.text_value ?? null;
    }
    return values;
  }

  async resolveRulePackForInstrumentType(typeCode: string, includeStructuredPreview = false) {
    const code = this.canonicalInstrumentTypeCode(typeCode);
    const statuses = includeStructuredPreview ? ["ACTIVE", "REVIEWED", "STRUCTURED"] : ["ACTIVE"];
    const result = await this.db.query(
      `SELECT rp.id,rp.code,rp.version,rp.name,rp.legal_status,rp.status,rp.coverage_level,
              rp.requires_authority_review,rp.effective_from,rp.effective_until,
              c.officer_plan_ready,c.server_evaluator_ready,c.numerical_criteria_structured,c.notes AS coverage_notes
       FROM regulatory.rule_packs rp
       JOIN regulatory.instrument_types it ON it.id=rp.instrument_type_id
       LEFT JOIN regulatory.rule_pack_coverage c ON c.rule_pack_id=rp.id
       WHERE it.code=$1 AND rp.status=ANY($2::text[])
         AND (rp.effective_from IS NULL OR rp.effective_from<=CURRENT_DATE)
         AND (rp.effective_until IS NULL OR rp.effective_until>=CURRENT_DATE)
       ORDER BY CASE rp.status WHEN 'ACTIVE' THEN 0 WHEN 'REVIEWED' THEN 1 ELSE 2 END,
                rp.effective_from DESC NULLS LAST,rp.version DESC LIMIT 1`, [code, statuses]
    );
    const r = result.rows[0];
    if (!r) return null;
    return {
      id: r.id, code: r.code, version: r.version, name: r.name, status: r.status,
      coverageLevel: r.coverage_level, legalStatus: r.legal_status,
      executable: r.status === "ACTIVE" && Boolean(r.server_evaluator_ready),
      officerPlanReady: Boolean(r.officer_plan_ready), serverEvaluatorReady: Boolean(r.server_evaluator_ready),
      numericalCriteriaStructured: Boolean(r.numerical_criteria_structured),
      authorityReviewRequired: Boolean(r.requires_authority_review),
      effectiveFrom: r.effective_from ? String(r.effective_from).slice(0,10) : null,
      effectiveUntil: r.effective_until ? String(r.effective_until).slice(0,10) : null,
      notes: r.coverage_notes ?? null
    };
  }

  async verificationPeriod(typeCode: string, requestedScope?: string) {
    const code = this.canonicalInstrumentTypeCode(typeCode);
    const scope = String(requestedScope ?? '').trim().toUpperCase() || null;
    const result = await this.db.query(
      `SELECT p.period_months,p.scope_code,p.effective_from,p.effective_until,p.notes,p.condition_json,
              p.priority,p.is_default,rs.source_locator,rd.id AS source_document_id,rd.title AS source_document_title,
              rd.notification_number,rd.source_url
       FROM regulatory.instrument_types it
       JOIN regulatory.verification_period_rules p
         ON p.instrument_type_id=it.id OR (it.catalog_item_id IS NOT NULL AND p.catalog_item_id=it.catalog_item_id)
       LEFT JOIN regulatory.regulatory_sections rs ON rs.id=p.source_section_id
       LEFT JOIN regulatory.regulatory_documents rd ON rd.id=COALESCE(p.source_document_id,rs.document_id)
       WHERE it.code=$1
         AND (p.effective_from IS NULL OR p.effective_from<=CURRENT_DATE)
         AND (p.effective_until IS NULL OR p.effective_until>=CURRENT_DATE)
       ORDER BY
         CASE WHEN $2::text IS NOT NULL AND UPPER(p.scope_code)=$2 THEN 0 WHEN p.is_default THEN 1 ELSE 2 END,
         p.priority DESC,p.effective_from DESC NULLS LAST,p.id
       `, [code, scope]
    );
    if (!result.rows.length) return null;
    const exact = scope ? result.rows.find((r) => String(r.scope_code).toUpperCase() === scope) : null;
    const selected = exact ?? result.rows.find((r) => Boolean(r.is_default)) ?? result.rows[0];
    const map = (row: any) => ({
      months: Number(row.period_months), scopeCode: row.scope_code,
      condition: parseJson(row.condition_json, {}), priority: Number(row.priority ?? 0),
      isDefault: Boolean(row.is_default),
      effectiveFrom: row.effective_from ? String(row.effective_from).slice(0,10) : null,
      effectiveUntil: row.effective_until ? String(row.effective_until).slice(0,10) : null,
      sourceDocumentId: row.source_document_id ?? null,
      sourceDocumentTitle: row.source_document_title ?? null,
      notificationNumber: row.notification_number ?? null,
      sourceUrl: row.source_url ?? null,
      sourceLocator: row.source_locator ?? null, notes: row.notes ?? null
    });
    return {
      ...map(selected),
      requestedScope: scope,
      alternatives: result.rows.filter((r) => r !== selected && !Boolean(r.is_default)).map(map)
    };
  }

  async listActiveRuleProfiles(): Promise<RuleProfile[]> {
    const result = await this.db.query(
      `SELECT rp.*, it.code AS instrument_type_code, it.name AS instrument_type_name,
              rd.authority, rs.source_locator, rd.source_url, vpr.period_months
       FROM regulatory.v_active_rule_packs rp
       JOIN regulatory.instrument_types it ON it.id = rp.instrument_type_id
       LEFT JOIN regulatory.rule_pack_sources rps ON rps.rule_pack_id = rp.id AND rps.source_role = 'PRIMARY'
       LEFT JOIN regulatory.regulatory_documents rd ON rd.id = rps.document_id
       LEFT JOIN regulatory.regulatory_sections rs ON rs.id = rps.source_section_id
       LEFT JOIN LATERAL (
         SELECT period_months FROM regulatory.verification_period_rules p
         WHERE p.instrument_type_id = rp.instrument_type_id
           AND (p.effective_from IS NULL OR p.effective_from <= CURRENT_DATE)
           AND (p.effective_until IS NULL OR p.effective_until >= CURRENT_DATE)
         ORDER BY p.effective_from DESC NULLS LAST LIMIT 1
       ) vpr ON TRUE
       ORDER BY rp.code, rp.version`
    );
    return Promise.all(result.rows.map((row) => this.mapRulePackRow(row)));
  }

  async getRuleProfile(code: string, version?: string, includeStructuredPreview = false): Promise<RuleProfile | null> {
    if (!code) return null;
    const params: unknown[] = [code];
    let versionClause = "";
    if (version) { params.push(version); versionClause = "AND rp.version = $2"; }
    const statusClause = includeStructuredPreview
      ? "rp.status IN ('ACTIVE','REVIEWED','STRUCTURED')"
      : "rp.status = 'ACTIVE'";
    const result = await this.db.query(
      `SELECT rp.*, it.code AS instrument_type_code, it.name AS instrument_type_name,
              rd.authority, rs.source_locator, rd.source_url, vpr.period_months
       FROM regulatory.rule_packs rp
       JOIN regulatory.instrument_types it ON it.id = rp.instrument_type_id
       LEFT JOIN regulatory.rule_pack_sources rps ON rps.rule_pack_id = rp.id AND rps.source_role = 'PRIMARY'
       LEFT JOIN regulatory.regulatory_documents rd ON rd.id = rps.document_id
       LEFT JOIN regulatory.regulatory_sections rs ON rs.id = rps.source_section_id
       LEFT JOIN LATERAL (
         SELECT period_months FROM regulatory.verification_period_rules p
         WHERE p.instrument_type_id = rp.instrument_type_id
           AND (p.effective_from IS NULL OR p.effective_from <= CURRENT_DATE)
           AND (p.effective_until IS NULL OR p.effective_until >= CURRENT_DATE)
         ORDER BY p.effective_from DESC NULLS LAST LIMIT 1
       ) vpr ON TRUE
       WHERE rp.code = $1 ${versionClause} AND ${statusClause}
         AND (rp.effective_from IS NULL OR rp.effective_from <= CURRENT_DATE)
         AND (rp.effective_until IS NULL OR rp.effective_until >= CURRENT_DATE)
       ORDER BY CASE rp.status WHEN 'ACTIVE' THEN 0 WHEN 'REVIEWED' THEN 1 ELSE 2 END,
                rp.effective_from DESC NULLS LAST, rp.version DESC LIMIT 1`, params
    );
    return result.rows[0] ? this.mapRulePackRow(result.rows[0]) : null;
  }

  async getActiveRuleProfile(code: string, version?: string): Promise<RuleProfile | null> {
    if (!code) return null;
    const params: unknown[] = [code];
    let versionClause = "";
    if (version) { params.push(version); versionClause = "AND rp.version = $2"; }
    const result = await this.db.query(
      `SELECT rp.*, it.code AS instrument_type_code, it.name AS instrument_type_name,
              rd.authority, rs.source_locator, rd.source_url, vpr.period_months
       FROM regulatory.rule_packs rp
       JOIN regulatory.instrument_types it ON it.id = rp.instrument_type_id
       LEFT JOIN regulatory.rule_pack_sources rps ON rps.rule_pack_id = rp.id AND rps.source_role = 'PRIMARY'
       LEFT JOIN regulatory.regulatory_documents rd ON rd.id = rps.document_id
       LEFT JOIN regulatory.regulatory_sections rs ON rs.id = rps.source_section_id
       LEFT JOIN LATERAL (
         SELECT period_months FROM regulatory.verification_period_rules p
         WHERE p.instrument_type_id = rp.instrument_type_id
           AND (p.effective_from IS NULL OR p.effective_from <= CURRENT_DATE)
           AND (p.effective_until IS NULL OR p.effective_until >= CURRENT_DATE)
         ORDER BY p.effective_from DESC NULLS LAST LIMIT 1
       ) vpr ON TRUE
       WHERE rp.code = $1 ${versionClause}
         AND rp.status = 'ACTIVE'
         AND (rp.effective_from IS NULL OR rp.effective_from <= CURRENT_DATE)
         AND (rp.effective_until IS NULL OR rp.effective_until >= CURRENT_DATE)
       ORDER BY rp.effective_from DESC NULLS LAST, rp.version DESC LIMIT 1`, params
    );
    return result.rows[0] ? this.mapRulePackRow(result.rows[0]) : null;
  }

  async officerPlan(rulePackCode: string, version?: string, includeStructuredPreview = false): Promise<RegulatoryOfficerPlan> {
    const params: unknown[] = [rulePackCode];
    let versionClause = "";
    if (version) { params.push(version); versionClause = "AND rp.version = $2"; }
    const statusClause = includeStructuredPreview ? "rp.status IN ('ACTIVE','REVIEWED','STRUCTURED')" : "rp.status='ACTIVE'";
    const pack = await this.db.query(
      `SELECT rp.id,rp.code,rp.version,rp.name,rp.legal_status,rp.status,rp.coverage_level,
              rp.requires_authority_review,it.code AS instrument_type_code,it.name AS instrument_type_name,
              c.server_evaluator_ready
       FROM regulatory.rule_packs rp
       JOIN regulatory.instrument_types it ON it.id=rp.instrument_type_id
       LEFT JOIN regulatory.rule_pack_coverage c ON c.rule_pack_id=rp.id
       WHERE rp.code=$1 ${versionClause} AND ${statusClause}
       ORDER BY CASE rp.status WHEN 'ACTIVE' THEN 0 WHEN 'REVIEWED' THEN 1 ELSE 2 END,
                rp.effective_from DESC NULLS LAST,rp.version DESC LIMIT 1`, params
    );
    if (!pack.rows[0]) throw new NotFoundException(`No ${includeStructuredPreview ? "structured/reviewed/active" : "active"} regulatory rule pack ${rulePackCode}${version ? `@${version}` : ""}.`);
    return this.buildOfficerPlan(pack.rows[0]);
  }

  async officerPlanByInstrumentType(typeCode: string, includeStructuredPreview = true) {
    const pack = await this.resolveRulePackForInstrumentType(typeCode, includeStructuredPreview);
    if (!pack) throw new NotFoundException(`No regulatory rule pack is available for ${this.canonicalInstrumentTypeCode(typeCode)}.`);
    return this.officerPlan(pack.code, pack.version, includeStructuredPreview);
  }

  async rulePackDetails(rulePackCode: string, version?: string, includeStructuredPreview = true) {
    const plan = await this.officerPlan(rulePackCode, version, includeStructuredPreview);
    const requirements = await this.db.query(
      `SELECT rr.*,rs.source_locator FROM regulatory.regulatory_requirements rr
       LEFT JOIN regulatory.regulatory_sections rs ON rs.id=rr.source_section_id
       WHERE rr.rule_pack_id=$1 ORDER BY rr.sequence_no,rr.code`, [plan.rulePackId]
    );
    const limits = await this.db.query(
      `SELECT mlr.*,rs.source_locator FROM regulatory.metrological_limit_rules mlr
       LEFT JOIN regulatory.regulatory_sections rs ON rs.id=mlr.source_section_id
       WHERE mlr.rule_pack_id=$1 ORDER BY mlr.test_definition_id,mlr.code`, [plan.rulePackId]
    );
    const tolerances = await this.db.query(
      `SELECT tr.*,rs.source_locator FROM regulatory.tolerance_rules tr
       LEFT JOIN regulatory.regulatory_sections rs ON rs.id=tr.source_section_id
       WHERE tr.rule_pack_id=$1 ORDER BY tr.test_definition_id,tr.band_index,tr.code`, [plan.rulePackId]
    );
    const standards = await this.db.query(
      `SELECT tsr.*,rs.source_locator FROM regulatory.test_standard_requirements tsr
       LEFT JOIN regulatory.regulatory_sections rs ON rs.id=tsr.source_section_id
       WHERE tsr.rule_pack_id=$1 ORDER BY tsr.test_definition_id,tsr.id`, [plan.rulePackId]
    );
    const sources = await this.db.query(
      `SELECT d.id,d.title,d.notification_number,d.publication_date,d.effective_from,d.source_url,
              rps.source_role,rs.source_locator
       FROM regulatory.rule_pack_sources rps
       JOIN regulatory.regulatory_documents d ON d.id=rps.document_id
       LEFT JOIN regulatory.regulatory_sections rs ON rs.id=rps.source_section_id
       WHERE rps.rule_pack_id=$1 ORDER BY rps.source_role,d.publication_date`, [plan.rulePackId]
    );
    const evaluationRules = await this.db.query(
      `SELECT er.*,td.code AS test_code,rs.source_locator FROM regulatory.evaluation_rules er
       JOIN regulatory.test_definitions td ON td.id=er.test_definition_id
       LEFT JOIN regulatory.regulatory_sections rs ON rs.id=er.source_section_id
       WHERE er.rule_pack_id=$1 ORDER BY er.test_definition_id,er.code`, [plan.rulePackId]
    );
    return {
      ...plan,
      parameters: await this.parameterDefinitions(plan.instrumentTypeCode),
      verificationPeriod: await this.verificationPeriod(plan.instrumentTypeCode),
      requirements: requirements.rows.map((r) => ({
        code:r.code,type:r.requirement_type,title:r.title,text:r.requirement_text,mandatory:Boolean(r.mandatory),
        evaluationMode:r.evaluation_mode,sequenceNo:Number(r.sequence_no),sourceLocator:r.source_locator??null
      })),
      limits: limits.rows.map((r) => ({
        code:r.code,testDefinitionId:r.test_definition_id??null,criterion:r.criterion,
        condition:parseJson(r.condition_json,{}),limit:parseJson(r.limit_json,{}),stage:r.verification_stage,
        reviewStatus:r.review_status,sourceLocator:r.source_locator??null,notes:r.notes??null
      })),
      tolerances: tolerances.rows.map((r) => ({
        code:r.code,testDefinitionId:r.test_definition_id??null,accuracyClass:r.accuracy_class??null,
        bandIndex:r.band_index==null?null:Number(r.band_index),lowerBound:r.lower_bound==null?null:Number(r.lower_bound),
        lowerInclusive:Boolean(r.lower_inclusive),upperBound:r.upper_bound==null?null:Number(r.upper_bound),
        upperInclusive:Boolean(r.upper_inclusive),boundBasis:r.bound_basis,mpeFactor:r.mpe_factor==null?null:Number(r.mpe_factor),
        mpeExpression:r.mpe_expression??null,resultUnit:r.result_unit??null,stage:r.verification_stage,sourceLocator:r.source_locator??null
      })),
      standards: standards.rows.map((r)=>({
        id:r.id,testDefinitionId:r.test_definition_id??null,standardType:r.standard_type,minimumClass:r.minimum_class??null,
        capacityRequirement:parseJson(r.capacity_requirement_json,{}),quantity:r.quantity==null?null:Number(r.quantity),
        sourceLocator:r.source_locator??null,notes:r.notes??null
      })),
      sources: sources.rows.map((r)=>({
        id:r.id,title:r.title,notificationNumber:r.notification_number??null,
        publicationDate:r.publication_date?String(r.publication_date).slice(0,10):null,
        effectiveFrom:r.effective_from?String(r.effective_from).slice(0,10):null,
        sourceUrl:r.source_url,sourceRole:r.source_role,sourceLocator:r.source_locator??null
      })),
      evaluationRules: evaluationRules.rows.map((r)=>({
        code:r.code,testDefinitionId:r.test_definition_id,testCode:r.test_code,operator:r.operator,
        config:parseJson(r.config_json,{}),reviewStatus:r.review_status,
        sourceLocator:r.source_locator??null,notes:r.notes??null
      }))
    };
  }

  async validateNawiInstrument(instrument: Pick<Instrument, "type"|"capacityValue"|"capacityUnit"|"minimumCapacityValue"|"verificationScaleInterval"|"scaleInterval"|"accuracyClass">) {
    const max = Number(instrument.capacityValue), min = Number(instrument.minimumCapacityValue), e = Number(instrument.verificationScaleInterval), d = Number(instrument.scaleInterval);
    const unit = String(instrument.capacityUnit ?? "");
    const accuracyClass = String(instrument.accuracyClass ?? "").trim().toUpperCase();
    if (![max,min,e,d].every(Number.isFinite) || max <= 0 || min < 0 || e <= 0 || d <= 0) throw new BadRequestException("NAWI metrology values must be finite and positive where required.");
    const unitRow = await this.db.query("SELECT to_canonical_factor,to_canonical_offset FROM regulatory.units WHERE code=$1 AND dimension='MASS' AND active=TRUE", [unit]);
    if (!unitRow.rows[0]) throw new BadRequestException(`Unsupported mass unit ${unit}.`);
    const factor = Number(unitRow.rows[0].to_canonical_factor ?? 1), offset = Number(unitRow.rows[0].to_canonical_offset ?? 0);
    const maxKg=max*factor+offset, minKg=min*factor+offset, eKg=e*factor, dKg=d*factor, eGrams=eKg*1000, n=maxKg/eKg;
    if (dKg > eKg + 1e-12) throw new BadRequestException("NAWI scale interval (d) cannot exceed verification scale interval (e).");
    const pack = await this.db.query("SELECT * FROM regulatory.resolve_active_rule_pack('NAWI', CURRENT_DATE)");
    if (!pack.rows[0]) throw new BadRequestException("No ACTIVE NAWI regulatory rule pack is available.");
    const rules = await this.db.query("SELECT * FROM regulatory.classification_rules WHERE rule_pack_id=$1 AND accuracy_class=$2 ORDER BY sequence_no", [pack.rows[0].rule_pack_id, accuracyClass]);
    let matched=false, minRequiredKg=0;
    for (const row of rules.rows) {
      const c = parseJson(row.condition_json, {} as Record<string, unknown>) as any;
      const inEMin = c.e_min_g == null || eGrams + 1e-12 >= Number(c.e_min_g);
      const inEMax = c.e_max_g == null || eGrams <= Number(c.e_max_g) + 1e-12;
      const inNMin = c.n_min == null || n + 1e-9 >= Number(c.n_min);
      const inNMax = c.n_max == null || n <= Number(c.n_max) + 1e-9;
      const required = Number(c.min_capacity_multiple_e ?? 0) * eKg;
      if (inEMin && inEMax && inNMin && inNMax && minKg + 1e-12 >= required) { matched=true; minRequiredKg=required; break; }
    }
    if (!matched) throw new BadRequestException(`NAWI Max/e, Min/e or e does not satisfy the active Table 17 rule data for Class ${accuracyClass}.`);
    return { rulePackId: pack.rows[0].rule_pack_id, rulePackCode: pack.rows[0].rule_pack_code, rulePackVersion: pack.rows[0].rule_pack_version, accuracyClass, maxKg, minKg, eKg, eGrams, dKg, verificationIntervals:n, minimumCapacityRequiredKg:minRequiredKg };
  }

  async materializeNawiProfile(base: RuleProfile, instrument: Pick<Instrument, "type"|"capacityValue"|"capacityUnit"|"minimumCapacityValue"|"verificationScaleInterval"|"scaleInterval"|"accuracyClass">): Promise<RuleProfile> {
    const v = await this.validateNawiInstrument(instrument);
    const bands = await this.db.query(
      `SELECT * FROM regulatory.tolerance_rules WHERE rule_pack_id=$1 AND accuracy_class=$2 AND bound_basis='LOAD_E' AND verification_stage IN ('BOTH','VERIFICATION') ORDER BY band_index`,
      [v.rulePackId, v.accuracyClass]
    );
    if (!bands.rows.length) throw new BadRequestException(`No Table 20 tolerance data is available for Class ${v.accuracyClass}.`);
    const minIntervals=v.minKg/v.eKg;
    const candidates=[minIntervals, v.verificationIntervals];
    for (const b of bands.rows) if (b.upper_bound != null) { candidates.push(Number(b.upper_bound)); candidates.push(Number(b.upper_bound)+1); }
    const intervals=Array.from(new Set(candidates.map(x=>Math.round(x))))
      .filter(x=>x>=Math.ceil(minIntervals-1e-9) && x<=v.verificationIntervals).sort((a,b)=>a-b);
    const points=[] as Array<{code:string;label:string;nominalValueKg:number;allowedErrorGrams:number}>;
    for (const [idx, iv] of intervals.entries()) {
      const tol=await this.db.query("SELECT * FROM regulatory.resolve_tolerance_rule_by_id($1,$2,$3,'VERIFICATION')", [v.rulePackId,v.accuracyClass,iv]);
      if (!tol.rows[0]) throw new BadRequestException(`No tolerance band matches ${iv}e for Class ${v.accuracyClass}.`);
      const nominal=Number((iv*v.eKg).toPrecision(12));
      const allowed=Number(tol.rows[0].mpe_factor)*v.eKg*1000;
      points.push({code:`MPE-${String(idx+1).padStart(2,'0')}`,label:`${nominal} kg MPE boundary point`,nominalValueKg:nominal,allowedErrorGrams:allowed});
    }
    const plan=await this.officerPlan(base.code,base.version);
    return {
      ...base,
      name:`${base.name} · Class ${v.accuracyClass} · Max ${v.maxKg} kg`,
      dynamicPoints:true,
      template: plan.tests.map(t=>({ code:t.code, label:t.name, kind:t.testType==='MEASUREMENT'?'MEASUREMENT':'CHECKLIST', required:t.required, ...(t.code==='INDICATION_ERROR'?{points}:{}) })),
      points:points.map(p=>({nominalValueKg:p.nominalValueKg,allowedErrorGrams:p.allowedErrorGrams}))
    };
  }

  private async buildOfficerPlan(p: any): Promise<RegulatoryOfficerPlan> {
    const tests = await this.db.query(
      `SELECT td.*, rs.source_locator FROM regulatory.test_definitions td
       LEFT JOIN regulatory.regulatory_sections rs ON rs.id=td.source_section_id
       WHERE td.rule_pack_id=$1 ORDER BY td.sequence_no`, [p.id]
    );
    const inputs = await this.db.query(
      `SELECT ti.* FROM regulatory.test_input_definitions ti
       JOIN regulatory.test_definitions td ON td.id=ti.test_definition_id
       WHERE td.rule_pack_id=$1 ORDER BY td.sequence_no,ti.sequence_no`, [p.id]
    );
    const steps = await this.db.query(
      `SELECT ts.*,td.code AS test_code,rs.source_locator FROM regulatory.test_steps ts
       JOIN regulatory.test_definitions td ON td.id=ts.test_definition_id
       LEFT JOIN regulatory.regulatory_sections rs ON rs.id=ts.source_section_id
       WHERE td.rule_pack_id=$1 ORDER BY td.sequence_no,ts.sequence_no`, [p.id]
    );
    const metrologicalLimits = await this.db.query(
      `SELECT mlr.*,rs.source_locator FROM regulatory.metrological_limit_rules mlr
       LEFT JOIN regulatory.regulatory_sections rs ON rs.id=mlr.source_section_id
       WHERE mlr.rule_pack_id=$1 AND mlr.test_definition_id IS NOT NULL
       ORDER BY mlr.test_definition_id,mlr.code`, [p.id]
    );
    const tolerances = await this.db.query(
      `SELECT tr.*,rs.source_locator FROM regulatory.tolerance_rules tr
       LEFT JOIN regulatory.regulatory_sections rs ON rs.id=tr.source_section_id
       WHERE tr.rule_pack_id=$1 AND tr.test_definition_id IS NOT NULL
       ORDER BY tr.test_definition_id,tr.band_index,tr.code`, [p.id]
    );
    const byTest = new Map<string, RegulatoryTestInputPlan[]>();
    for (const row of inputs.rows) {
      const list = byTest.get(row.test_definition_id) ?? [];
      list.push({ code: row.code, label: row.label, dataType: row.data_type, canonicalUnit: row.canonical_unit ?? null, required: Boolean(row.required), sequenceNo: Number(row.sequence_no), constraints: parseJson(row.constraints_json,{}) });
      byTest.set(row.test_definition_id, list);
    }
    const stepsByTest = new Map<string, RegulatoryTestPlanItem["steps"]>();
    for (const row of steps.rows) {
      const list = stepsByTest.get(row.test_definition_id) ?? [];
      list.push({ code:row.code,sequenceNo:Number(row.sequence_no),instruction:row.instruction,expectedObservation:row.expected_observation??null,evaluationHint:row.evaluation_hint??null,sourceLocator:row.source_locator??null });
      stepsByTest.set(row.test_definition_id,list);
    }
    const criteriaByTest = new Map<string, NonNullable<RegulatoryTestPlanItem["criteria"]>>();
    for (const row of metrologicalLimits.rows) {
      const list = criteriaByTest.get(row.test_definition_id) ?? [];
      list.push({ kind:"METROLOGICAL_LIMIT", code:row.code, criterion:row.criterion??null, condition:parseJson(row.condition_json,{}), limit:parseJson(row.limit_json,{}), stage:row.verification_stage??null, reviewStatus:row.review_status??null, sourceLocator:row.source_locator??null });
      criteriaByTest.set(row.test_definition_id,list);
    }
    for (const row of tolerances.rows) {
      const list = criteriaByTest.get(row.test_definition_id) ?? [];
      list.push({ kind:"TOLERANCE", code:row.code, criterion:null, condition:{ accuracyClass:row.accuracy_class??null, lowerBound:row.lower_bound==null?null:Number(row.lower_bound), upperBound:row.upper_bound==null?null:Number(row.upper_bound), boundBasis:row.bound_basis }, limit:{ mpeFactor:row.mpe_factor==null?null:Number(row.mpe_factor) }, mpeExpression:row.mpe_expression??null, resultUnit:row.result_unit??null, stage:row.verification_stage??null, reviewStatus:"REVIEWED", sourceLocator:row.source_locator??null });
      criteriaByTest.set(row.test_definition_id,list);
    }
    return {
      rulePackId: p.id, code: p.code, version: p.version, name: p.name,
      instrumentTypeCode: p.instrument_type_code, instrumentTypeName:p.instrument_type_name,
      status:p.status, coverageLevel:p.coverage_level, legalStatus: p.legal_status,
      sourceDerived: p.legal_status === 'SOURCE_DERIVED',
      executable: p.status === 'ACTIVE' && Boolean(p.server_evaluator_ready),
      authorityReviewRequired:Boolean(p.requires_authority_review),
      tests: tests.rows.map((row) => ({
        id: row.id, code: row.code, name: row.name, testType: row.test_type, sequenceNo: Number(row.sequence_no),
        required: Boolean(row.required), performedBy: row.performed_by, evaluationMode: row.evaluation_mode,
        instructions: row.instructions ?? null, sourceLocator: row.source_locator ?? null,
        inputs: byTest.get(row.id) ?? [], steps: stepsByTest.get(row.id) ?? [], criteria: criteriaByTest.get(row.id) ?? []
      }))
    };
  }

  private async mapRulePackRow(row: any): Promise<RuleProfile> {
    const tests = await this.db.query("SELECT code,name,test_type,required FROM regulatory.test_definitions WHERE rule_pack_id=$1 ORDER BY sequence_no", [row.id]);
    const sourceRef = row.source_locator ?? null;
    return {
      code: row.code,
      version: row.version,
      name: row.name,
      instrumentType: row.instrument_type_code === 'NAWI' ? 'NON_AUTOMATIC_WEIGHING_INSTRUMENT' : row.instrument_type_code,
      authority: row.authority ?? 'Department of Consumer Affairs, Government of India',
      sourceReference: sourceRef,
      effectiveFrom: row.effective_from ? new Date(row.effective_from).toISOString() : new Date(0).toISOString(),
      effectiveUntil: row.effective_until ? new Date(row.effective_until).toISOString() : null,
      legalStatus: row.legal_status === 'SOURCE_DERIVED' ? 'SOURCE_DERIVED_PROFILE' : 'CONFIGURED_AUTHORITY_PROFILE',
      sourceUrl: row.source_url ?? 'https://consumeraffairs.gov.in/pages/legal-metrology-act',
      schedule: row.instrument_type_code === 'NAWI' ? 'Seventh Schedule' : null,
      heading: row.instrument_type_code === 'NAWI' ? 'Heading A' : null,
      dynamicPoints: row.instrument_type_code === 'NAWI',
      disclaimer: row.notes ?? 'Phoenix regulatory data is source-derived and must not be treated as a substitute for statutory verification by authorized personnel.',
      validityMonths: Number(row.period_months ?? 12),
      template: tests.rows.map((t) => ({ code:t.code, label:t.name, kind:t.test_type==='MEASUREMENT'?'MEASUREMENT':'CHECKLIST', required:Boolean(t.required) })),
      points: []
    } as RuleProfile;
  }
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (value == null) return fallback;
  if (typeof value === "string") {
    try { return JSON.parse(value) as T; } catch { return fallback; }
  }
  return value as T;
}

function validateParameterValue(def: any, value: unknown) {
  const type = String(def.data_type);
  const validation = parseJson<Record<string, any>>(def.validation_json, {});
  if (["NUMBER","INTEGER"].includes(type)) {
    const n = Number(value);
    if (!Number.isFinite(n)) throw new BadRequestException(`${def.label} must be numeric.`);
    if (type === "INTEGER" && !Number.isInteger(n)) throw new BadRequestException(`${def.label} must be an integer.`);
    if (validation.min != null && n < Number(validation.min)) throw new BadRequestException(`${def.label} must be at least ${validation.min}.`);
    if (validation.max != null && n > Number(validation.max)) throw new BadRequestException(`${def.label} must not exceed ${validation.max}.`);
    if (validation.gte != null && n < Number(validation.gte)) throw new BadRequestException(`${def.label} must be at least ${validation.gte}.`);
    if (validation.gt != null && n <= Number(validation.gt)) throw new BadRequestException(`${def.label} must be greater than ${validation.gt}.`);
    if (validation.lte != null && n > Number(validation.lte)) throw new BadRequestException(`${def.label} must not exceed ${validation.lte}.`);
    if (validation.lt != null && n >= Number(validation.lt)) throw new BadRequestException(`${def.label} must be less than ${validation.lt}.`);
  } else if (type === "BOOLEAN") {
    if (typeof value !== "boolean") throw new BadRequestException(`${def.label} must be true or false.`);
  } else if (type === "ENUM") {
    const allowed = parseJson<unknown[]>(def.enum_values_json, []).map(String);
    if (allowed.length && !allowed.includes(String(value))) throw new BadRequestException(`${def.label} must be one of: ${allowed.join(", ")}.`);
  } else if (type === "DATE") {
    const d = new Date(String(value));
    if (Number.isNaN(d.getTime())) throw new BadRequestException(`${def.label} must be a valid date.`);
  } else {
    const text = String(value);
    if (validation.minLength != null && text.length < Number(validation.minLength)) throw new BadRequestException(`${def.label} is too short.`);
    if (validation.maxLength != null && text.length > Number(validation.maxLength)) throw new BadRequestException(`${def.label} is too long.`);
  }
}

function parameterColumns(type: string, value: unknown) {
  if (["NUMBER","INTEGER"].includes(type)) return { numeric:Number(value), text:null, boolean:null, date:null };
  if (type === "BOOLEAN") return { numeric:null, text:null, boolean:Boolean(value), date:null };
  if (type === "DATE") return { numeric:null, text:null, boolean:null, date:String(value).slice(0,10) };
  return { numeric:null, text:String(value), boolean:null, date:null };
}
