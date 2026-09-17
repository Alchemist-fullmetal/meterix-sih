import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException
} from "@nestjs/common";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { networkInterfaces } from "node:os";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import {
  documentKinds,
  evidenceKinds,
  type ApplicationDocument,
  type ApplicationStatus,
  type AuditEvent,
  type Certificate,
  type CertificateSnapshot,
  type CertificateVerification,
  type DashboardSummary,
  type VerificationSummary,
  type DocumentChecklistItem,
  type DocumentKind,
  type EvidenceKind,
  type InspectionEvidence,
  type InspectionRecord,
  type Instrument,
  type OfflineInspectionJob,
  type OrganizationType,
  type RuleProfile,
  type User,
  type VerificationApplication
} from "@phoenix/contracts";
import {
  addUtcMonths,
  canTransition,
  canonicalCertificatePayload,
  canonicalJson,
  evaluateInspection,
  sha256Canonical,
  validateNawiInstrument
} from "@phoenix/core";
import type { RequestUser } from "./auth";
import { DatabaseService, type QueryableClient } from "./database.service";
import {
  AdminVerifyInspectionDto,
  CompleteInspectionDto,
  FinalizeDynamicInspectionDto,
  InspectionDecisionDto,
  SaveInspectionTestResultDto,
  CreateApplicationDto,
  CreateInstrumentDto,
  LegacyUploadApplicationDocumentDto,
  OfflineSyncDto,
  ReviewApplicationDocumentDto
} from "./dto";
import { PolicyService } from "./policy.service";
import { StorageService } from "./storage.service";
import { RegulatoryService } from "./regulatory.service";
import { evaluateGenericRule, type GenericEvaluationRule } from "./generic-rule-evaluator";

interface UploadedFileLike {
  originalname: string;
  mimetype?: string;
  buffer: Buffer;
}

function deriveMeasurementSummary(inputDefinitions: Array<{ code: string; label?: string; constraints?: Record<string, unknown> }>, inputs: Record<string, unknown>) {
  const finite = (key: string) => { const n = Number(inputs[key]); return Number.isFinite(n) ? n : null; };
  const role = (value: string) => inputDefinitions.filter((item) => String(item.constraints?.summaryRole ?? "").toUpperCase() === value);
  const metrics: Array<Record<string, unknown>> = [];

  const references = role("REFERENCE");
  const observed = role("OBSERVED");
  const pairCount = Math.min(references.length, observed.length);
  for (let i = 0; i < pairCount; i++) {
    const ref = references[i];
    const obs = observed[i];
    const reference = finite(ref.code);
    const actual = finite(obs.code);
    if (reference == null || actual == null) continue;
    const difference = actual - reference;
    metrics.push({
      metric: "OBSERVED_MINUS_REFERENCE",
      label: `${obs.label ?? obs.code} − ${ref.label ?? ref.code}`,
      reference,
      observed: actual,
      difference,
      absoluteDifference: Math.abs(difference),
      percentError: reference === 0 ? null : Math.abs(difference / reference * 100)
    });
  }

  const readings = role("READING").map((item) => ({ item, value: finite(item.code) })).filter((row): row is { item: { code: string; label?: string; constraints?: Record<string, unknown> }; value: number } => row.value != null);
  if (readings.length >= 2) {
    const values = readings.map((row) => row.value);
    metrics.push({ metric: "REPEATABILITY_SPREAD", label: "Repeatability / range spread", readings: values, spread: Math.max(...values) - Math.min(...values) });
  }

  const compareRoles: Array<[string, string, string]> = [
    ["CENTER", "OFFSET", "OFFSET_MINUS_CENTER"],
    ["BEFORE", "AFTER", "AFTER_MINUS_BEFORE"],
    ["INITIAL", "FINAL", "FINAL_MINUS_INITIAL"]
  ];
  for (const [aRole, bRole, metric] of compareRoles) {
    const a = role(aRole)[0], b = role(bRole)[0];
    if (!a || !b) continue;
    const av = finite(a.code), bv = finite(b.code);
    if (av == null || bv == null) continue;
    const difference = bv - av;
    metrics.push({ metric, label: `${b.label ?? b.code} − ${a.label ?? a.code}`, reference: av, observed: bv, difference, absoluteDifference: Math.abs(difference), percentError: av === 0 ? null : Math.abs(difference / av * 100) });
  }

  return metrics.length ? { metrics } : null;
}

@Injectable()
export class RegistryService {
  constructor(
    private readonly db: DatabaseService,
    private readonly policy: PolicyService,
    private readonly storage: StorageService,
    private readonly regulatory: RegulatoryService
  ) {}

  async dashboard(user: RequestUser): Promise<DashboardSummary> {
    const instruments = await this.listInstruments(user);
    const applications = await this.listApplications(user);
    const certificates = await this.listCertificates(user);
    const now = Date.now();
    const nearExpiryMs = Number(process.env.NEAR_EXPIRY_DAYS ?? 45) * 86400000;
    const activeStatuses: ApplicationStatus[] = [
      "DRAFT", "SUBMITTED", "UNDER_REVIEW", "RETURNED_FOR_CORRECTION", "READY_TO_SCHEDULE",
      "SCHEDULED", "ASSIGNED", "INSPECTION_IN_PROGRESS", "INSPECTION_COMPLETED", "PASSED", "CERTIFICATE_PENDING"
    ];
    const needsActionStatuses: ApplicationStatus[] = user.role === "OWNER"
      ? ["DRAFT", "RETURNED_FOR_CORRECTION"]
      : user.role === "OFFICER"
        ? ["SUBMITTED", "UNDER_REVIEW", "ASSIGNED", "INSPECTION_IN_PROGRESS"]
        : ["SUBMITTED", "UNDER_REVIEW", "READY_TO_SCHEDULE", "SCHEDULED", "PASSED", "CERTIFICATE_PENDING"];
    return {
      instruments: instruments.length,
      activeApplications: applications.filter((item) => activeStatuses.includes(item.status)).length,
      inspectionsDue: applications.filter((item) => item.scheduledFor && new Date(item.scheduledFor).getTime() <= now + 86400000 && !["CERTIFIED", "INSPECTION_FAILED", "WITHDRAWN"].includes(item.status)).length,
      certificates: certificates.filter((item) => item.status === "VALID" && new Date(item.validUntil).getTime() > now).length,
      pendingReview: applications.filter((item) => ["SUBMITTED", "UNDER_REVIEW"].includes(item.status)).length,
      needsAction: applications.filter((item) => needsActionStatuses.includes(item.status)).length,
      expiringSoon: certificates.filter((item) => item.status === "VALID" && new Date(item.validUntil).getTime() > now && new Date(item.validUntil).getTime() - now <= nearExpiryMs).length,
      offlineAvailableJobs: user.role === "OFFICER" ? applications.filter((item) => item.assignedOfficerId === user.id && ["ASSIGNED", "INSPECTION_IN_PROGRESS"].includes(item.status)).length : 0,
      recentApplications: applications.slice(0, 6)
    };
  }

  async listInstruments(user: RequestUser): Promise<Instrument[]> {
    const params: unknown[] = [];
    let where = "";
    if (user.role === "OWNER") {
      params.push(user.organizationId);
      where = "WHERE i.organization_id = $1";
    } else if (user.role === "OFFICER") {
      params.push(user.jurisdictionId, user.organizationId);
      where = `WHERE i.jurisdiction_id = $1 AND EXISTS (
        SELECT 1 FROM verification_scopes vs
        WHERE vs.organization_id = $2
          AND vs.instrument_type = ANY(ARRAY[
            COALESCE(i.regulatory_type_code, i.type), i.type,
            CASE WHEN COALESCE(i.regulatory_type_code, i.type)='NAWI' THEN 'NON_AUTOMATIC_WEIGHING_INSTRUMENT' ELSE NULL END,
            CASE WHEN COALESCE(i.regulatory_type_code, i.type)='LIQUIDS_OTHER_THAN_WATER' THEN 'FUEL_DISPENSER' ELSE NULL END,
            CASE WHEN COALESCE(i.regulatory_type_code, i.type)='LENGTH_MEASURES_NON_FLEXIBLE' THEN 'LENGTH_MEASURE' ELSE NULL END,
            CASE WHEN COALESCE(i.regulatory_type_code, i.type)='LIQUID_CAPACITY_MEASURES' THEN 'CAPACITY_MEASURE' ELSE NULL END
          ]::text[])
          AND vs.jurisdiction_id = i.jurisdiction_id
          AND vs.can_verify = TRUE AND vs.effective_from <= NOW() AND (vs.effective_until IS NULL OR vs.effective_until > NOW())
      )`;
    } else {
      params.push(user.jurisdictionId);
      where = "WHERE i.jurisdiction_id = $1";
    }
    const result = await this.db.query(
      `SELECT i.* FROM instruments i ${where} ORDER BY i.created_at DESC`,
      params
    );
    return result.rows.map(mapInstrument);
  }

  async createInstrument(dto: CreateInstrumentDto, user: RequestUser): Promise<Instrument> {
    if (user.role !== "OWNER") throw new ForbiddenException("Only business owners can register instruments.");
    const organization = await this.db.query(
      `SELECT jurisdiction_id, jurisdiction_status, active FROM organizations WHERE id = $1`,
      [user.organizationId]
    );
    const org = organization.rows[0];
    if (!org?.active) throw new ForbiddenException("Your business organization is disabled.");

    const regulatoryTypeCode = this.regulatory.canonicalInstrumentTypeCode(dto.type, dto.regulatoryTypeCode);
    let regulatoryParameters: Record<string, string | number | boolean | null> = { ...(dto.regulatoryParameters ?? {}) };

    let jurisdiction: { id: string; code: string } | null = null;
    if (org.jurisdiction_status === "ASSIGNED" && org.jurisdiction_id) {
      const resolvedJurisdiction = await this.resolveJurisdiction(dto.district, dto.state);
      if (org.jurisdiction_id !== resolvedJurisdiction.id) {
        throw new BadRequestException("The installation location is outside the business organization's assigned Legal Metrology jurisdiction. Contact the department before registering this instrument at that location.");
      }
      jurisdiction = { id: resolvedJurisdiction.id, code: resolvedJurisdiction.code };
    }

    if (regulatoryTypeCode === "NAWI") {
      if (dto.capacityValue == null || !dto.capacityUnit || dto.minimumCapacityValue == null || dto.verificationScaleInterval == null || dto.scaleInterval == null || !dto.accuracyClass?.trim()) {
        throw new BadRequestException("NAWI registration requires maximum capacity, capacity unit, minimum capacity, verification scale interval (e), scale interval (d), and accuracy class.");
      }
      try {
        if (await this.regulatory.isAvailable()) {
          const validated = await this.regulatory.validateNawiInstrument({
            type: "NON_AUTOMATIC_WEIGHING_INSTRUMENT", capacityValue: dto.capacityValue, capacityUnit: dto.capacityUnit,
            minimumCapacityValue: dto.minimumCapacityValue, verificationScaleInterval: dto.verificationScaleInterval,
            scaleInterval: dto.scaleInterval, accuracyClass: dto.accuracyClass
          } as Instrument);
          regulatoryParameters = {
            ...regulatoryParameters,
            MAX_CAPACITY: validated.maxKg,
            MIN_CAPACITY: validated.minKg,
            VERIFICATION_SCALE_INTERVAL: validated.eKg,
            SCALE_INTERVAL: validated.dKg,
            ACCURACY_CLASS: validated.accuracyClass
          };
        } else {
          const validated = validateNawiInstrument({
            capacityValue: dto.capacityValue, capacityUnit: dto.capacityUnit, minimumCapacityValue: dto.minimumCapacityValue,
            verificationScaleInterval: dto.verificationScaleInterval, scaleInterval: dto.scaleInterval, accuracyClass: dto.accuracyClass
          });
          regulatoryParameters = {
            ...regulatoryParameters,
            MAX_CAPACITY: validated.maxKg,
            MIN_CAPACITY: validated.minKg,
            VERIFICATION_SCALE_INTERVAL: validated.eKg,
            SCALE_INTERVAL: validated.dKg,
            ACCURACY_CLASS: validated.accuracyClass
          };
        }
      } catch (error) {
        throw new BadRequestException(error instanceof Error ? error.message : "NAWI metrology fields are invalid.");
      }
    }

    const duplicate = await this.db.query("SELECT id FROM instruments WHERE LOWER(serial_number) = LOWER($1)", [dto.serialNumber.trim()]);
    if (duplicate.rows.length) throw new ConflictException(`Instrument with serial number ${dto.serialNumber.trim()} already exists.`);
    const id = `INST-${jurisdiction?.code ?? "PENDING"}-${randomUUID().slice(0, 8).toUpperCase()}`;
    await this.db.transaction(async (client) => {
      await client.query(
        `INSERT INTO instruments
         (id, organization_id, owner_name, establishment_name, type, regulatory_type_code, regulatory_parameters_json,
          manufacturer, model, serial_number, max_capacity, capacity_value, capacity_unit, minimum_capacity_value,
          verification_scale_interval, scale_interval, accuracy_class, model_approval_reference, location,
          installation_address, district, state, jurisdiction_id, created_by, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,NOW(),NOW())`,
        [id, user.organizationId, dto.ownerName.trim(), dto.establishmentName.trim(), dto.type, regulatoryTypeCode,
          canonicalJson(regulatoryParameters), dto.manufacturer.trim(), dto.model.trim(), dto.serialNumber.trim(),
          dto.maxCapacity?.trim() ?? null, dto.capacityValue ?? null, dto.capacityUnit?.trim() ?? null,
          dto.minimumCapacityValue ?? null, dto.verificationScaleInterval ?? null, dto.scaleInterval ?? null, dto.accuracyClass?.trim() ?? null,
          dto.modelApprovalReference?.trim() ?? null, dto.location.trim(), dto.installationAddress?.trim() ?? dto.location.trim(),
          dto.district.trim(), dto.state.trim(), jurisdiction?.id ?? null, user.id]
      );
      if (await this.regulatory.isAvailable()) {
        regulatoryParameters = await this.regulatory.validateAndStoreInstrumentParameters(client, id, regulatoryTypeCode, regulatoryParameters);
        await client.query("UPDATE instruments SET regulatory_parameters_json=$1::jsonb WHERE id=$2", [canonicalJson(regulatoryParameters), id]);
      }
      await this.auditWith(client, user, "INSTRUMENT_REGISTERED", "instrument", id, {
        serialNumber: dto.serialNumber.trim(),
        instrumentType: dto.type,
        regulatoryTypeCode,
        regulatoryParameters,
        jurisdictionId: jurisdiction?.id ?? null,
        jurisdictionStatus: org.jurisdiction_status
      });
    });
    return this.getInstrument(id, user);
  }

  async getInstrument(id: string, user: RequestUser): Promise<Instrument> {
    await this.policy.assertCanReadInstrument(id, user);
    const result = await this.db.query("SELECT * FROM instruments WHERE id = $1", [id]);
    if (!result.rows[0]) throw new NotFoundException("Instrument not found.");
    return mapInstrument(result.rows[0]);
  }

  async listApplications(user: RequestUser): Promise<VerificationApplication[]> {
    const params: unknown[] = [];
    let where = "";
    if (user.role === "OWNER") {
      params.push(user.organizationId);
      where = "WHERE i.organization_id = $1";
    } else if (user.role === "OFFICER") {
      params.push(user.jurisdictionId, user.organizationId);
      where = `WHERE a.jurisdiction_id = $1 AND EXISTS (
        SELECT 1 FROM verification_scopes vs
        WHERE vs.organization_id = $2
          AND vs.instrument_type = ANY(ARRAY[
            COALESCE(i.regulatory_type_code, i.type), i.type,
            CASE WHEN COALESCE(i.regulatory_type_code, i.type)='NAWI' THEN 'NON_AUTOMATIC_WEIGHING_INSTRUMENT' ELSE NULL END,
            CASE WHEN COALESCE(i.regulatory_type_code, i.type)='LIQUIDS_OTHER_THAN_WATER' THEN 'FUEL_DISPENSER' ELSE NULL END,
            CASE WHEN COALESCE(i.regulatory_type_code, i.type)='LENGTH_MEASURES_NON_FLEXIBLE' THEN 'LENGTH_MEASURE' ELSE NULL END,
            CASE WHEN COALESCE(i.regulatory_type_code, i.type)='LIQUID_CAPACITY_MEASURES' THEN 'CAPACITY_MEASURE' ELSE NULL END
          ]::text[])
          AND vs.jurisdiction_id = a.jurisdiction_id
          AND vs.can_verify = TRUE AND vs.effective_from <= NOW() AND (vs.effective_until IS NULL OR vs.effective_until > NOW())
      )`;
    } else {
      params.push(user.jurisdictionId);
      where = "WHERE a.jurisdiction_id = $1";
    }
    const result = await this.db.query(
      `${applicationSelectSql} ${where} ORDER BY a.updated_at DESC`,
      params
    );
    return result.rows.map(mapApplication);
  }

  async createApplication(dto: CreateApplicationDto, user: RequestUser): Promise<VerificationApplication> {
    if (!["OWNER", "ADMIN"].includes(user.role)) throw new ForbiddenException("Your role cannot create verification applications.");
    await this.policy.assertCanReadInstrument(dto.instrumentId, user);
    const instrumentResult = await this.db.query(
      `SELECT i.*, o.jurisdiction_status AS organization_jurisdiction_status, o.jurisdiction_id AS organization_jurisdiction_id
       FROM instruments i JOIN organizations o ON o.id = i.organization_id
       WHERE i.id = $1`,
      [dto.instrumentId]
    );
    const instrument = instrumentResult.rows[0];
    if (!instrument) throw new NotFoundException("Instrument not found.");
    if (user.role === "OWNER" && instrument.organization_id !== user.organizationId) throw new ForbiddenException("Instrument belongs to another organization.");
    if (instrument.organization_jurisdiction_status !== "ASSIGNED" || !instrument.organization_jurisdiction_id) {
      throw new BadRequestException("Legal Metrology jurisdiction assignment is pending. A verification application cannot be created until the organization has an assigned jurisdiction.");
    }
    if (!instrument.jurisdiction_id) {
      throw new BadRequestException("This instrument does not yet have an assigned Legal Metrology jurisdiction. Update the jurisdiction assignment before creating a verification application.");
    }
    if (instrument.jurisdiction_id !== instrument.organization_jurisdiction_id) {
      throw new BadRequestException("Instrument jurisdiction does not match the organization's assigned Legal Metrology jurisdiction.");
    }

    const id = `VER-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;
    await this.db.transaction(async (client) => {
      // Serialize application creation per instrument so a double click / parallel
      // browser request cannot create two active verification lifecycles.
      await client.query("SELECT id FROM instruments WHERE id = $1 FOR UPDATE", [dto.instrumentId]);
      const activeApplication = await client.query(
        `SELECT id,status FROM applications
         WHERE instrument_id=$1 AND status NOT IN ('CERTIFIED','WITHDRAWN','EXPIRED','INSPECTION_FAILED')
         ORDER BY created_at DESC LIMIT 1`,
        [dto.instrumentId]
      );
      if (activeApplication.rows[0]) {
        throw new ConflictException(`Instrument already has an active verification application (${activeApplication.rows[0].id}).`);
      }
      await client.query(
        `INSERT INTO applications
         (id, instrument_id, verification_type, status, jurisdiction_id, version, created_by, created_at, updated_at)
         VALUES ($1,$2,$3,'DRAFT',$4,1,$5,NOW(),NOW())`,
        [id, dto.instrumentId, dto.verificationType, instrument.jurisdiction_id, user.id]
      );
      await this.auditWith(client, user, "APPLICATION_CREATED", "application", id, {
        instrumentId: dto.instrumentId,
        verificationType: dto.verificationType,
        jurisdictionId: instrument.jurisdiction_id,
        jurisdictionDerivedServerSide: true
      });
    });
    return this.getApplication(id, user);
  }

  async getApplication(id: string, user: RequestUser): Promise<VerificationApplication> {
    await this.policy.assertCanReadApplication(id, user);
    const result = await this.db.query(`${applicationSelectSql} WHERE a.id = $1`, [id]);
    if (!result.rows[0]) throw new NotFoundException("Application not found.");
    return mapApplication(result.rows[0]);
  }

  async listApplicationDocuments(applicationId: string, user: RequestUser): Promise<ApplicationDocument[]> {
    await this.policy.assertCanReadApplication(applicationId, user);
    const result = await this.db.query(
      `SELECT d.*, uploader.display_name AS uploaded_by_name, reviewer.display_name AS reviewed_by_name
       FROM application_documents d
       LEFT JOIN users uploader ON uploader.id = d.uploaded_by
       LEFT JOIN users reviewer ON reviewer.id = d.reviewed_by
       WHERE d.application_id = $1 ORDER BY d.uploaded_at DESC`,
      [applicationId]
    );
    return result.rows.map(mapDocument);
  }

  async documentChecklist(applicationId: string, user: RequestUser): Promise<DocumentChecklistItem[]> {
    await this.policy.assertCanReadApplication(applicationId, user);
    const appResult = await this.db.query(
      `SELECT a.verification_type, i.type AS instrument_type, COALESCE(i.regulatory_type_code,i.type) AS regulatory_type_code
       FROM applications a JOIN instruments i ON i.id = a.instrument_id WHERE a.id = $1`,
      [applicationId]
    );
    const app = appResult.rows[0];
    if (!app) throw new NotFoundException("Application not found.");
    const requirements = await this.db.query(
      `SELECT DISTINCT ON (document_kind) * FROM document_requirements
       WHERE verification_type = $1
         AND (instrument_type = ANY($2::text[]) OR instrument_type = '*')
         AND effective_from <= NOW()
         AND (effective_until IS NULL OR effective_until > NOW())
       ORDER BY document_kind, CASE WHEN instrument_type = '*' THEN 1 ELSE 0 END, effective_from DESC`,
      [app.verification_type, regulatoryScopeCandidates(app.regulatory_type_code, app.instrument_type)]
    );
    const documents = await this.listApplicationDocuments(applicationId, user);
    return requirements.rows.map((requirement) => {
      const document = documents.find((item) => item.kind === requirement.document_kind) ?? null;
      return {
        kind: requirement.document_kind,
        required: Boolean(requirement.required),
        status: document?.status ?? "MISSING",
        requirementId: requirement.id,
        document
      } as DocumentChecklistItem;
    });
  }

  async uploadApplicationDocumentFile(applicationId: string, kind: DocumentKind, file: UploadedFileLike, user: RequestUser): Promise<ApplicationDocument> {
    if (!(documentKinds as readonly string[]).includes(String(kind))) {
      throw new BadRequestException("Invalid application document kind.");
    }
    const app = await this.policy.assertCanReadApplication(applicationId, user);
    if (!["OWNER", "ADMIN"].includes(user.role)) throw new ForbiddenException("Your role cannot upload application evidence.");
    // Evidence is mutable only while the application is with the business for
    // preparation/correction. Once submitted, scrutiny must operate on a stable
    // document set until the department explicitly returns the application.
    if (!["DRAFT", "RETURNED_FOR_CORRECTION"].includes(app.status as ApplicationStatus)) {
      throw new BadRequestException("Application evidence can only be uploaded or replaced while the application is a draft or returned for correction.");
    }
    const stored = await this.storage.putDocument(file.buffer, file.originalname, file.mimetype);
    const id = `DOC-${randomUUID().slice(0, 10).toUpperCase()}`;
    try {
      await this.db.transaction(async (client) => {
        await client.query(
          `INSERT INTO application_documents
           (id, application_id, kind, file_name, mime_type, size_bytes, sha256, storage_key, status, uploaded_by, uploaded_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'UPLOADED',$9,NOW())`,
          [id, applicationId, kind, file.originalname, stored.mimeType, stored.sizeBytes, stored.sha256, stored.storageKey, user.id]
        );
        await this.auditWith(client, user, "APPLICATION_DOCUMENT_UPLOADED", "application_document", id, {
          applicationId, kind, fileName: file.originalname, sha256: stored.sha256
        });
      });
    } catch (error) {
      await this.storage.delete(stored.storageKey);
      throw error;
    }
    const docs = await this.listApplicationDocuments(applicationId, user);
    return docs.find((item) => item.id === id)!;
  }

  async uploadApplicationDocumentLegacy(applicationId: string, dto: LegacyUploadApplicationDocumentDto, user: RequestUser) {
    const normalized = dto.contentBase64.replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, "");
    if (!normalized || normalized.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
      throw new BadRequestException("Document content is not valid base64.");
    }
    return this.uploadApplicationDocumentFile(applicationId, dto.kind, {
      originalname: dto.fileName,
      mimetype: dto.mimeType,
      buffer: Buffer.from(normalized, "base64")
    }, user);
  }

  async reviewApplicationDocument(applicationId: string, documentId: string, dto: ReviewApplicationDocumentDto, user: RequestUser) {
    await this.policy.assertCanReviewApplication(applicationId, user);
    if (dto.status === "REJECTED" && !dto.reviewNote?.trim()) {
      throw new BadRequestException("A rejection reason is required when a document is rejected.");
    }
    const application = await this.getApplicationRaw(applicationId);
    if (!["SUBMITTED", "UNDER_REVIEW"].includes(application.status)) {
      throw new BadRequestException("Application documents can only be reviewed during scrutiny.");
    }
    const documentResult = await this.db.query("SELECT id FROM application_documents WHERE id = $1 AND application_id = $2", [documentId, applicationId]);
    if (!documentResult.rows[0]) throw new NotFoundException("Application document not found.");
    await this.db.transaction(async (client) => {
      await client.query(
        `UPDATE application_documents SET status = $1, review_note = $2, reviewed_by = $3, reviewed_at = NOW() WHERE id = $4`,
        [dto.status, dto.reviewNote?.trim() ?? null, user.id, documentId]
      );
      await this.auditWith(client, user, "APPLICATION_DOCUMENT_REVIEWED", "application_document", documentId, {
        applicationId, status: dto.status, reviewNote: dto.reviewNote?.trim() ?? null
      });
    });
    const documents = await this.listApplicationDocuments(applicationId, user);
    return documents.find((document) => document.id === documentId)!;
  }

  async getApplicationDocumentContent(applicationId: string, documentId: string, user: RequestUser) {
    await this.policy.assertCanReadApplication(applicationId, user);
    const result = await this.db.query(
      "SELECT file_name, mime_type, storage_key, sha256 FROM application_documents WHERE id = $1 AND application_id = $2",
      [documentId, applicationId]
    );
    const row = result.rows[0];
    if (!row) throw new NotFoundException("Application document not found.");
    const buffer = await this.storage.get(row.storage_key);
    const actualHash = createHash("sha256").update(buffer).digest("hex");
    if (actualHash !== row.sha256) throw new BadRequestException("Stored document integrity check failed.");
    return { fileName: row.file_name as string, mimeType: row.mime_type as string, buffer };
  }

  async submitApplication(id: string, user: RequestUser) {
    if (!["OWNER", "ADMIN"].includes(user.role)) throw new ForbiddenException("Your role cannot submit this application.");
    const app = await this.policy.assertCanReadApplication(id, user);
    if (!["DRAFT", "RETURNED_FOR_CORRECTION"].includes(app.status as ApplicationStatus)) {
      throw new BadRequestException("Only a draft or returned application can be submitted.");
    }
    const checklist = await this.documentChecklist(id, user);
    const blocked = checklist.filter((item) => item.required && ["MISSING", "REJECTED"].includes(item.status));
    if (blocked.length) {
      const rejected = blocked.filter((item) => item.status === "REJECTED");
      if (rejected.length) {
        throw new BadRequestException(`Replace rejected required evidence before resubmitting: ${rejected.map((item) => item.kind.replaceAll("_", " ").toLowerCase()).join(", ")}.`);
      }
      throw new BadRequestException(`Required evidence is missing: ${blocked.map((item) => item.kind.replaceAll("_", " ").toLowerCase()).join(", ")}.`);
    }
    return this.transition(id, "SUBMITTED", user, "APPLICATION_SUBMITTED");
  }

  async beginReview(id: string, user: RequestUser) {
    await this.policy.assertCanReviewApplication(id, user);
    const checklist = await this.documentChecklist(id, user);
    const missing = checklist.filter((item) => item.required && ["MISSING", "REJECTED"].includes(item.status));
    if (missing.length) {
      throw new BadRequestException(`Required application evidence is incomplete: ${missing.map((item) => item.kind.replaceAll("_", " ").toLowerCase()).join(", ")}.`);
    }
    return this.transition(id, "UNDER_REVIEW", user, "APPLICATION_REVIEW_STARTED");
  }

  async returnForCorrection(id: string, reason: string, user: RequestUser) {
    await this.policy.assertCanReviewApplication(id, user);
    const app = await this.getApplicationRaw(id);
    if (app.status !== "UNDER_REVIEW") throw new BadRequestException("Only an application under review can be returned for correction.");
    return this.db.transaction(async (client) => {
      await this.guardedTransitionWith(client, id, "UNDER_REVIEW", "RETURNED_FOR_CORRECTION", user, "APPLICATION_RETURNED_FOR_CORRECTION", { reason });
      await client.query("UPDATE applications SET returned_reason = $1 WHERE id = $2", [reason.trim(), id]);
      return this.getApplicationRawMappedWith(client, id);
    });
  }

  async approveReview(id: string, user: RequestUser) {
    await this.policy.assertCanReviewApplication(id, user);
    const app = await this.getApplicationRaw(id);
    if (app.status !== "UNDER_REVIEW") throw new BadRequestException("Application must be under review before it can be marked ready to schedule.");
    const checklist = await this.documentChecklist(id, user);
    const blocked = checklist.filter((item) => item.required && item.status !== "ACCEPTED");
    if (blocked.length) throw new BadRequestException("All required evidence must be accepted before the application can be scheduled.");
    return this.transition(id, "READY_TO_SCHEDULE", user, "APPLICATION_READY_TO_SCHEDULE");
  }

  async schedule(id: string, scheduledFor: string, ruleProfileCode: string | undefined, ruleProfileVersion: string | undefined, user: RequestUser) {
    await this.policy.assertCanReviewApplication(id, user);
    const app = await this.getApplicationRaw(id);
    if (app.status !== "READY_TO_SCHEDULE") throw new BadRequestException("Application must be ready to schedule before an inspection is scheduled.");
    const checklist = await this.documentChecklist(id, user);
    const blockedDocuments = checklist.filter((item) => item.required && item.status !== "ACCEPTED");
    if (blockedDocuments.length) throw new BadRequestException("Required application evidence must be uploaded and accepted before scheduling.");
    const scheduledAt = new Date(scheduledFor);
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) throw new BadRequestException("Inspection schedule must be a valid future date and time.");

    const canonicalType = this.regulatory.canonicalInstrumentTypeCode(app.regulatory_type_code ?? app.instrument_type);
    // Structured/reviewed packs with an officer plan may drive scheduling and inspection;
    // automatic server evaluation is separately gated by server_evaluator_ready + ACTIVE status.
    const includeStructuredPreview = true;
    let resolvedCode = ruleProfileCode?.trim() || undefined;
    let resolvedVersion = ruleProfileVersion?.trim() || undefined;

    // New frontends do not need to know regulatory pack codes. The backend resolves
    // the correct currently-effective pack from the registered instrument family.
    if (!resolvedCode && await this.regulatory.isAvailable()) {
      const pack = await this.regulatory.resolveRulePackForInstrumentType(canonicalType, includeStructuredPreview);
      if (!pack) {
        throw new BadRequestException(`No structured or active regulatory rule pack is available for ${canonicalType}.`);
      }
      if (!pack.officerPlanReady && pack.status !== 'ACTIVE') {
        throw new BadRequestException(`The rule pack for ${canonicalType} (${pack.code}@${pack.version}) is not yet inspection-ready. It must have officer_plan_ready=true or be ACTIVE.`);
      }
      resolvedCode = pack.code;
      resolvedVersion = pack.version;
    }

    if (!resolvedCode) {
      const profiles = await this.getRuleProfiles();
      const fallback = profiles.find((item) =>
        this.regulatory.canonicalInstrumentTypeCode(item.instrumentType) === canonicalType
      );
      if (!fallback) throw new BadRequestException(`No rule profile is available for ${canonicalType}.`);
      resolvedCode = fallback.code;
      resolvedVersion = fallback.version;
    }

    const selectedCode = resolvedCode;
    if (!selectedCode) throw new BadRequestException(`No rule profile is available for ${canonicalType}.`);
    const profile = await this.getRuleProfile(selectedCode, resolvedVersion);
    const profileType = this.regulatory.canonicalInstrumentTypeCode(profile.instrumentType);
    if (profileType !== canonicalType) throw new BadRequestException("The selected rule profile does not match this instrument type.");
    await this.materializeRuleProfile(app, profile);

    return this.db.transaction(async (client) => {
      const update = await client.query(
        `UPDATE applications SET scheduled_for = $1, rule_profile_code = $2, rule_profile_version = $3,
         status = 'SCHEDULED', version = version + 1, updated_at = NOW()
         WHERE id = $4 AND status = 'READY_TO_SCHEDULE' RETURNING id`,
        [scheduledAt.toISOString(), profile.code, profile.version, id]
      );
      if (!update.rows.length) throw new ConflictException("The application changed while scheduling. Refresh and try again.");
      await this.auditWith(client, user, "APPLICATION_SCHEDULED", "application", id, {
        scheduledFor: scheduledAt.toISOString(), ruleProfileCode: profile.code, ruleProfileVersion: profile.version,
        regulatoryTypeCode: canonicalType, structuredPreview: includeStructuredPreview && profile.legalStatus === "SOURCE_DERIVED_PROFILE"
      });
      return this.getApplicationRawMappedWith(client, id);
    });
  }

  async listOrganizationVerificationScopes(organizationId: string, user: RequestUser) {
    if (user.role !== "ADMIN") throw new ForbiddenException("Administrator access required.");
    if (!user.jurisdictionId) throw new ForbiddenException("Your administrative jurisdiction is not configured.");
    const organization = await this.db.query(
      `SELECT id,name,type,jurisdiction_id,jurisdiction_status,active FROM organizations WHERE id=$1`,
      [organizationId]
    );
    const target = organization.rows[0];
    if (!target || !target.active) throw new NotFoundException("Organization not found or disabled.");
    if (target.type !== "LEGAL_METROLOGY_OFFICE") {
      throw new BadRequestException("Verification scopes can only be configured for a Legal Metrology Office.");
    }
    if (target.jurisdiction_status !== "ASSIGNED" || target.jurisdiction_id !== user.jurisdictionId) {
      throw new ForbiddenException("The organization is outside your administrative jurisdiction.");
    }
    const result = await this.db.query(
      `SELECT id,organization_id,instrument_type,jurisdiction_id,can_verify,effective_from,effective_until
       FROM verification_scopes WHERE organization_id=$1 AND jurisdiction_id=$2
       ORDER BY instrument_type`,
      [organizationId,user.jurisdictionId]
    );
    return result.rows.map((row:any)=>({
      id: row.id,
      organizationId: row.organization_id,
      instrumentType: row.instrument_type,
      jurisdictionId: row.jurisdiction_id,
      canVerify: Boolean(row.can_verify),
      effectiveFrom: new Date(row.effective_from).toISOString(),
      effectiveUntil: row.effective_until ? new Date(row.effective_until).toISOString() : null
    }));
  }

  async replaceOrganizationVerificationScopes(organizationId: string, requestedCodes: string[], user: RequestUser) {
    if (user.role !== "ADMIN") throw new ForbiddenException("Administrator access required.");
    if (!user.jurisdictionId) throw new ForbiddenException("Your administrative jurisdiction is not configured.");
    const organization = await this.db.query(
      `SELECT id,name,type,jurisdiction_id,jurisdiction_status,active FROM organizations WHERE id=$1`,
      [organizationId]
    );
    const target = organization.rows[0];
    if (!target || !target.active) throw new NotFoundException("Organization not found or disabled.");
    if (target.type !== "LEGAL_METROLOGY_OFFICE") {
      throw new BadRequestException("Verification scopes can only be configured for a Legal Metrology Office.");
    }
    if (target.jurisdiction_status !== "ASSIGNED" || target.jurisdiction_id !== user.jurisdictionId) {
      throw new ForbiddenException("The organization is outside your administrative jurisdiction.");
    }

    const definitions = await this.regulatory.listInstrumentTypes();
    const allowed = new Set(definitions.map((definition:any)=>String(definition.code).toUpperCase()));
    const codes = [...new Set((requestedCodes ?? []).map((code)=>this.regulatory.canonicalInstrumentTypeCode(code)))]
      .filter(Boolean);
    const invalid = codes.filter((code)=>!allowed.has(code));
    if (invalid.length) throw new BadRequestException(`Unknown regulatory instrument type(s): ${invalid.join(", ")}.`);

    await this.db.transaction(async (client)=>{
      await client.query(
        `DELETE FROM verification_scopes WHERE organization_id=$1 AND jurisdiction_id=$2`,
        [organizationId,user.jurisdictionId]
      );
      for (const code of codes) {
        await client.query(
          `INSERT INTO verification_scopes
           (id,organization_id,instrument_type,jurisdiction_id,can_verify,effective_from,effective_until)
           VALUES($1,$2,$3,$4,TRUE,NOW(),NULL)`,
          [`VS-${randomUUID().slice(0,10).toUpperCase()}`,organizationId,code,user.jurisdictionId]
        );
      }
      await this.auditWith(client,user,"VERIFICATION_SCOPES_REPLACED","organization",organizationId,{instrumentTypeCodes:codes});
    });
    return this.listOrganizationVerificationScopes(organizationId,user);
  }

  async listOfficers(user: RequestUser, applicationId?: string): Promise<User[]> {
    if (!["OFFICER", "ADMIN"].includes(user.role)) throw new ForbiddenException("Your role cannot list verification professionals.");
    const jurisdictionId = applicationId ? (await this.policy.assertCanReadApplication(applicationId, user)).jurisdictionId : user.jurisdictionId;
    if (!jurisdictionId) return [];
    // Officer assignment is jurisdiction based. Instrument-specific verification scopes are
    // advisory metadata and must not block a structured instrument family from being assigned.
    const result = await this.db.query(
      `SELECT DISTINCT u.id, u.email, u.display_name, u.role, u.organization_id, u.active,
              o.name AS organization_name, o.type AS organization_type, o.jurisdiction_id
       FROM users u
       JOIN organizations o ON o.id = u.organization_id
       WHERE u.role = 'OFFICER' AND u.active = TRUE AND o.active = TRUE
         AND o.type = 'LEGAL_METROLOGY_OFFICE' AND o.jurisdiction_id = $1
       ORDER BY u.display_name`,
      [jurisdictionId]
    );
    return result.rows.map((row) => ({
      id: row.id, email: row.email, displayName: row.display_name, role: row.role,
      organizationId: row.organization_id, organizationName: row.organization_name,
      organizationType: row.organization_type, jurisdictionId: row.jurisdiction_id, active: Boolean(row.active)
    }));
  }

  async assignOfficer(id: string, officerId: string, user: RequestUser) {
    await this.policy.assertCanAdministerApplication(id, user);
    const app = await this.getApplicationRaw(id);
    if (app.status !== "SCHEDULED") throw new BadRequestException("Application must be scheduled before verifier assignment.");
    const verifier = await this.policy.assertEligibleVerifier(officerId, id);
    return this.db.transaction(async (client) => {
      const update = await client.query(
        `UPDATE applications SET assigned_officer_id = $1, status = 'ASSIGNED', version = version + 1, updated_at = NOW()
         WHERE id = $2 AND status = 'SCHEDULED' RETURNING id`,
        [officerId, id]
      );
      if (!update.rows.length) throw new ConflictException("The application changed while assigning the verifier. Refresh and try again.");
      await this.auditWith(client, user, "VERIFIER_ASSIGNED", "application", id, {
        officerId, verifierOrganizationId: verifier.organizationId, verifierOrganizationName: verifier.organizationName,
        verifierOrganizationType: verifier.organizationType
      });
      return this.getApplicationRawMappedWith(client, id);
    });
  }

  async getOfflineJob(applicationId: string, user: RequestUser): Promise<OfflineInspectionJob> {
    const policyRecord = await this.policy.assertCanInspectApplication(applicationId, user);
    const application = await this.getApplication(applicationId, user);
    if (!["ASSIGNED", "INSPECTION_IN_PROGRESS"].includes(application.status)) throw new BadRequestException("This field job is not available for offline inspection at its current stage.");
    const instrument = await this.getInstrument(policyRecord.instrumentId, user);
    const baseProfile = await this.getRuleProfile(application.ruleProfileCode ?? "", application.ruleProfileVersion ?? undefined);
    const rawApplication = await this.getApplicationRaw(applicationId);
    const profile = await this.materializeRuleProfile(rawApplication, baseProfile);
    const checklist = await this.documentChecklist(applicationId, user);
    let inspection: InspectionRecord | null = null;
    let frozenPlan: any = null;
    if (["INSPECTION_IN_PROGRESS", "INSPECTION_COMPLETED", "PASSED", "CERTIFIED"].includes(application.status)) {
      inspection = await this.getInspection(applicationId, user);
      const inspRow = await this.db.query("SELECT regulatory_plan_json FROM inspections WHERE application_id = $1", [applicationId]);
      if (inspRow.rows[0]?.regulatory_plan_json) {
        frozenPlan = typeof inspRow.rows[0].regulatory_plan_json === "string"
          ? JSON.parse(inspRow.rows[0].regulatory_plan_json)
          : inspRow.rows[0].regulatory_plan_json;
      }
    }
    return {
      application,
      instrument,
      inspection,
      ruleProfile: profile,
      regulatoryPlan: frozenPlan ?? ((await this.regulatory.isAvailable())
        ? await this.regulatory.officerPlan(profile.code, profile.version, true)
        : null),
      documentChecklist: checklist.map((item) => ({ ...item, document: item.document ? { ...item.document, storageKey: undefined } : item.document })),
      assignmentVersion: application.version ?? 1,
      downloadedAt: new Date().toISOString()
    };
  }

  async startInspection(id: string, user: RequestUser): Promise<InspectionRecord> {
    await this.policy.assertCanInspectApplication(id, user);
    const app = await this.getApplicationRaw(id);
    if (app.status === "INSPECTION_IN_PROGRESS") return this.getInspection(id, user);
    if (app.status !== "ASSIGNED") throw new BadRequestException("Application must be assigned before inspection starts.");
    const checklist = await this.documentChecklist(id, user);
    const blockedDocuments = checklist.filter((item) => item.required && item.status !== "ACCEPTED");
    if (blockedDocuments.length) throw new BadRequestException("Inspection cannot start until all required application evidence is uploaded and accepted.");
    const baseProfile = await this.getRuleProfile(app.rule_profile_code, app.rule_profile_version);
    const profile = await this.materializeRuleProfile(app, baseProfile);
    const canonicalType = this.regulatory.canonicalInstrumentTypeCode(app.regulatory_type_code ?? app.instrument_type);
    // Structured/reviewed packs with officer plans may drive inspection;
    // automatic server evaluation is separately gated by server_evaluator_ready + ACTIVE status.
    const includeStructuredPreview = true;

    let regulatoryPlan: any = null;
    if (await this.regulatory.isAvailable()) {
      try {
        regulatoryPlan = await this.regulatory.rulePackDetails(profile.code, profile.version, includeStructuredPreview);
      } catch (error) {
        if (!includeStructuredPreview) throw error;
      }
    }
    if (regulatoryPlan?.instrumentTypeCode) {
      const planType = this.regulatory.canonicalInstrumentTypeCode(regulatoryPlan.instrumentTypeCode);
      if (planType !== canonicalType) {
        throw new BadRequestException(`Regulatory plan mismatch: ${canonicalType} instrument resolved to ${planType} test plan.`);
      }
    }

    const inspectionId = `INSP-${randomUUID().slice(0, 10).toUpperCase()}`;
    const planJson = regulatoryPlan ? canonicalJson(regulatoryPlan) : null;
    const planHash = regulatoryPlan ? sha256Canonical(regulatoryPlan) : null;
    await this.db.transaction(async (client) => {
      const update = await client.query(
        `UPDATE applications SET status = 'INSPECTION_IN_PROGRESS', version = version + 1, updated_at = NOW()
         WHERE id = $1 AND status = 'ASSIGNED' RETURNING id`,
        [id]
      );
      if (!update.rows.length) throw new ConflictException("This inspection was already started or the assignment changed.");
      await client.query(
        `INSERT INTO inspections
         (id, application_id, officer_id, started_at, rule_profile_code, rule_profile_version, rule_snapshot_json, rule_snapshot_hash,
          regulatory_type_code, regulatory_rule_pack_id, regulatory_rule_pack_status, regulatory_evaluator_ready, regulatory_plan_json, regulatory_plan_hash,
          version, updated_at)
         VALUES ($1,$2,$3,NOW(),$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,1,NOW())`,
        [inspectionId, id, user.id, profile.code, profile.version, canonicalJson(profile), sha256Canonical(profile),
          canonicalType, regulatoryPlan?.rulePackId ?? null, regulatoryPlan?.status ?? null, Boolean(regulatoryPlan?.executable),
          planJson, planHash]
      );
      await this.auditWith(client, user, "INSPECTION_STARTED", "inspection", inspectionId, {
        applicationId: id, ruleProfileCode: profile.code, ruleProfileVersion: profile.version,
        ruleSnapshotHash: sha256Canonical(profile), regulatoryTypeCode: canonicalType,
        regulatoryRulePackId: regulatoryPlan?.rulePackId ?? null, regulatoryRulePackStatus: regulatoryPlan?.status ?? null,
        regulatoryPlanHash: planHash, executable: Boolean(regulatoryPlan?.executable)
      });
    });
    return this.getInspection(id, user);
  }

  async getInspectionPlan(id: string, user: RequestUser) {
    await this.policy.assertCanReadApplication(id, user);
    const app = await this.getApplicationRaw(id);
    const inspectionResult = await this.db.query("SELECT * FROM inspections WHERE application_id=$1", [id]);
    const inspection = inspectionResult.rows[0];
    if (inspection?.regulatory_plan_json) {
      const plan = typeof inspection.regulatory_plan_json === "string" ? JSON.parse(inspection.regulatory_plan_json) : inspection.regulatory_plan_json;
      if (inspection.regulatory_plan_hash && sha256Canonical(plan) !== inspection.regulatory_plan_hash) {
        throw new BadRequestException("The frozen regulatory inspection plan failed its integrity check.");
      }
      const expectedType = this.regulatory.canonicalInstrumentTypeCode(app.regulatory_type_code ?? app.instrument_type);
      const planType = this.regulatory.canonicalInstrumentTypeCode(plan.instrumentTypeCode ?? expectedType);
      if (planType !== expectedType) throw new BadRequestException(`Frozen inspection plan belongs to ${planType}, not ${expectedType}.`);
      return { frozen: true, plan, planHash: inspection.regulatory_plan_hash };
    }
    if (!app.rule_profile_code) {
      const type = this.regulatory.canonicalInstrumentTypeCode(app.regulatory_type_code ?? app.instrument_type);
      return { frozen: false, plan: await this.regulatory.officerPlanByInstrumentType(type, true), planHash: null };
    }
    return {
      frozen: false,
      plan: await this.regulatory.rulePackDetails(app.rule_profile_code, app.rule_profile_version, true),
      planHash: null
    };
  }

  async listInspectionTestResults(id: string, user: RequestUser) {
    await this.policy.assertCanReadApplication(id, user);
    const result = await this.db.query(
      `SELECT tr.* FROM inspection_test_results tr
       JOIN inspections ins ON ins.id=tr.inspection_id WHERE ins.application_id=$1 ORDER BY tr.captured_at,tr.test_code`, [id]
    );
    return result.rows.map(mapDynamicTestResult);
  }

  async saveInspectionTestResult(id: string, testCode: string, dto: SaveInspectionTestResultDto, user: RequestUser) {
    await this.policy.assertCanInspectApplication(id, user);
    const app = await this.getApplicationRaw(id);
    if (app.status !== "INSPECTION_IN_PROGRESS") throw new BadRequestException("Inspection is not in progress.");
    const inspectionResult = await this.db.query("SELECT * FROM inspections WHERE application_id=$1", [id]);
    const inspection = inspectionResult.rows[0];
    if (!inspection) throw new NotFoundException("Inspection record not found.");
    const frozen = inspection.regulatory_plan_json;
    if (!frozen) throw new BadRequestException("This inspection has no dynamic regulatory plan. Use the NAWI measurement endpoint for a legacy NAWI job.");
    const plan = typeof frozen === "string" ? JSON.parse(frozen) : frozen;
    if (inspection.regulatory_plan_hash && sha256Canonical(plan) !== inspection.regulatory_plan_hash) throw new BadRequestException("The frozen regulatory inspection plan failed its integrity check.");
    const expectedType = this.regulatory.canonicalInstrumentTypeCode(app.regulatory_type_code ?? app.instrument_type);
    const planType = this.regulatory.canonicalInstrumentTypeCode(plan.instrumentTypeCode ?? expectedType);
    if (planType !== expectedType) throw new BadRequestException(`Inspection test plan mismatch: ${planType} plan cannot be used for ${expectedType}.`);
    const test = (plan.tests ?? []).find((item: any) => item.code === testCode);
    if (!test) throw new BadRequestException(`Test ${testCode} is not part of this frozen inspection plan.`);

    const inputs = dto.inputs ?? {};
    for (const input of test.inputs ?? []) {
      const value = inputs[input.code];
      if (input.required && (value === undefined || value === null || value === "")) {
        throw new BadRequestException(`${input.label} (${input.code}) is required for test ${testCode}.`);
      }
      if (value !== undefined && value !== null && value !== "") validateDynamicInput(input, value);
    }
    const allowedInputCodes = new Set((test.inputs ?? []).map((input: any) => input.code));
    const unknown = Object.keys(inputs).filter((key) => !allowedInputCodes.has(key));
    if (unknown.length) throw new BadRequestException(`Unknown input(s) for ${testCode}: ${unknown.join(", ")}.`);

    const evaluationMode = String(test.evaluationMode ?? "OFFICER_OBSERVED");
    const serverMode = evaluationMode.includes("SERVER") || evaluationMode.includes("SYSTEM") || evaluationMode.includes("HYBRID");
    let resultStatus: "PASS" | "FAIL" | "NOT_APPLICABLE" | "RECORDED" | "PENDING_EVALUATION" = dto.observation ?? "RECORDED";
    let evaluation: Record<string, unknown> = { mode: evaluationMode };

    const genericRule = (plan.evaluationRules ?? []).find((item: any) => item.testDefinitionId === test.id || item.testCode === test.code) as GenericEvaluationRule | undefined;
    if (genericRule && ["REVIEWED", "ACTIVE"].includes(String(genericRule.reviewStatus ?? ""))) {
      const generic = evaluateGenericRule(genericRule, inputs);
      if (generic.status === "PASS" || generic.status === "FAIL") {
        resultStatus = generic.status;
        evaluation = { mode: "GENERIC_RULE_ENGINE", operator: genericRule.operator, ...generic };
      } else if (generic.status === "MANUAL_REVIEW") {
        evaluation = { mode: "AUTHORIZED_HUMAN_REVIEW", operator: genericRule.operator, manualReviewRequired: true, explanation: generic.explanation };
      }
    }

    if (serverMode && !(evaluation as any).operator) {
      // Automatic calculation and inspection eligibility are separate concerns. If a
      // source-reviewed automatic evaluator is unavailable, the Officer can still record
      // an explicit observation and the inspection proceeds to authorized human review.
      if (!inspection.regulatory_evaluator_ready || inspection.regulatory_type_code !== "NAWI") {
        if (dto.observation === "PASS" || dto.observation === "FAIL" || dto.observation === "NOT_APPLICABLE") {
          resultStatus = dto.observation;
          evaluation = {
            mode: "AUTHORIZED_OFFICER_OBSERVATION",
            requestedMode: evaluationMode,
            evaluatorReady: false,
            manualReviewRequired: true,
            reason: "Automatic evaluation is not activated for this rule pack; Officer observation recorded for final authorized review."
          };
        } else {
          resultStatus = "PENDING_EVALUATION";
          evaluation = {
            mode: evaluationMode,
            evaluatorReady: false,
            manualReviewRequired: true,
            reason: "Automatic evaluation is not activated for this rule pack. Record an Officer PASS/FAIL observation or complete authorized review."
          };
        }
      }
    }

    const measurementSummary = deriveMeasurementSummary(test.inputs ?? [], inputs);
    if (measurementSummary) evaluation = { ...evaluation, measurementSummary };

    const capturedAt = dto.capturedAt ? new Date(dto.capturedAt) : new Date();
    if (Number.isNaN(capturedAt.getTime())) throw new BadRequestException("capturedAt must be a valid timestamp.");
    const resultId = `ITR-${randomUUID().slice(0, 10).toUpperCase()}`;
    await this.db.transaction(async (client) => {
      await client.query(
        `INSERT INTO inspection_test_results
         (id,inspection_id,test_code,test_name,test_type,evaluation_mode,result_status,inputs_json,evaluation_json,notes,source_locator,captured_at,captured_by,updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,$11,$12,$13,NOW())
         ON CONFLICT (inspection_id,test_code) DO UPDATE SET
           result_status=EXCLUDED.result_status,inputs_json=EXCLUDED.inputs_json,evaluation_json=EXCLUDED.evaluation_json,
           notes=EXCLUDED.notes,source_locator=EXCLUDED.source_locator,captured_at=EXCLUDED.captured_at,captured_by=EXCLUDED.captured_by,updated_at=NOW()`,
        [resultId, inspection.id, test.code, test.name, test.testType, evaluationMode, resultStatus, canonicalJson(inputs), canonicalJson(evaluation),
          dto.notes?.trim() ?? null, test.sourceLocator ?? null, capturedAt.toISOString(), user.id]
      );
      await this.auditWith(client, user, "INSPECTION_TEST_RECORDED", "inspection", inspection.id, {
        applicationId: id, testCode, resultStatus, inputCodes: Object.keys(inputs)
      });
    });
    const results = await this.listInspectionTestResults(id, user);
    return results.find((item: any) => item.testCode === testCode);
  }

  async finalizeDynamicInspection(id: string, dto: FinalizeDynamicInspectionDto, user: RequestUser) {
    await this.policy.assertCanInspectApplication(id, user);
    const app = await this.getApplicationRaw(id);
    if (app.status !== "INSPECTION_IN_PROGRESS") throw new BadRequestException("Inspection is not in progress.");
    const inspectionResult = await this.db.query("SELECT * FROM inspections WHERE application_id=$1", [id]);
    const inspection = inspectionResult.rows[0];
    if (!inspection?.regulatory_plan_json) throw new BadRequestException("No dynamic regulatory plan is frozen for this inspection.");
    const plan = typeof inspection.regulatory_plan_json === "string" ? JSON.parse(inspection.regulatory_plan_json) : inspection.regulatory_plan_json;
    if (inspection.regulatory_plan_hash && sha256Canonical(plan) !== inspection.regulatory_plan_hash) throw new BadRequestException("The frozen regulatory inspection plan failed its integrity check.");
    const planTests = Array.isArray(plan.tests) ? plan.tests : [];
    const requiredPlanTests = planTests.filter((t: any) => t.required);
    if (!planTests.length || !requiredPlanTests.length) {
      throw new BadRequestException("The frozen regulatory plan contains no required inspection tests and cannot be finalized.");
    }
    const results = await this.listInspectionTestResults(id, user);
    const byCode = new Map(results.map((r: any) => [r.testCode, r]));
    const incomplete: Array<{ code: string; name: string; reason: string }> = [];
    for (const test of requiredPlanTests) {
      const rec = byCode.get(test.code);
      if (!rec) {
        incomplete.push({ code: test.code, name: test.name, reason: "Test result not recorded" });
        continue;
      }
      const inputs = rec.inputs || {};
      const missingInputs = (test.inputs || [])
        .filter((i: any) => i.required && (inputs[i.code] === undefined || inputs[i.code] === null || inputs[i.code] === ""))
        .map((i: any) => i.label || i.code);
      if (missingInputs.length) {
        incomplete.push({ code: test.code, name: test.name, reason: `Missing required input(s): ${missingInputs.join(", ")}` });
        continue;
      }
      if (!["PASS", "FAIL", "NOT_APPLICABLE"].includes(rec.resultStatus)) {
        incomplete.push({ code: test.code, name: test.name, reason: `Observation not completed (current status: ${rec.resultStatus})` });
      }
    }
    if (incomplete.length) {
      const details = incomplete.map((t) => `- ${t.code} (${t.name}): ${t.reason}`).join("\n");
      throw new BadRequestException(`Cannot finalize inspection. ${incomplete.length} required test(s) remain incomplete:\n${details}`);
    }

    const hardFailures = results.filter((r: any) => r.resultStatus === "FAIL");
    const pending = results.filter((r: any) => r.resultStatus === "PENDING_EVALUATION");
    const provisionalResult = hardFailures.length ? "FAIL" : pending.length ? "REVIEW_REQUIRED" : "RECORDED";
    await this.db.transaction(async (client) => {
      await client.query(
        `UPDATE inspections SET completed_at=NOW(),notes=$1,gps_latitude=$2,gps_longitude=$3,gps_accuracy_meters=$4,gps_captured_at=$5,
         overall_result=$6,decision_mode='DYNAMIC_CAPTURE',version=version+1,updated_at=NOW() WHERE id=$7`,
        [dto.notes?.trim() ?? null,dto.gpsLatitude ?? null,dto.gpsLongitude ?? null,dto.gpsAccuracyMeters ?? null,dto.gpsCapturedAt ?? null,provisionalResult,inspection.id]
      );
      await this.guardedTransitionWith(client,id,"INSPECTION_IN_PROGRESS","INSPECTION_COMPLETED",user,"INSPECTION_COMPLETED",{
        inspectionId:inspection.id,dynamic:true,testCount:results.length,provisionalResult,pendingEvaluation:pending.map((r:any)=>r.testCode)
      });
      if (hardFailures.length) {
        await this.guardedTransitionWith(client,id,"INSPECTION_COMPLETED","INSPECTION_FAILED",user,"INSPECTION_RESULT_RECORDED",{
          inspectionId:inspection.id,result:"FAIL",mode:"DYNAMIC_MANUAL_FAILURE"
        });
      }
    });
    return { inspection: await this.getInspection(id,user), testResults: await this.listInspectionTestResults(id,user), provisionalResult };
  }

  async recordInspectionDecision(id: string, dto: InspectionDecisionDto, user: RequestUser) {
    if (!["OFFICER","ADMIN"].includes(user.role)) throw new ForbiddenException("Only an authorized verification professional can record an inspection decision.");
    const record = user.role === "OFFICER"
      ? await this.policy.assertCanInspectApplication(id,user)
      : await this.policy.assertCanAdministerApplication(id,user);
    void record;
    const app = await this.getApplicationRaw(id);
    if (app.status !== "INSPECTION_COMPLETED") throw new BadRequestException("The dynamic inspection must be completed before a regulatory decision is recorded.");
    const inspectionResult = await this.db.query("SELECT * FROM inspections WHERE application_id=$1",[id]);
    const inspection = inspectionResult.rows[0];
    if (!inspection) throw new NotFoundException("Inspection record not found.");
    if (!["ACTIVE", "REVIEWED", "STRUCTURED"].includes(String(inspection.regulatory_rule_pack_status ?? ""))) {
      throw new BadRequestException("This inspection does not have an eligible structured regulatory rule pack.");
    }
    const finalStatus: ApplicationStatus = dto.result === "PASS" ? "PASSED" : "INSPECTION_FAILED";
    await this.db.transaction(async (client)=>{
      await client.query(
        `UPDATE inspections SET overall_result=$1,decision_mode='AUTHORIZED_HUMAN_REVIEW',decision_reason=$2,decision_by=$3,decision_at=NOW(),version=version+1,updated_at=NOW() WHERE id=$4`,
        [dto.result,dto.reason.trim(),user.id,inspection.id]
      );
      await this.guardedTransitionWith(client,id,"INSPECTION_COMPLETED",finalStatus,user,"INSPECTION_RESULT_RECORDED",{
        inspectionId:inspection.id,result:dto.result,mode:"AUTHORIZED_HUMAN_REVIEW",reason:dto.reason.trim()
      });
    });
    return this.getInspection(id,user);
  }

  async getAdminVerificationReview(id: string, user: RequestUser) {
    if (user.role !== "ADMIN") throw new ForbiddenException("Administrative access is required.");
    await this.policy.assertCanAdministerApplication(id, user);
    const application = await this.getApplication(id, user);
    const inspection = await this.getInspection(id, user);
    if (!inspection.completedAt) throw new BadRequestException("The Officer must complete the inspection before administrative verification review.");
    const documentChecklist = await this.documentChecklist(id, user);
    const blockedDocuments = documentChecklist.filter((item) => item.required && item.status !== "ACCEPTED");
    let regulatoryPlan: any = null;
    try {
      regulatoryPlan = (await this.getInspectionPlan(id, user))?.plan ?? null;
    } catch {
      regulatoryPlan = null;
    }
    return { application, inspection, documentChecklist, regulatoryPlan, documentsReady: blockedDocuments.length === 0 };
  }

  async adminVerifyInspection(id: string, dto: AdminVerifyInspectionDto, user: RequestUser): Promise<InspectionRecord> {
    if (user.role !== "ADMIN") throw new ForbiddenException("Administrative access is required.");
    await this.policy.assertCanAdministerApplication(id, user);
    const app = await this.getApplicationRaw(id);
    if (app.status !== "PASSED") throw new BadRequestException("Only an Officer-completed PASS can proceed to administrative verification review.");
    const checklist = await this.documentChecklist(id, user);
    const blockedDocuments = checklist.filter((item) => item.required && item.status !== "ACCEPTED");
    if (blockedDocuments.length) throw new BadRequestException("Administrative verification is blocked until all required application evidence is accepted.");
    const result = await this.db.query("SELECT * FROM inspections WHERE application_id=$1", [id]);
    const inspection = result.rows[0];
    if (!inspection?.completed_at || inspection.overall_result !== "PASS") {
      throw new BadRequestException("A completed passing Officer inspection is required before administrative verification.");
    }
    const testResults = await this.db.query("SELECT result_status,evaluation_json FROM inspection_test_results WHERE inspection_id=$1", [inspection.id]);
    const pending = testResults.rows.filter((row:any) => ["PENDING_EVALUATION"].includes(String(row.result_status)));
    if (pending.length) throw new BadRequestException("Administrative verification cannot be completed while inspection tests are pending evaluation.");
    const evidenceCount = Number((await this.db.query("SELECT COUNT(*)::int AS count FROM inspection_evidence WHERE inspection_id=$1", [inspection.id])).rows[0]?.count ?? 0);
    await this.db.transaction(async (client) => {
      await client.query(
        `UPDATE inspections SET admin_verified_by=$1,admin_verified_at=NOW(),admin_verification_note=$2,version=version+1,updated_at=NOW() WHERE id=$3`,
        [user.id, dto.verificationNote.trim(), inspection.id]
      );
      await this.auditWith(client, user, "ADMIN_VERIFICATION_CONFIRMED", "inspection", inspection.id, {
        applicationId:id,
        officerResult:inspection.overall_result,
        testCount:testResults.rowCount ?? testResults.rows.length,
        evidenceCount,
        verificationNote:dto.verificationNote.trim()
      });
    });
    return this.getInspection(id, user);
  }

  async completeInspection(id: string, dto: CompleteInspectionDto, user: RequestUser): Promise<InspectionRecord> {
    await this.policy.assertCanInspectApplication(id, user);
    const app = await this.getApplicationRaw(id);
    if (app.status !== "INSPECTION_IN_PROGRESS") throw new BadRequestException("Inspection is not in progress.");
    const canonicalType = this.regulatory.canonicalInstrumentTypeCode(app.regulatory_type_code ?? app.instrument_type);
    if (canonicalType !== "NAWI") {
      throw new BadRequestException("This endpoint is the source-derived NAWI evaluator. Use the dynamic inspection test endpoints for this instrument family.");
    }
    const inspectionResult = await this.db.query("SELECT * FROM inspections WHERE application_id = $1", [id]);
    const inspection = inspectionResult.rows[0];
    if (!inspection) throw new NotFoundException("Inspection record not found.");
    const frozenProfile = JSON.parse(inspection.rule_snapshot_json) as RuleProfile;
    if (sha256Canonical(frozenProfile) !== inspection.rule_snapshot_hash) throw new BadRequestException("The frozen rule profile snapshot failed its integrity check.");
    const evaluation = this.evaluate(frozenProfile, dto);
    const finalStatus: ApplicationStatus = evaluation.overallPass ? "PASSED" : "INSPECTION_FAILED";
    await this.db.transaction(async (client) => {
      await client.query("DELETE FROM inspection_measurements WHERE inspection_id = $1", [inspection.id]);
      for (const [index, measurement] of evaluation.measurements.entries()) {
        const point = frozenProfile.template.flatMap((section) => section.points ?? []).find((item) => item.nominalValueKg === measurement.nominalValueKg);
        await client.query(
          `INSERT INTO inspection_measurements
           (id, inspection_id, section_code, point_code, nominal_value_kg, observed_value_kg, error_grams, allowed_error_grams, passed)
           VALUES ($1,$2,'ACCURACY',$3,$4,$5,$6,$7,$8)`,
          [randomUUID(), inspection.id, point?.code ?? `P${index + 1}`, measurement.nominalValueKg, measurement.observedValueKg,
            measurement.errorGrams, measurement.allowedErrorGrams, measurement.passed]
        );
      }
      await client.query(
        `UPDATE inspections SET completed_at = NOW(), notes = $1, gps_latitude = $2, gps_longitude = $3,
         gps_accuracy_meters = $4, gps_captured_at = $5, serial_matched = $6, seal_checked = $7,
         visual_inspection_passed = $8, repeatability_passed = $9, eccentric_loading_passed = $10,
         discrimination_passed = $11, overall_result = $12, version = version + 1, updated_at = NOW()
         WHERE id = $13`,
        [dto.notes?.trim() ?? null, dto.gpsLatitude ?? null, dto.gpsLongitude ?? null, dto.gpsAccuracyMeters ?? null,
          dto.gpsCapturedAt ?? null, dto.serialMatched, dto.sealChecked, dto.visualInspectionPassed, dto.repeatabilityPassed,
          dto.eccentricLoadingPassed, dto.discriminationPassed, evaluation.overallPass ? "PASS" : "FAIL", inspection.id]
      );
      await this.guardedTransitionWith(client, id, "INSPECTION_IN_PROGRESS", "INSPECTION_COMPLETED", user, "INSPECTION_COMPLETED", {
        inspectionId: inspection.id, measurementCount: evaluation.measurements.length
      });
      await this.guardedTransitionWith(client, id, "INSPECTION_COMPLETED", finalStatus, user, "INSPECTION_RESULT_RECORDED", {
        inspectionId: inspection.id, result: evaluation.overallPass ? "PASS" : "FAIL"
      });
    });
    return this.getInspection(id, user);
  }

  async syncOfflineInspection(id: string, dto: OfflineSyncDto, user: RequestUser): Promise<InspectionRecord> {
    await this.policy.assertCanInspectApplication(id, user);
    const existingKey = await this.db.query(
      `SELECT response_json FROM idempotency_keys WHERE key = $1 AND actor_user_id = $2 AND operation = 'OFFLINE_INSPECTION_SYNC'`,
      [dto.idempotencyKey, user.id]
    );
    if (existingKey.rows[0]) return JSON.parse(existingKey.rows[0].response_json) as InspectionRecord;

    const app = await this.getApplicationRaw(id);
    const serverVersion = Number(app.version);
    const startedOnlineCompatibility = app.status === "INSPECTION_IN_PROGRESS" && serverVersion === dto.expectedVersion + 1;
    if (serverVersion !== dto.expectedVersion && !startedOnlineCompatibility) {
      throw new ConflictException({
        code: "VERSION_CONFLICT",
        message: "This job changed while you were offline. Review the server version before synchronizing local work.",
        expectedVersion: dto.expectedVersion,
        serverVersion,
        serverUpdatedAt: new Date(app.updated_at).toISOString()
      });
    }
    if (!["ASSIGNED", "INSPECTION_IN_PROGRESS"].includes(app.status)) {
      throw new ConflictException("The field job is no longer in an offline-sync compatible state.");
    }
    if (!app.rule_profile_code || !app.rule_profile_version) throw new BadRequestException("The assigned job has no frozen rule profile reference.");

    let profile: RuleProfile;
    let existingInspection: any = null;
    if (app.status === "INSPECTION_IN_PROGRESS") {
      const inspectionResult = await this.db.query("SELECT * FROM inspections WHERE application_id = $1", [id]);
      existingInspection = inspectionResult.rows[0];
      if (!existingInspection) throw new ConflictException("The server says this inspection is in progress but its inspection record is missing.");
      profile = JSON.parse(existingInspection.rule_snapshot_json) as RuleProfile;
      if (sha256Canonical(profile) !== existingInspection.rule_snapshot_hash) throw new BadRequestException("The frozen rule profile snapshot failed its integrity check.");
    } else {
      const baseProfile = await this.getRuleProfile(app.rule_profile_code, app.rule_profile_version);
      profile = await this.materializeRuleProfile(app, baseProfile);
    }

    const evaluation = this.evaluate(profile, dto);
    const finalStatus: ApplicationStatus = evaluation.overallPass ? "PASSED" : "INSPECTION_FAILED";
    const inspectionId = existingInspection?.id ?? `INSP-${randomUUID().slice(0, 10).toUpperCase()}`;

    const response = await this.db.transaction(async (client) => {
      const duplicate = await client.query("SELECT response_json FROM idempotency_keys WHERE key = $1", [dto.idempotencyKey]);
      if (duplicate.rows[0]) return JSON.parse(duplicate.rows[0].response_json) as InspectionRecord;
      const locked = await client.query("SELECT status, version FROM applications WHERE id = $1", [id]);
      if (!locked.rows[0]) throw new ConflictException("The field job no longer exists.");
      const lockedVersion = Number(locked.rows[0].version);
      const lockedStartedOnlineCompatibility = locked.rows[0].status === "INSPECTION_IN_PROGRESS" && lockedVersion === dto.expectedVersion + 1;
      if (lockedVersion !== dto.expectedVersion && !lockedStartedOnlineCompatibility) {
        throw new ConflictException({
          code: "VERSION_CONFLICT",
          message: "This job changed while you were offline. Refresh the server record before synchronizing.",
          expectedVersion: dto.expectedVersion,
          serverVersion: lockedVersion
        });
      }
      if (!["ASSIGNED", "INSPECTION_IN_PROGRESS"].includes(locked.rows[0].status)) {
        throw new ConflictException("The field job is no longer in an offline-sync compatible state.");
      }

      if (locked.rows[0].status === "ASSIGNED") {
        await client.query(
          `INSERT INTO inspections
           (id, application_id, officer_id, started_at, notes, gps_latitude, gps_longitude,
            gps_accuracy_meters, gps_captured_at, serial_matched, seal_checked, visual_inspection_passed,
            repeatability_passed, eccentric_loading_passed, discrimination_passed,
            rule_profile_code, rule_profile_version, rule_snapshot_json, rule_snapshot_hash, version, updated_at)
           VALUES ($1,$2,$3,NOW(),$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,1,NOW())`,
          [inspectionId, id, user.id, dto.notes?.trim() ?? null, dto.gpsLatitude ?? null, dto.gpsLongitude ?? null,
            dto.gpsAccuracyMeters ?? null, dto.gpsCapturedAt ?? null, dto.serialMatched, dto.sealChecked,
            dto.visualInspectionPassed, dto.repeatabilityPassed, dto.eccentricLoadingPassed, dto.discriminationPassed,
            profile.code, profile.version, canonicalJson(profile), sha256Canonical(profile)]
        );
        await this.guardedTransitionWith(client, id, "ASSIGNED", "INSPECTION_IN_PROGRESS", user, "INSPECTION_STARTED_OFFLINE", {
          inspectionId, ruleProfileCode: profile.code, ruleProfileVersion: profile.version
        });
      } else {
        await client.query(
          `UPDATE inspections SET notes = $1, gps_latitude = $2, gps_longitude = $3, gps_accuracy_meters = $4,
           gps_captured_at = $5, serial_matched = $6, seal_checked = $7, visual_inspection_passed = $8,
           repeatability_passed = $9, eccentric_loading_passed = $10, discrimination_passed = $11,
           version = version + 1, updated_at = NOW() WHERE id = $12`,
          [dto.notes?.trim() ?? null, dto.gpsLatitude ?? null, dto.gpsLongitude ?? null, dto.gpsAccuracyMeters ?? null,
            dto.gpsCapturedAt ?? null, dto.serialMatched, dto.sealChecked, dto.visualInspectionPassed,
            dto.repeatabilityPassed, dto.eccentricLoadingPassed, dto.discriminationPassed, inspectionId]
        );
      }

      await client.query("DELETE FROM inspection_measurements WHERE inspection_id = $1", [inspectionId]);
      for (const [index, measurement] of evaluation.measurements.entries()) {
        const point = profile.template.flatMap((section) => section.points ?? []).find((item) => Math.abs(item.nominalValueKg - measurement.nominalValueKg) < 1e-9);
        await client.query(
          `INSERT INTO inspection_measurements
           (id, inspection_id, section_code, point_code, nominal_value_kg, observed_value_kg, error_grams, allowed_error_grams, passed)
           VALUES ($1,$2,'ACCURACY',$3,$4,$5,$6,$7,$8)`,
          [randomUUID(), inspectionId, point?.code ?? `P${index + 1}`, measurement.nominalValueKg, measurement.observedValueKg,
            measurement.errorGrams, measurement.allowedErrorGrams, measurement.passed]
        );
      }
      await client.query(
        `UPDATE inspections SET completed_at = NOW(), overall_result = $1, version = version + 1, updated_at = NOW() WHERE id = $2`,
        [evaluation.overallPass ? "PASS" : "FAIL", inspectionId]
      );
      await this.guardedTransitionWith(client, id, "INSPECTION_IN_PROGRESS", "INSPECTION_COMPLETED", user, "INSPECTION_COMPLETED", {
        inspectionId, measurementCount: evaluation.measurements.length, offlineSync: true
      });
      await this.guardedTransitionWith(client, id, "INSPECTION_COMPLETED", finalStatus, user, "INSPECTION_RESULT_RECORDED", {
        inspectionId, result: evaluation.overallPass ? "PASS" : "FAIL", offlineSync: true
      });
      await this.auditWith(client, user, "OFFLINE_INSPECTION_SYNCHRONIZED", "inspection", inspectionId, {
        applicationId: id, localDraftId: dto.localDraftId, idempotencyKey: dto.idempotencyKey,
        result: evaluation.overallPass ? "PASS" : "FAIL"
      });
      const mapped = await this.getInspectionWith(client, id);
      await client.query(
        `INSERT INTO idempotency_keys (key, actor_user_id, operation, entity_id, response_json)
         VALUES ($1,$2,'OFFLINE_INSPECTION_SYNC',$3,$4)`,
        [dto.idempotencyKey, user.id, inspectionId, canonicalJson(mapped)]
      );
      return mapped;
    });
    return response;
  }

  async listInspections(user: RequestUser): Promise<InspectionRecord[]> {
    if (!['OFFICER','ADMIN'].includes(user.role)) throw new ForbiddenException("Only verification professionals and administrators can list inspections.");
    const apps = await this.listApplications(user);
    const eligible = apps
      .filter((app) => ['INSPECTION_IN_PROGRESS','INSPECTION_COMPLETED','PASSED','INSPECTION_FAILED','CERTIFICATE_PENDING','CERTIFIED'].includes(app.status))
      .filter((app) => user.role !== 'OFFICER' || app.assignedOfficerId === user.id);
    const rows: InspectionRecord[] = [];
    for (const app of eligible) {
      try { rows.push(await this.getInspection(app.id, user)); } catch (error) {
        if (!(error instanceof NotFoundException)) throw error;
      }
    }
    return rows.sort((a,b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  }

  async getInspection(applicationId: string, user: RequestUser): Promise<InspectionRecord> {
    await this.policy.assertCanReadApplication(applicationId, user);
    if (user.role === "OFFICER") {
      const record = await this.policy.applicationRecord(applicationId);
      if (record.assignedOfficerId && record.assignedOfficerId !== user.id && ["ASSIGNED", "INSPECTION_IN_PROGRESS", "INSPECTION_COMPLETED", "PASSED", "INSPECTION_FAILED", "CERTIFIED"].includes(record.status)) {
        throw new ForbiddenException("This field job is assigned to another verification professional.");
      }
    }
    return this.getInspectionWith(this.db, applicationId);
  }

  async uploadInspectionEvidence(applicationId: string, kind: EvidenceKind, file: UploadedFileLike, metadata: {
    capturedAt?: string;
    capturedLatitude?: number;
    capturedLongitude?: number;
    capturedAccuracyMeters?: number;
    idempotencyKey?: string;
  }, user: RequestUser): Promise<InspectionEvidence> {
    if (!(evidenceKinds as readonly string[]).includes(String(kind))) {
      throw new BadRequestException("Invalid inspection evidence kind.");
    }
    if (metadata.capturedAt && Number.isNaN(new Date(metadata.capturedAt).getTime())) {
      throw new BadRequestException("capturedAt must be a valid timestamp.");
    }
    if (metadata.capturedLatitude != null && (metadata.capturedLatitude < -90 || metadata.capturedLatitude > 90)) {
      throw new BadRequestException("capturedLatitude must be between -90 and 90.");
    }
    if (metadata.capturedLongitude != null && (metadata.capturedLongitude < -180 || metadata.capturedLongitude > 180)) {
      throw new BadRequestException("capturedLongitude must be between -180 and 180.");
    }
    if (metadata.capturedAccuracyMeters != null && metadata.capturedAccuracyMeters < 0) {
      throw new BadRequestException("capturedAccuracyMeters cannot be negative.");
    }
    if (metadata.idempotencyKey && metadata.idempotencyKey.length > 160) {
      throw new BadRequestException("Evidence idempotency key is too long.");
    }
    await this.policy.assertCanInspectApplication(applicationId, user);
    if (metadata.idempotencyKey) {
      const previous = await this.db.query(
        `SELECT response_json FROM idempotency_keys WHERE key = $1 AND actor_user_id = $2 AND operation = 'EVIDENCE_UPLOAD'`,
        [metadata.idempotencyKey, user.id]
      );
      if (previous.rows[0]) return JSON.parse(previous.rows[0].response_json) as InspectionEvidence;
    }
    const inspection = await this.db.query("SELECT id FROM inspections WHERE application_id = $1", [applicationId]);
    if (!inspection.rows[0]) throw new BadRequestException("Start the inspection before uploading field evidence.");
    const stored = await this.storage.putEvidence(file.buffer, file.originalname, file.mimetype);
    const id = `EVD-${randomUUID().slice(0, 10).toUpperCase()}`;
    const evidence: InspectionEvidence = {
      id,
      inspectionId: inspection.rows[0].id,
      kind,
      storageKey: stored.storageKey,
      originalFilename: file.originalname,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes,
      sha256: stored.sha256,
      capturedAt: metadata.capturedAt ?? null,
      uploadedAt: new Date().toISOString(),
      capturedLatitude: metadata.capturedLatitude ?? null,
      capturedLongitude: metadata.capturedLongitude ?? null,
      capturedAccuracyMeters: metadata.capturedAccuracyMeters ?? null,
      createdBy: user.id
    };
    try {
      await this.db.transaction(async (client) => {
        await client.query(
          `INSERT INTO inspection_evidence
           (id, inspection_id, kind, storage_key, original_filename, mime_type, size_bytes, sha256, captured_at,
            uploaded_at, captured_latitude, captured_longitude, captured_accuracy_meters, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW(),$10,$11,$12,$13)`,
          [id, evidence.inspectionId, kind, stored.storageKey, file.originalname, stored.mimeType, stored.sizeBytes,
            stored.sha256, metadata.capturedAt ?? null, metadata.capturedLatitude ?? null, metadata.capturedLongitude ?? null,
            metadata.capturedAccuracyMeters ?? null, user.id]
        );
        await this.auditWith(client, user, "INSPECTION_EVIDENCE_UPLOADED", "inspection_evidence", id, {
          applicationId, inspectionId: evidence.inspectionId, kind, sha256: stored.sha256
        });
        if (metadata.idempotencyKey) {
          await client.query(
            `INSERT INTO idempotency_keys (key, actor_user_id, operation, entity_id, response_json)
             VALUES ($1,$2,'EVIDENCE_UPLOAD',$3,$4)`,
            [metadata.idempotencyKey, user.id, id, canonicalJson(evidence)]
          );
        }
      });
    } catch (error) {
      await this.storage.delete(stored.storageKey);
      throw error;
    }
    return evidence;
  }

  async inspectionEvidenceContent(applicationId: string, evidenceId: string, user: RequestUser) {
    await this.policy.assertCanReadApplication(applicationId, user);
    const result = await this.db.query(
      `SELECT e.original_filename, e.mime_type, e.storage_key, e.sha256
       FROM inspection_evidence e JOIN inspections ins ON ins.id = e.inspection_id
       WHERE e.id = $1 AND ins.application_id = $2`,
      [evidenceId, applicationId]
    );
    const row = result.rows[0];
    if (!row) throw new NotFoundException("Inspection evidence not found.");
    const buffer = await this.storage.get(row.storage_key);
    if (createHash("sha256").update(buffer).digest("hex") !== row.sha256) throw new BadRequestException("Stored evidence integrity check failed.");
    return { fileName: row.original_filename as string, mimeType: row.mime_type as string, buffer };
  }

  private async buildVerificationSummary(inspectionId: string): Promise<VerificationSummary> {
    const tests = await this.db.query(
      `SELECT test_code,test_name,result_status,evaluation_json,source_locator
       FROM inspection_test_results WHERE inspection_id=$1 ORDER BY captured_at,test_code`,
      [inspectionId]
    );
    const evidenceCount = Number((await this.db.query(
      "SELECT COUNT(*)::int AS count FROM inspection_evidence WHERE inspection_id=$1",
      [inspectionId]
    )).rows[0]?.count ?? 0);

    const calculationText = (raw: unknown): string | null => {
      const evaluation = parseUnknownJsonObject(raw);
      const value = (evaluation as any).measurementSummary;
      const metrics = Array.isArray(value) ? value : value ? [value] : [];
      const rendered = metrics.slice(0, 2).map((metric:any) => {
        const label = String(metric?.label ?? metric?.metric ?? "Calculated result");
        if (metric?.spread != null) return `${label}: spread ${Number(metric.spread).toFixed(6)}`;
        if (metric?.difference != null) {
          const pct = metric?.percentError == null ? "" : ` (${Number(metric.percentError).toFixed(4)}%)`;
          return `${label}: ${Number(metric.difference).toFixed(6)}${pct}`;
        }
        return null;
      }).filter(Boolean);
      return rendered.length ? rendered.join("; ") : null;
    };

    if (tests.rows.length) {
      const passedTests = tests.rows.filter((row:any) => row.result_status === "PASS").length;
      const failedTests = tests.rows.filter((row:any) => row.result_status === "FAIL").length;
      const recordedTests = tests.rows.filter((row:any) => ["RECORDED", "NOT_APPLICABLE"].includes(String(row.result_status))).length;
      return {
        testCount: tests.rows.length,
        passedTests,
        failedTests,
        recordedTests,
        evidenceCount,
        keyChecks: tests.rows.slice(0, 4).map((row:any) => ({
          code: row.test_code,
          name: row.test_name,
          result: row.result_status,
          calculation: calculationText(row.evaluation_json),
          sourceLocator: row.source_locator ?? null
        }))
      };
    }

    const measurements = await this.db.query(
      `SELECT point_code,nominal_value_kg,observed_value_kg,error_grams,allowed_error_grams,passed
       FROM inspection_measurements WHERE inspection_id=$1 ORDER BY nominal_value_kg`,
      [inspectionId]
    );
    return {
      testCount: measurements.rows.length,
      passedTests: measurements.rows.filter((row:any) => Boolean(row.passed)).length,
      failedTests: measurements.rows.filter((row:any) => !Boolean(row.passed)).length,
      recordedTests: 0,
      evidenceCount,
      keyChecks: measurements.rows.slice(0, 4).map((row:any) => ({
        code: row.point_code ?? "MPE_POINT",
        name: `NAWI load point ${Number(row.nominal_value_kg)} kg`,
        result: row.passed ? "PASS" : "FAIL",
        calculation: `Observed ${Number(row.observed_value_kg)} kg; error ${Number(row.error_grams).toFixed(3)} g; permitted ±${Number(row.allowed_error_grams).toFixed(3)} g`,
        sourceLocator: null
      }))
    };
  }

  async issueCertificate(applicationId: string, user: RequestUser): Promise<Certificate> {
    await this.policy.assertCanAdministerApplication(applicationId, user);
    const app = await this.getApplicationRaw(applicationId);
    if (app.status !== "PASSED") throw new BadRequestException("Only a passed inspection can proceed to certificate issuance.");
    const detailsResult = await this.db.query(
      `SELECT a.*, i.serial_number, i.manufacturer, i.model, i.type AS instrument_type, COALESCE(i.regulatory_type_code,i.type) AS regulatory_type_code, i.establishment_name,
              o.name AS organization_name, j.name AS jurisdiction_name,
              ins.id AS inspection_id, ins.overall_result, ins.rule_snapshot_json, ins.rule_snapshot_hash, ins.regulatory_rule_pack_status, ins.decision_mode, ins.completed_at AS inspection_completed_at,
              ins.admin_verified_at, ins.admin_verified_by, ins.admin_verification_note,
              verifier.display_name AS verifier_name, verifier_org.name AS verifier_org_name,
              admin_verifier.display_name AS admin_verifier_name
       FROM applications a
       JOIN instruments i ON i.id = a.instrument_id
       JOIN organizations o ON o.id = i.organization_id
       JOIN jurisdictions j ON j.id = a.jurisdiction_id
       JOIN inspections ins ON ins.application_id = a.id
       JOIN users verifier ON verifier.id = ins.officer_id
       JOIN organizations verifier_org ON verifier_org.id = verifier.organization_id
       LEFT JOIN users admin_verifier ON admin_verifier.id = ins.admin_verified_by
       WHERE a.id = $1`,
      [applicationId]
    );
    const details = detailsResult.rows[0];
    if (!details || details.overall_result !== "PASS") throw new BadRequestException("A completed passing inspection is required.");
    if (!details.admin_verified_at || !details.admin_verified_by) {
      throw new BadRequestException("Administrative verification review must be completed before certificate issuance.");
    }
    const profile = JSON.parse(details.rule_snapshot_json) as RuleProfile;
    if (sha256Canonical(profile) !== details.rule_snapshot_hash) throw new BadRequestException("The frozen rule profile snapshot failed its integrity check before certificate issuance.");
    if (await this.regulatory.isAvailable()) {
      const eligibleProfile = await this.regulatory.getRuleProfile(profile.code, profile.version, true);
      if (!eligibleProfile) throw new BadRequestException("The inspection rule pack is no longer available in the regulatory registry.");
      const packStatus = String(details.regulatory_rule_pack_status ?? (eligibleProfile as any).status ?? "");
      const humanReviewed = String(details.decision_mode ?? "") === "AUTHORIZED_HUMAN_REVIEW";
      if (packStatus !== "ACTIVE" && !humanReviewed) {
        throw new BadRequestException("A STRUCTURED/REVIEWED rule pack requires an authorized human PASS decision before certificate issuance.");
      }
    }
    const verificationSummary = await this.buildVerificationSummary(details.inspection_id);
    const issuedAt = new Date().toISOString();
    const validUntil = addUtcMonths(issuedAt, profile.validityMonths);
    const certificateNumber = `PHX-VC-${new Date().getUTCFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;
    const snapshot: CertificateSnapshot = {
      certificateNumber,
      applicationId,
      verificationType: details.verification_type,
      inspectionId: details.inspection_id,
      instrumentId: details.instrument_id,
      instrumentSerial: details.serial_number,
      instrumentManufacturer: details.manufacturer,
      instrumentModel: details.model,
      instrumentCategory: details.instrument_type,
      establishmentName: details.establishment_name,
      organizationName: details.organization_name,
      jurisdiction: details.jurisdiction_name,
      ruleProfileCode: profile.code,
      ruleProfileVersion: profile.version,
      ruleAuthority: profile.authority,
      ruleSourceReference: profile.sourceReference ?? null,
      ruleLegalStatus: profile.legalStatus,
      verificationResult: "PASS",
      issuingAuthority: details.verifier_org_name,
      issuingUser: user.displayName,
      issuedAt,
      validUntil,
      regulatoryTypeCode: details.regulatory_type_code ?? details.instrument_type,
      verifyingOfficerName: details.verifier_name ?? undefined,
      issuingOfficeName: details.verifier_org_name ?? undefined,
      inspectionDate: details.inspection_completed_at ? new Date(details.inspection_completed_at).toISOString() : issuedAt,
      decisionMode: details.decision_mode ?? "AUTOMATIC",
      adminVerifierName: details.admin_verifier_name ?? user.displayName,
      adminVerifiedAt: new Date(details.admin_verified_at).toISOString(),
      verificationSummary
    };
    const signature = this.signCertificate(snapshot);
    const pdf = await this.renderCertificatePdf(snapshot, "VALID", null, null);
    const pdfObject = await this.storage.putDocument(pdf, `${certificateNumber}.pdf`, "application/pdf");
    const certificateId = `CERT-${randomUUID().slice(0, 10).toUpperCase()}`;
    try {
      await this.db.transaction(async (client) => {
        await this.guardedTransitionWith(client, applicationId, "PASSED", "CERTIFICATE_PENDING", user, "CERTIFICATE_ISSUANCE_STARTED", { certificateNumber });
        await client.query(
          `INSERT INTO certificates
           (id, certificate_number, application_id, instrument_id, issued_at, valid_until, status,
            snapshot_json, snapshot_sha256, signature, pdf_storage_key, pdf_sha256)
           VALUES ($1,$2,$3,$4,$5,$6,'VALID',$7,$8,$9,$10,$11)`,
          [certificateId, certificateNumber, applicationId, details.instrument_id, issuedAt, validUntil,
            canonicalJson(snapshot), sha256Canonical(snapshot), signature, pdfObject.storageKey, pdfObject.sha256]
        );
        await this.guardedTransitionWith(client, applicationId, "CERTIFICATE_PENDING", "CERTIFIED", user, "CERTIFICATE_ISSUED", {
          certificateNumber, snapshotSha256: sha256Canonical(snapshot), pdfSha256: pdfObject.sha256
        });
      });
    } catch (error) {
      await this.storage.delete(pdfObject.storageKey);
      throw error;
    }
    return this.getCertificateByNumber(certificateNumber, user);
  }

  async revokeCertificate(certificateNumber: string, reason: string, user: RequestUser): Promise<Certificate> {
    if (user.role !== "ADMIN") throw new ForbiddenException("Administrative access is required.");
    const certificate = await this.getCertificateRaw(certificateNumber);
    await this.policy.assertCanAdministerApplication(certificate.application_id, user);
    if (certificate.status === "REVOKED") return this.getCertificateByNumber(certificateNumber, user);
    await this.db.transaction(async (client) => {
      await client.query("UPDATE certificates SET status = 'REVOKED', revoked_reason = $1, revoked_at = NOW() WHERE certificate_number = $2", [reason.trim(), certificateNumber]);
      await this.auditWith(client, user, "CERTIFICATE_REVOKED", "certificate", certificate.id, { certificateNumber, reason: reason.trim() });
    });
    return this.getCertificateByNumber(certificateNumber, user);
  }

  async listCertificates(user: RequestUser): Promise<Certificate[]> {
    const params: unknown[] = [];
    let where = "";
    if (user.role === "OWNER") {
      params.push(user.organizationId);
      where = "WHERE i.organization_id = $1";
    } else if (user.role === "OFFICER") {
      params.push(user.jurisdictionId, user.organizationId);
      where = `WHERE a.jurisdiction_id = $1 AND EXISTS (
        SELECT 1 FROM verification_scopes vs
        WHERE vs.organization_id = $2
          AND vs.instrument_type = ANY(ARRAY[
            COALESCE(i.regulatory_type_code, i.type), i.type,
            CASE WHEN COALESCE(i.regulatory_type_code, i.type)='NAWI' THEN 'NON_AUTOMATIC_WEIGHING_INSTRUMENT' ELSE NULL END,
            CASE WHEN COALESCE(i.regulatory_type_code, i.type)='LIQUIDS_OTHER_THAN_WATER' THEN 'FUEL_DISPENSER' ELSE NULL END,
            CASE WHEN COALESCE(i.regulatory_type_code, i.type)='LENGTH_MEASURES_NON_FLEXIBLE' THEN 'LENGTH_MEASURE' ELSE NULL END,
            CASE WHEN COALESCE(i.regulatory_type_code, i.type)='LIQUID_CAPACITY_MEASURES' THEN 'CAPACITY_MEASURE' ELSE NULL END
          ]::text[])
          AND vs.jurisdiction_id = a.jurisdiction_id
          AND vs.can_verify = TRUE AND vs.effective_from <= NOW() AND (vs.effective_until IS NULL OR vs.effective_until > NOW())
      )`;
    } else {
      params.push(user.jurisdictionId);
      where = "WHERE a.jurisdiction_id = $1";
    }
    const result = await this.db.query(
      `SELECT c.* FROM certificates c
       JOIN applications a ON a.id = c.application_id
       JOIN instruments i ON i.id = c.instrument_id
       ${where} ORDER BY c.issued_at DESC`,
      params
    );
    return result.rows.map(mapCertificate);
  }

  async getCertificateByNumber(certificateNumber: string, user: RequestUser): Promise<Certificate> {
    const raw = await this.getCertificateRaw(certificateNumber);
    await this.policy.assertCanReadApplication(raw.application_id, user);
    return mapCertificate(raw);
  }

  async verifyCertificate(certificateNumber: string): Promise<CertificateVerification> {
    const result = await this.db.query("SELECT * FROM certificates WHERE certificate_number = $1", [certificateNumber]);
    const row = result.rows[0];
    if (!row) return { certificateNumber, authentic: false, status: "NOT_FOUND" };
    let snapshot: CertificateSnapshot;
    try { snapshot = JSON.parse(row.snapshot_json) as CertificateSnapshot; }
    catch { return { certificateNumber, authentic: false, status: "TAMPERED" }; }
    const snapshotHashValid = sha256Canonical(snapshot) === row.snapshot_sha256;
    const signatureValid = this.signCertificate(snapshot) === row.signature;
    if (!snapshotHashValid || !signatureValid || snapshot.certificateNumber !== certificateNumber) {
      return { certificateNumber, authentic: false, status: "TAMPERED" };
    }
    const currentStatus = row.status === "REVOKED" ? "REVOKED" : new Date(snapshot.validUntil).getTime() <= Date.now() ? "EXPIRED" : "VALID";
    return {
      certificateNumber,
      authentic: true,
      status: currentStatus,
      instrumentId: snapshot.instrumentId,
      instrumentSerial: snapshot.instrumentSerial,
      establishmentName: snapshot.establishmentName,
      organizationName: snapshot.organizationName,
      instrumentType: snapshot.instrumentCategory,
      regulatoryTypeCode: snapshot.regulatoryTypeCode,
      verifyingOfficerName: snapshot.verifyingOfficerName,
      issuingOfficeName: snapshot.issuingOfficeName,
      inspectionDate: snapshot.inspectionDate,
      decisionMode: snapshot.decisionMode,
      adminVerifierName: snapshot.adminVerifierName,
      adminVerifiedAt: snapshot.adminVerifiedAt,
      verificationSummary: snapshot.verificationSummary,
      officerName: snapshot.verifyingOfficerName ?? snapshot.issuingUser,
      manufacturer: snapshot.instrumentManufacturer,
      model: snapshot.instrumentModel,
      verifiedOn: snapshot.issuedAt,
      issuedAt: snapshot.issuedAt,
      validUntil: snapshot.validUntil,
      jurisdiction: snapshot.jurisdiction,
      ruleProfileCode: snapshot.ruleProfileCode,
      ruleProfileVersion: snapshot.ruleProfileVersion,
      ruleAuthority: snapshot.ruleAuthority,
      ruleSourceReference: snapshot.ruleSourceReference ?? null,
      ruleLegalStatus: snapshot.ruleLegalStatus,
      issuingAuthority: snapshot.issuingAuthority,
      revokedReason: row.revoked_reason ?? null,
      revokedAt: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
      snapshotSha256: row.snapshot_sha256
    };
  }

  async certificateQrPng(certificateNumber: string): Promise<Buffer> {
    const verification = await this.verifyCertificate(certificateNumber);
    if (verification.status === "NOT_FOUND") throw new NotFoundException("Certificate not found.");
    const base = publicVerifyBaseUrl();
    return QRCode.toBuffer(`${base}/verify/${encodeURIComponent(certificateNumber)}`, { width: 420, margin: 2, errorCorrectionLevel: "M" });
  }

  async certificatePdf(certificateNumber: string): Promise<Buffer> {
    const verification = await this.verifyCertificate(certificateNumber);
    if (verification.status === "NOT_FOUND") throw new NotFoundException("Certificate not found.");
    if (!verification.authentic || verification.status === "TAMPERED") {
      throw new BadRequestException("Certificate integrity verification failed; a PDF cannot be served for this record.");
    }

    const row = await this.getCertificateRaw(certificateNumber);
    // The immutable issuance PDF may only be served while the certificate is currently VALID.
    // Revoked/expired records are re-rendered so a public PDF can never present stale validity.
    if (verification.status === "VALID" && row.pdf_storage_key && await this.storage.exists(row.pdf_storage_key)) {
      const buffer = await this.storage.get(row.pdf_storage_key);
      const hash = createHash("sha256").update(buffer).digest("hex");
      if (row.pdf_sha256 && hash !== row.pdf_sha256) throw new BadRequestException("Stored certificate PDF failed its integrity check.");
      return buffer;
    }
    const snapshot = JSON.parse(row.snapshot_json) as CertificateSnapshot;
    return this.renderCertificatePdf(snapshot, verification.status, row.revoked_reason, row.revoked_at);
  }

  async getRuleProfiles(): Promise<RuleProfile[]> {
    if (await this.regulatory.isAvailable()) return this.regulatory.listActiveRuleProfiles();
    const result = await this.db.query("SELECT * FROM rule_profiles WHERE legal_status <> 'DEMONSTRATION_ONLY' ORDER BY code, effective_from DESC");
    return result.rows.map(mapRuleProfile);
  }

  async search(query: string, user: RequestUser) {
    const needle = `%${query.trim().toLowerCase()}%`;
    if (!query.trim()) return { instruments: [], applications: [], certificates: [] };
    const instruments = (await this.listInstruments(user)).filter((item) =>
      [item.id, item.serialNumber, item.manufacturer, item.model, item.establishmentName].some((value) => value.toLowerCase().includes(query.trim().toLowerCase()))
    ).slice(0, 12);
    const applications = (await this.listApplications(user)).filter((item) =>
      [item.id, item.instrumentSerial ?? "", item.establishmentName ?? "", item.status].some((value) => value.toLowerCase().includes(query.trim().toLowerCase()))
    ).slice(0, 12);
    const certificates = (await this.listCertificates(user)).filter((item) =>
      [item.certificateNumber, item.instrumentSerial, item.establishmentName].some((value) => value.toLowerCase().includes(query.trim().toLowerCase()))
    ).slice(0, 12);
    void needle;
    return { instruments, applications, certificates };
  }

  async listNotifications(user: RequestUser, unreadOnly = false) {
    const result = await this.db.query(
      `SELECT * FROM notifications
       WHERE (user_id=$1 OR (user_id IS NULL AND organization_id=$2))
         AND ($3::boolean=FALSE OR read_at IS NULL)
       ORDER BY created_at DESC LIMIT 200`,
      [user.id,user.organizationId,unreadOnly]
    );
    return result.rows.map((row)=>({
      id:row.id,type:row.type,title:row.title,message:row.message,entityType:row.entity_type??null,entityId:row.entity_id??null,
      readAt:row.read_at?new Date(row.read_at).toISOString():null,createdAt:new Date(row.created_at).toISOString()
    }));
  }

  async markNotificationRead(notificationId: string, user: RequestUser) {
    const result = await this.db.query(
      `UPDATE notifications SET read_at=COALESCE(read_at,NOW())
       WHERE id=$1 AND (user_id=$2 OR (user_id IS NULL AND organization_id=$3))
       RETURNING *`,[notificationId,user.id,user.organizationId]
    );
    const row=result.rows[0];
    if(!row) throw new NotFoundException("Notification not found.");
    return {id:row.id,readAt:new Date(row.read_at).toISOString()};
  }

  async markAllNotificationsRead(user: RequestUser) {
    const result = await this.db.query(
      `UPDATE notifications SET read_at=COALESCE(read_at,NOW())
       WHERE (user_id=$1 OR (user_id IS NULL AND organization_id=$2)) AND read_at IS NULL
       RETURNING id`,
      [user.id, user.organizationId]
    );
    return { updated: result.rows.length };
  }

  async listApiRequests(user: RequestUser, options: { limit?: number; statusCode?: number; requestId?: string } = {}) {
    if (user.role !== "ADMIN") throw new ForbiddenException("Administrative access is required.");
    const limit = Math.min(500, Math.max(1, Number(options.limit ?? 100)));
    const params: unknown[] = [];
    const conditions: string[] = [];
    if (options.statusCode != null && Number.isInteger(options.statusCode)) {
      params.push(options.statusCode);
      conditions.push(`status_code=$${params.length}`);
    }
    if (options.requestId?.trim()) {
      params.push(options.requestId.trim());
      conditions.push(`request_id=$${params.length}`);
    }
    params.push(limit);
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const result = await this.db.query(
      `SELECT request_id,user_id,user_role,organization_id,method,path,status_code,duration_ms,error_code,created_at
       FROM api_request_log ${where}
       ORDER BY created_at DESC LIMIT $${params.length}`,
      params
    );
    return result.rows.map((row) => ({
      requestId: row.request_id,
      userId: row.user_id ?? null,
      userRole: row.user_role ?? null,
      organizationId: row.organization_id ?? null,
      method: row.method,
      path: row.path,
      statusCode: Number(row.status_code),
      durationMs: Number(row.duration_ms),
      errorCode: row.error_code ?? null,
      createdAt: new Date(row.created_at).toISOString()
    }));
  }

  async getAudit(user: RequestUser): Promise<AuditEvent[]> {
    if (user.role !== "ADMIN") throw new ForbiddenException("Administrative access is required.");
    const result = await this.db.query(
      `SELECT e.*, u.display_name AS actor_name
       FROM audit_events e LEFT JOIN users u ON u.id = e.actor_user_id
       ORDER BY e.sequence_number DESC LIMIT 500`
    );
    return result.rows.map((row) => ({
      id: row.id,
      sequenceNumber: Number(row.sequence_number),
      actorUserId: row.actor_user_id,
      actorName: row.actor_name ?? undefined,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      details: JSON.parse(row.details_json),
      previousHash: row.previous_hash,
      eventHash: row.event_hash,
      createdAt: new Date(row.created_at).toISOString()
    }));
  }

  async verifyAuditIntegrity(user: RequestUser): Promise<{ valid: boolean; eventsChecked: number; firstBrokenEventId?: string; noForks: boolean }> {
    if (user.role !== "ADMIN") throw new ForbiddenException("Administrative access is required.");
    const result = await this.db.query("SELECT * FROM audit_events ORDER BY sequence_number ASC");
    const events = result.rows;
    const seenHashes = new Set<string>();
    let previousHash: string | null = null;
    let expectedSequence = 1;
    for (const event of events) {
      const sequence = Number(event.sequence_number);
      const expectedHash = this.signAuditEvent({
        sequenceNumber: sequence,
        id: event.id,
        actorUserId: event.actor_user_id,
        action: event.action,
        entityType: event.entity_type,
        entityId: event.entity_id,
        detailsJson: event.details_json,
        createdAt: new Date(event.created_at).toISOString(),
        previousHash
      });
      if (sequence !== expectedSequence || event.previous_hash !== previousHash || event.event_hash !== expectedHash || seenHashes.has(event.event_hash)) {
        return { valid: false, eventsChecked: expectedSequence - 1, firstBrokenEventId: event.id, noForks: false };
      }
      seenHashes.add(event.event_hash);
      previousHash = event.event_hash;
      expectedSequence += 1;
    }
    const state = await this.db.query("SELECT last_sequence, last_hash FROM audit_chain_state WHERE id = 1");
    const leaf = state.rows[0];
    if (events.length === 0) {
      const emptyStateValid = !leaf || (Number(leaf.last_sequence) === 0 && (leaf.last_hash ?? null) === null);
      return { valid: emptyStateValid, eventsChecked: 0, noForks: true };
    }
    const stateValid = Boolean(leaf) && Number(leaf.last_sequence) === events.length && (leaf.last_hash ?? null) === previousHash;
    return { valid: stateValid, eventsChecked: events.length, noForks: seenHashes.size === events.length };
  }

  private async resolveJurisdiction(district: string, state: string) {
    const result = await this.db.query(
      `SELECT * FROM jurisdictions WHERE LOWER(district) = LOWER($1) AND LOWER(state) = LOWER($2) AND active = TRUE LIMIT 1`,
      [district.trim(), state.trim()]
    );
    if (!result.rows[0]) throw new BadRequestException("No active Legal Metrology jurisdiction mapping exists for this district/state in Phoenix configuration.");
    return result.rows[0];
  }

  private async transition(id: string, next: ApplicationStatus, user: RequestUser, action: string) {
    const current = await this.getApplicationRaw(id);
    if (!canTransition(current.status, next)) throw new BadRequestException(`Cannot move application from ${current.status} to ${next}.`);
    return this.db.transaction(async (client) => {
      await this.guardedTransitionWith(client, id, current.status, next, user, action, {});
      return this.getApplicationRawMappedWith(client, id);
    });
  }

  private async guardedTransitionWith(client: QueryableClient, id: string, from: ApplicationStatus, to: ApplicationStatus, user: RequestUser, action: string, details: Record<string, unknown>) {
    if (!canTransition(from, to)) throw new BadRequestException(`Cannot move application from ${from} to ${to}.`);
    const update = await client.query(
      `UPDATE applications SET status = $1, version = version + 1, updated_at = NOW()
       WHERE id = $2 AND status = $3 RETURNING id`,
      [to, id, from]
    );
    if (!update.rows.length) throw new ConflictException("The application changed concurrently. Refresh and retry the workflow action.");
    await this.auditWith(client, user, action, "application", id, { from, to, ...details });
    await this.notifyApplicationStateWith(client,id,to,user);
  }

  private async notifyApplicationStateWith(client: QueryableClient, applicationId: string, status: ApplicationStatus, actor: RequestUser) {
    try {
      const parties=await client.query(
        `SELECT i.organization_id,a.assigned_officer_id FROM applications a JOIN instruments i ON i.id=a.instrument_id WHERE a.id=$1`,
        [applicationId]
      );
      const row=parties.rows[0];
      if(!row) return;
      const text=applicationStatusNotification(status);
      if(row.organization_id && row.organization_id!==actor.organizationId){
        await client.query(
          `INSERT INTO notifications(id,organization_id,type,title,message,entity_type,entity_id,created_at) VALUES($1,$2,'APPLICATION_STATUS',$3,$4,'application',$5,NOW())`,
          [`NOTIF-${randomUUID()}`,row.organization_id,text.title,text.message,applicationId]
        );
      }
      if(row.assigned_officer_id && row.assigned_officer_id!==actor.id){
        await client.query(
          `INSERT INTO notifications(id,user_id,type,title,message,entity_type,entity_id,created_at) VALUES($1,$2,'APPLICATION_STATUS',$3,$4,'application',$5,NOW())`,
          [`NOTIF-${randomUUID()}`,row.assigned_officer_id,text.title,text.message,applicationId]
        );
      }
    } catch {
      // Notifications must never break the regulated transaction itself.
    }
  }

  private evaluate(profile: RuleProfile, dto: CompleteInspectionDto) {
    try {
      return evaluateInspection(profile, {
        serialMatched: dto.serialMatched,
        sealChecked: dto.sealChecked,
        visualInspectionPassed: dto.visualInspectionPassed,
        repeatabilityPassed: dto.repeatabilityPassed,
        eccentricLoadingPassed: dto.eccentricLoadingPassed,
        discriminationPassed: dto.discriminationPassed
      }, dto.measurements);
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : "Inspection measurements are invalid.");
    }
  }

  private async getApplicationRaw(id: string) {
    const result = await this.db.query(
      `SELECT a.*, i.type AS instrument_type, COALESCE(i.regulatory_type_code,i.type) AS regulatory_type_code
       FROM applications a JOIN instruments i ON i.id = a.instrument_id WHERE a.id = $1`,
      [id]
    );
    if (!result.rows[0]) throw new NotFoundException("Application not found.");
    return result.rows[0];
  }

  private async getApplicationRawMappedWith(client: QueryableClient, id: string) {
    const result = await client.query(`${applicationSelectSql} WHERE a.id = $1`, [id]);
    if (!result.rows[0]) throw new NotFoundException("Application not found.");
    return mapApplication(result.rows[0]);
  }

  private async getRuleProfile(code: string, version?: string): Promise<RuleProfile> {
    if (!code) throw new BadRequestException("No rule profile is attached to this application.");
    if (await this.regulatory.isAvailable()) {
      // Structured/reviewed packs may drive scheduling and Officer plans;
      // automatic server evaluation is separately gated by server_evaluator_ready + ACTIVE status.
      const regulatoryProfile = await this.regulatory.getRuleProfile(code, version, true);
      if (regulatoryProfile) return regulatoryProfile;
      // When the normalized regulatory SQL layer is present it is authoritative.
      // Never fall back to a stale legacy rule_profiles row that could bypass
      // ACTIVE/REVIEWED/STRUCTURED status and effective-date filtering.
      throw new NotFoundException(`No eligible regulatory rule profile ${code}${version ? `@${version}` : ""}.`);
    }
    const params: unknown[] = [code];
    const versionClause = version ? "AND version = $2" : "";
    if (version) params.push(version);
    const result = await this.db.query(`SELECT * FROM rule_profiles WHERE code = $1 ${versionClause} ORDER BY effective_from DESC LIMIT 1`, params);
    if (!result.rows[0]) throw new NotFoundException(`Unknown rule profile ${code}${version ? `@${version}` : ""}.`);
    return mapRuleProfile(result.rows[0]);
  }

  private async materializeRuleProfile(app: any, baseProfile: RuleProfile): Promise<RuleProfile> {
    if (baseProfile.code !== "LMGR2011_NAWI") return baseProfile;
    const instrumentResult = await this.db.query("SELECT * FROM instruments WHERE id = $1", [app.instrument_id]);
    if (!instrumentResult.rows[0]) throw new NotFoundException("Instrument not found for regulatory rule materialization.");
    try {
      if (await this.regulatory.isAvailable()) return this.regulatory.materializeNawiProfile(baseProfile, mapInstrument(instrumentResult.rows[0]));
      // Automated pg-mem tests retain the legacy source-derived implementation.
      const { deriveNawiRuleProfile } = await import("@phoenix/core");
      return deriveNawiRuleProfile(baseProfile, mapInstrument(instrumentResult.rows[0]));
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : "Unable to derive the NAWI regulatory rule profile for this instrument.");
    }
  }

  private async getInspectionWith(queryable: Pick<QueryableClient, "query">, applicationId: string): Promise<InspectionRecord> {
    const result = await queryable.query(
      `SELECT ins.*, u.display_name AS officer_name, admin_user.display_name AS admin_verifier_name
       FROM inspections ins
       JOIN users u ON u.id = ins.officer_id
       LEFT JOIN users admin_user ON admin_user.id = ins.admin_verified_by
       WHERE ins.application_id = $1`,
      [applicationId]
    );
    const row = result.rows[0];
    if (!row) throw new NotFoundException("Inspection record not found.");
    const measurements = await queryable.query(
      "SELECT * FROM inspection_measurements WHERE inspection_id = $1 ORDER BY nominal_value_kg",
      [row.id]
    );
    const evidence = await queryable.query(
      "SELECT * FROM inspection_evidence WHERE inspection_id = $1 ORDER BY uploaded_at DESC",
      [row.id]
    );
    let dynamicResults: any[] = [];
    try {
      const dynamic = await queryable.query(
        "SELECT * FROM inspection_test_results WHERE inspection_id = $1 ORDER BY captured_at,test_code",
        [row.id]
      );
      dynamicResults = dynamic.rows.map(mapDynamicTestResult);
    } catch {
      // Backward-compatible with pre-v1 test databases that do not yet have migration 009.
    }
    return {
      id: row.id,
      applicationId: row.application_id,
      officerId: row.officer_id,
      officerName: row.officer_name,
      startedAt: new Date(row.started_at).toISOString(),
      completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
      notes: row.notes ?? null,
      gpsLatitude: row.gps_latitude == null ? null : Number(row.gps_latitude),
      gpsLongitude: row.gps_longitude == null ? null : Number(row.gps_longitude),
      gpsAccuracyMeters: row.gps_accuracy_meters == null ? null : Number(row.gps_accuracy_meters),
      gpsCapturedAt: row.gps_captured_at ? new Date(row.gps_captured_at).toISOString() : null,
      serialMatched: Boolean(row.serial_matched),
      sealChecked: Boolean(row.seal_checked),
      visualInspectionPassed: Boolean(row.visual_inspection_passed),
      repeatabilityPassed: Boolean(row.repeatability_passed),
      eccentricLoadingPassed: Boolean(row.eccentric_loading_passed),
      discriminationPassed: Boolean(row.discrimination_passed),
      overallResult: row.overall_result ?? null,
      measurements: measurements.rows.map((measurement) => ({
        id: measurement.id,
        sectionCode: measurement.section_code ?? undefined,
        pointCode: measurement.point_code ?? undefined,
        nominalValueKg: Number(measurement.nominal_value_kg),
        observedValueKg: Number(measurement.observed_value_kg),
        errorGrams: Number(measurement.error_grams),
        allowedErrorGrams: Number(measurement.allowed_error_grams),
        passed: Boolean(measurement.passed)
      })),
      evidence: evidence.rows.map(mapEvidence),
      ruleProfileCode: row.rule_profile_code,
      ruleProfileVersion: row.rule_profile_version,
      ruleSnapshotHash: row.rule_snapshot_hash,
      regulatoryTypeCode: row.regulatory_type_code ?? null,
      regulatoryRulePackId: row.regulatory_rule_pack_id ?? null,
      regulatoryRulePackStatus: row.regulatory_rule_pack_status ?? null,
      regulatoryEvaluatorReady: Boolean(row.regulatory_evaluator_ready),
      regulatoryPlanHash: row.regulatory_plan_hash ?? null,
      decisionMode: row.decision_mode ?? null,
      decisionReason: row.decision_reason ?? null,
      decisionBy: row.decision_by ?? null,
      decisionAt: row.decision_at ? new Date(row.decision_at).toISOString() : null,
      adminVerifiedBy: row.admin_verified_by ?? null,
      adminVerifierName: row.admin_verifier_name ?? null,
      adminVerifiedAt: row.admin_verified_at ? new Date(row.admin_verified_at).toISOString() : null,
      adminVerificationNote: row.admin_verification_note ?? null,
      dynamicTestResults: dynamicResults,
      version: Number(row.version)
    };
  }

  private async getCertificateRaw(certificateNumber: string) {
    const result = await this.db.query("SELECT * FROM certificates WHERE certificate_number = $1", [certificateNumber]);
    if (!result.rows[0]) throw new NotFoundException("Certificate not found.");
    return result.rows[0];
  }

  private signCertificate(snapshot: CertificateSnapshot) {
    const secret = process.env.CERTIFICATE_SIGNING_SECRET ?? "phoenix-dev-certificate-secret-change-me";
    return createHmac("sha256", secret).update(canonicalCertificatePayload(snapshot)).digest("hex");
  }

  private signAuditEvent(input: {
    sequenceNumber: number;
    id: string;
    actorUserId: string;
    action: string;
    entityType: string;
    entityId: string;
    detailsJson: string;
    createdAt: string;
    previousHash: string | null;
  }) {
    const secret = process.env.AUDIT_CHAIN_SECRET ?? process.env.CERTIFICATE_SIGNING_SECRET ?? "phoenix-dev-audit-chain-change-me";
    return createHmac("sha256", secret)
      .update([input.sequenceNumber, input.id, input.actorUserId, input.action, input.entityType, input.entityId, input.detailsJson, input.createdAt, input.previousHash ?? ""].join("|"))
      .digest("hex");
  }

  private async auditWith(client: QueryableClient, user: RequestUser, action: string, entityType: string, entityId: string, details: Record<string, unknown>) {
    const stateResult = await client.query("UPDATE audit_chain_state SET last_sequence = last_sequence WHERE id = 1 RETURNING last_sequence, last_hash");
    let state = stateResult.rows[0];
    if (!state) {
      await client.query("INSERT INTO audit_chain_state (id, last_sequence, last_hash) VALUES (1,0,NULL)");
      state = { last_sequence: 0, last_hash: null };
    }
    const sequenceNumber = Number(state.last_sequence) + 1;
    const previousHash = state.last_hash ?? null;
    const id = `AUD-${randomUUID().slice(0, 12).toUpperCase()}`;
    const createdAt = new Date().toISOString();
    const detailsJson = canonicalJson(details);
    const eventHash = this.signAuditEvent({ sequenceNumber, id, actorUserId: user.id, action, entityType, entityId, detailsJson, createdAt, previousHash });
    await client.query(
      `INSERT INTO audit_events
       (id, sequence_number, actor_user_id, action, entity_type, entity_id, details_json, previous_hash, event_hash, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [id, sequenceNumber, user.id, action, entityType, entityId, detailsJson, previousHash, eventHash, createdAt]
    );
    await client.query("UPDATE audit_chain_state SET last_sequence = $1, last_hash = $2 WHERE id = 1", [sequenceNumber, eventHash]);
  }

  private async renderCertificatePdf(snapshot: CertificateSnapshot, status: string, revokedReason?: string | null, revokedAt?: string | null): Promise<Buffer> {
    const qrBase = publicVerifyBaseUrl();
    const qr = await QRCode.toBuffer(`${qrBase}/verify/${encodeURIComponent(snapshot.certificateNumber)}`, { width: 300, margin: 1 });
    return new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      const doc = new PDFDocument({ size: "A4", margin: 54, info: { Title: `Phoenix Certificate ${snapshot.certificateNumber}`, Author: "Phoenix", CreationDate: new Date(snapshot.issuedAt), ModDate: new Date(snapshot.issuedAt) } });
      doc.on("data", (chunk: Buffer | Uint8Array) => chunks.push(Buffer.from(chunk)));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);
      doc.fontSize(10).fillColor("#315148").text("PHOENIX · SIH26036", { characterSpacing: 1.2 });
      doc.moveDown(1.4);
      doc.fontSize(28).fillColor("#10251f").text("Verification Certificate");
      doc.moveDown(0.2);
      doc.fontSize(10).fillColor("#6a766f").text("Phoenix prototype verification record — source-derived regulatory profile; statutory verification remains with authorized Legal Metrology personnel");
      doc.moveDown(1.6);
      doc.strokeColor("#d9ded8").moveTo(54, doc.y).lineTo(541, doc.y).stroke();
      doc.moveDown(1.4);
      const rows: Array<[string, string]> = [
        ["Certificate", snapshot.certificateNumber],
        ["Instrument", `${snapshot.instrumentManufacturer} ${snapshot.instrumentModel}`],
        ["Serial", snapshot.instrumentSerial],
        ["Establishment", snapshot.establishmentName],
        ["Organization", snapshot.organizationName],
        ["Jurisdiction", snapshot.jurisdiction],
        ["Verification", snapshot.verificationType],
        ["Rule profile", `${snapshot.ruleProfileCode} · ${snapshot.ruleProfileVersion}`],
        ["Rule source", snapshot.ruleSourceReference ?? snapshot.ruleAuthority ?? "Configured rule profile"],
        ["Issuing authority", snapshot.issuingAuthority],
        ...(snapshot.verifyingOfficerName ? [["Verifying officer", snapshot.verifyingOfficerName] as [string, string]] : []),
        ...(snapshot.inspectionDate ? [["Inspection date", new Date(snapshot.inspectionDate).toLocaleString("en-IN", { timeZone: "UTC" }) + " UTC"] as [string, string]] : []),
        ...(snapshot.decisionMode ? [["Decision mode", snapshot.decisionMode] as [string, string]] : []),
        ...(snapshot.adminVerifierName ? [["Admin verification", `${snapshot.adminVerifierName}${snapshot.adminVerifiedAt ? ` · ${new Date(snapshot.adminVerifiedAt).toLocaleString("en-IN", { timeZone: "UTC" })} UTC` : ""}`] as [string, string]] : []),
        ...(snapshot.verificationSummary ? [["Verification summary", `${snapshot.verificationSummary.testCount} tests · ${snapshot.verificationSummary.passedTests} pass · ${snapshot.verificationSummary.evidenceCount} evidence files`] as [string, string]] : []),
        ["Issued", new Date(snapshot.issuedAt).toLocaleString("en-IN", { timeZone: "UTC" }) + " UTC"],
        ["Valid until", new Date(snapshot.validUntil).toLocaleString("en-IN", { timeZone: "UTC" }) + " UTC"],
        ["Status", status]
      ];
      for (const [label, value] of rows) {
        const y = doc.y;
        doc.fontSize(9).fillColor("#77817b").text(label.toUpperCase(), 54, y, { width: 130 });
        doc.fontSize(11).fillColor("#10251f").text(value, 190, y, { width: 245 });
        doc.moveDown(0.9);
      }
      if (status === "REVOKED") {
        doc.moveDown(0.5);
        doc.fontSize(11).fillColor("#8a3c2f").text(`Revoked${revokedAt ? ` · ${new Date(revokedAt).toISOString()}` : ""}`);
        if (revokedReason) doc.fontSize(9).fillColor("#6a514d").text(revokedReason);
      }
      doc.image(qr, 430, 540, { width: 110, height: 110 });
      doc.fontSize(8).fillColor("#6a766f").text("Scan to verify the immutable server-side issuance snapshot.", 390, 658, { width: 150, align: "center" });
      doc.strokeColor("#d9ded8").moveTo(54, 710).lineTo(541, 710).stroke();
      doc.fontSize(8).fillColor("#7b837f").text("Physical verification by authorized Legal Metrology personnel remains authoritative. This SIH prototype certificate is not a government digital signature.", 54, 725, { width: 487, align: "left" });
      doc.end();
    });
  }
}

const applicationSelectSql = `
  SELECT a.*, i.serial_number AS instrument_serial, i.establishment_name, i.type AS instrument_type, COALESCE(i.regulatory_type_code,i.type) AS regulatory_type_code,
         j.name AS jurisdiction_name,
         officer.display_name AS assigned_officer_name,
         officer_org.name AS assigned_organization_name,
         officer_org.type AS assigned_organization_type
  FROM applications a
  JOIN instruments i ON i.id = a.instrument_id
  JOIN jurisdictions j ON j.id = a.jurisdiction_id
  LEFT JOIN users officer ON officer.id = a.assigned_officer_id
  LEFT JOIN organizations officer_org ON officer_org.id = officer.organization_id
`;

function mapInstrument(row: any): Instrument {
  return {
    id: row.id,
    organizationId: row.organization_id,
    ownerName: row.owner_name,
    establishmentName: row.establishment_name,
    type: row.type,
    regulatoryTypeCode: row.regulatory_type_code ?? null,
    regulatoryParameters: parseJsonRecord(row.regulatory_parameters_json),
    status: row.status ?? "REGISTERED",
    manufacturer: row.manufacturer,
    model: row.model,
    serialNumber: row.serial_number,
    maxCapacity: row.max_capacity ?? null,
    location: row.location,
    district: row.district,
    state: row.state,
    jurisdictionId: row.jurisdiction_id,
    capacityValue: row.capacity_value == null ? null : Number(row.capacity_value),
    capacityUnit: row.capacity_unit ?? null,
    minimumCapacityValue: row.minimum_capacity_value == null ? null : Number(row.minimum_capacity_value),
    verificationScaleInterval: row.verification_scale_interval == null ? null : Number(row.verification_scale_interval),
    scaleInterval: row.scale_interval == null ? null : Number(row.scale_interval),
    accuracyClass: row.accuracy_class ?? null,
    modelApprovalReference: row.model_approval_reference ?? null,
    installationAddress: row.installation_address ?? null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined
  };
}


function applicationStatusNotification(status: ApplicationStatus) {
  const map: Partial<Record<ApplicationStatus,{title:string;message:string}>>={
    SUBMITTED:{title:"Application submitted",message:"A verification application has been submitted for scrutiny."},
    UNDER_REVIEW:{title:"Scrutiny started",message:"The verification application is under review."},
    RETURNED_FOR_CORRECTION:{title:"Correction required",message:"The verification application was returned for correction."},
    READY_TO_SCHEDULE:{title:"Ready to schedule",message:"Scrutiny is complete and the verification can be scheduled."},
    SCHEDULED:{title:"Inspection scheduled",message:"A field verification inspection has been scheduled."},
    ASSIGNED:{title:"Inspection assigned",message:"A verification professional has been assigned."},
    INSPECTION_IN_PROGRESS:{title:"Inspection started",message:"The physical verification inspection is in progress."},
    INSPECTION_COMPLETED:{title:"Inspection completed",message:"Field observations have been submitted for determination."},
    PASSED:{title:"Verification passed",message:"The authorized inspection result is PASS and is ready for certificate processing."},
    INSPECTION_FAILED:{title:"Verification failed",message:"The inspection result is FAIL. Review the application for the next permitted action."},
    CERTIFICATE_PENDING:{title:"Certificate processing",message:"The verification certificate is being prepared."},
    CERTIFIED:{title:"Certificate issued",message:"A Legal Metrology verification certificate has been issued."}
  };
  return map[status]??{title:`Application ${status.replaceAll("_"," ").toLowerCase()}`,message:`Application state changed to ${status}.`};
}

function mapDynamicTestResult(row: any) {
  return {
    id: row.id,
    inspectionId: row.inspection_id,
    testCode: row.test_code,
    testName: row.test_name,
    testType: row.test_type,
    evaluationMode: row.evaluation_mode,
    resultStatus: row.result_status,
    inputs: parseJsonRecord(row.inputs_json),
    evaluation: parseUnknownJsonObject(row.evaluation_json),
    notes: row.notes ?? null,
    sourceLocator: row.source_locator ?? null,
    capturedAt: new Date(row.captured_at).toISOString(),
    capturedBy: row.captured_by,
    updatedAt: new Date(row.updated_at).toISOString()
  };
}

function parseUnknownJsonObject(value: unknown): Record<string, unknown> {
  if (value == null) return {};
  if (typeof value === "object") return value as Record<string, unknown>;
  try { return JSON.parse(String(value)) as Record<string, unknown>; } catch { return {}; }
}

function validateDynamicInput(input: any, value: unknown) {
  const type = String(input.dataType ?? input.data_type ?? "TEXT").toUpperCase();
  const constraints = input.constraints ?? {};
  if (["NUMBER","INTEGER","DECIMAL"].includes(type)) {
    const n = Number(value);
    if (!Number.isFinite(n)) throw new BadRequestException(`${input.label ?? input.code} must be numeric.`);
    if (type === "INTEGER" && !Number.isInteger(n)) throw new BadRequestException(`${input.label ?? input.code} must be an integer.`);
    const min = constraints.min ?? constraints.gte;
    const max = constraints.max ?? constraints.lte;
    if (min != null && n < Number(min)) throw new BadRequestException(`${input.label ?? input.code} must be at least ${min}.`);
    if (max != null && n > Number(max)) throw new BadRequestException(`${input.label ?? input.code} must not exceed ${max}.`);
    if (constraints.gt != null && n <= Number(constraints.gt)) throw new BadRequestException(`${input.label ?? input.code} must be greater than ${constraints.gt}.`);
    if (constraints.lt != null && n >= Number(constraints.lt)) throw new BadRequestException(`${input.label ?? input.code} must be less than ${constraints.lt}.`);
  } else if (type === "BOOLEAN") {
    if (typeof value !== "boolean") throw new BadRequestException(`${input.label ?? input.code} must be true or false.`);
  } else if (type === "DATE" || type === "DATETIME") {
    if (Number.isNaN(new Date(String(value)).getTime())) throw new BadRequestException(`${input.label ?? input.code} must be a valid date/time.`);
  } else {
    const allowed = Array.isArray(constraints.enum) ? constraints.enum.map(String) : [];
    if (allowed.length && !allowed.includes(String(value))) throw new BadRequestException(`${input.label ?? input.code} must be one of: ${allowed.join(", ")}.`);
  }
}

function regulatoryScopeCandidates(canonical: string | null | undefined, legacy?: string | null): string[] {
  const code = String(canonical || legacy || "");
  const values = new Set<string>([code, String(legacy || "")].filter(Boolean));
  if (code === "NAWI") { values.add("NON_AUTOMATIC_WEIGHING_INSTRUMENT"); values.add("WEIGHBRIDGE"); }
  if (code === "LIQUIDS_OTHER_THAN_WATER") values.add("FUEL_DISPENSER");
  if (code === "LENGTH_MEASURES_NON_FLEXIBLE") values.add("LENGTH_MEASURE");
  if (code === "LIQUID_CAPACITY_MEASURES") values.add("CAPACITY_MEASURE");
  return [...values];
}

function parseJsonRecord(value: unknown): Record<string, string | number | boolean | null> {
  if (value == null) return {};
  if (typeof value === "object") return value as Record<string, string | number | boolean | null>;
  try { return JSON.parse(String(value)) as Record<string, string | number | boolean | null>; } catch { return {}; }
}

function publicVerifyBaseUrl(): string {
  const configured = (process.env.PUBLIC_VERIFY_BASE_URL ?? process.env.FRONTEND_PUBLIC_URL)?.trim()?.replace(/\/$/, "");
  const isProduction = process.env.NODE_ENV === "production";
  const isLoopback = !configured || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configured);

  // Production must use an explicit public URL — never auto-detect.
  if (isProduction && isLoopback) {
    return configured || "http://127.0.0.1:5173";
  }
  if (!isLoopback) {
    return configured!;
  }

  // Development LAN auto-detection: skip virtual/VPN/container adapters.
  const virtualAdapterPatterns = /\b(vmware|virtualbox|hyper-v|vethernet|docker|veth|wsl|utun|tailscale|zerotier|nordlynx|mullvad|wireguard|tap-|tun-|ham-)/i;
  const portMatch = configured ? configured.match(/:(\d+)$/) : null;
  const port = portMatch ? portMatch[1] : "5173";

  for (const [adapterName, entries] of Object.entries(networkInterfaces())) {
    if (virtualAdapterPatterns.test(adapterName)) continue;
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) {
        return `http://${entry.address}:${port}`;
      }
    }
  }
  return configured || "http://127.0.0.1:5173";
}

function mapApplication(row: any): VerificationApplication {
  return {
    id: row.id,
    instrumentId: row.instrument_id,
    instrumentSerial: row.instrument_serial ?? undefined,
    establishmentName: row.establishment_name ?? undefined,
    instrumentType: row.instrument_type ?? undefined,
    regulatoryTypeCode: row.regulatory_type_code ?? row.instrument_type ?? null,
    verificationType: row.verification_type,
    status: row.status,
    jurisdiction: row.jurisdiction_name ?? row.jurisdiction_id,
    jurisdictionId: row.jurisdiction_id,
    scheduledFor: row.scheduled_for ? new Date(row.scheduled_for).toISOString() : null,
    assignedOfficerId: row.assigned_officer_id ?? null,
    assignedOfficerName: row.assigned_officer_name ?? null,
    assignedOrganizationName: row.assigned_organization_name ?? null,
    assignedOrganizationType: (row.assigned_organization_type ?? null) as OrganizationType | null,
    ruleProfileCode: row.rule_profile_code ?? null,
    ruleProfileVersion: row.rule_profile_version ?? null,
    version: Number(row.version ?? 1),
    returnedReason: row.returned_reason ?? null,
    createdBy: row.created_by,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString()
  };
}

function mapDocument(row: any): ApplicationDocument {
  return {
    id: row.id,
    applicationId: row.application_id,
    kind: row.kind,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    sha256: row.sha256,
    status: row.status,
    storageKey: row.storage_key,
    reviewNote: row.review_note ?? null,
    uploadedBy: row.uploaded_by,
    uploadedByName: row.uploaded_by_name ?? null,
    reviewedBy: row.reviewed_by ?? null,
    reviewedByName: row.reviewed_by_name ?? null,
    uploadedAt: new Date(row.uploaded_at).toISOString(),
    reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).toISOString() : null
  };
}

function mapEvidence(row: any): InspectionEvidence {
  return {
    id: row.id,
    inspectionId: row.inspection_id,
    kind: row.kind,
    storageKey: row.storage_key,
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    sha256: row.sha256,
    capturedAt: row.captured_at ? new Date(row.captured_at).toISOString() : null,
    uploadedAt: new Date(row.uploaded_at).toISOString(),
    capturedLatitude: row.captured_latitude == null ? null : Number(row.captured_latitude),
    capturedLongitude: row.captured_longitude == null ? null : Number(row.captured_longitude),
    capturedAccuracyMeters: row.captured_accuracy_meters == null ? null : Number(row.captured_accuracy_meters),
    createdBy: row.created_by
  };
}

function mapRuleProfile(row: any): RuleProfile {
  return {
    code: row.code,
    version: row.version,
    name: row.name,
    instrumentType: row.instrument_type,
    authority: row.authority,
    sourceReference: row.source_reference ?? null,
    effectiveFrom: new Date(row.effective_from).toISOString(),
    effectiveUntil: row.effective_until ? new Date(row.effective_until).toISOString() : null,
    legalStatus: row.legal_status,
    sourceUrl: row.code === "LMGR2011_NAWI" ? "https://consumeraffairs.gov.in/pages/legal-metrology-act" : null,
    schedule: row.code === "LMGR2011_NAWI" ? "Seventh Schedule" : null,
    heading: row.code === "LMGR2011_NAWI" ? "Heading A" : null,
    dynamicPoints: row.code === "LMGR2011_NAWI",
    disclaimer: row.disclaimer,
    validityMonths: Number(row.validity_months),
    template: JSON.parse(row.template_json),
    points: JSON.parse(row.points_json)
  };
}

function mapCertificate(row: any): Certificate {
  let snapshot: CertificateSnapshot | null = null;
  try { snapshot = JSON.parse(row.snapshot_json) as CertificateSnapshot; } catch { snapshot = null; }
  const validUntil = new Date(row.valid_until);
  const currentStatus = row.status === "REVOKED"
    ? "REVOKED"
    : row.status === "EXPIRED" || validUntil.getTime() <= Date.now()
      ? "EXPIRED"
      : "VALID";
  return {
    id: row.id,
    certificateNumber: row.certificate_number,
    applicationId: row.application_id,
    instrumentId: row.instrument_id,
    instrumentSerial: snapshot?.instrumentSerial ?? "",
    establishmentName: snapshot?.establishmentName ?? "",
    issuedAt: new Date(row.issued_at).toISOString(),
    validUntil: validUntil.toISOString(),
    status: currentStatus,
    revokedReason: row.revoked_reason ?? null,
    revokedAt: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
    snapshot,
    snapshotSha256: row.snapshot_sha256,
    pdfSha256: row.pdf_sha256 ?? null
  };
}
