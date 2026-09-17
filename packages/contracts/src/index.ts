export const userRoles = ["OWNER", "OFFICER", "ADMIN"] as const;
export type UserRole = (typeof userRoles)[number];

export const organizationTypes = ["BUSINESS", "LEGAL_METROLOGY_OFFICE"] as const;
export type OrganizationType = (typeof organizationTypes)[number];

export const jurisdictionStatuses = ["ASSIGNED", "PENDING_ASSIGNMENT"] as const;
export type JurisdictionStatus = (typeof jurisdictionStatuses)[number];

export const instrumentTypes = [
  // Legacy Phoenix alias retained for existing clients.
  "NON_AUTOMATIC_WEIGHING_INSTRUMENT",
  // Canonical regulatory instrument-family codes.
  "NAWI",
  "LIQUID_CAPACITY_MEASURES",
  "DISPENSING_MEASURES",
  "LIQUOR_MEASURES",
  "LENGTH_MEASURES_NON_FLEXIBLE",
  "FOLDING_SCALES",
  "FABRIC_PLASTIC_TAPES",
  "STEEL_TAPE_MEASURES",
  "SURVEYING_CHAINS",
  "OIL_QUANTITY_TAPES",
  "BEAM_SCALES",
  "COUNTER_MACHINES",
  "AUTOMATIC_RAIL_WEIGHBRIDGE",
  "AUTOMATIC_GRAVIMETRIC_FILLING",
  "TOTALIZING_HOPPER_WEIGHERS",
  "ROAD_VEHICLE_IN_MOTION",
  "VOLUMETRIC_CONTAINER_FILLING",
  "BULK_METERS",
  "WATER_METERS",
  "LIQUIDS_OTHER_THAN_WATER",
  "VOLUMETRIC_CONTAINER_LIQUID_DEVICE",
  "CLINICAL_THERMOMETER",
  "SPHYGMOMANOMETER",
  "TAXIMETER",
  "CNG_MEASURING_SYSTEM",
  "RADAR_SPEED",
  "GAS_METERS",
  "MOISTURE_METERS",
  "EVIDENTIAL_BREATH_ANALYSER",
  "CONTINUOUS_ELECTRICAL_THERMOMETER",
  // Legacy coarse categories retained only for migration compatibility.
  "WEIGHBRIDGE",
  "FUEL_DISPENSER",
  "LENGTH_MEASURE",
  "CAPACITY_MEASURE",
  "OTHER"
] as const;
export type InstrumentType = (typeof instrumentTypes)[number];

export const verificationTypes = ["INITIAL", "REVERIFICATION"] as const;
export type VerificationType = (typeof verificationTypes)[number];

export const applicationStatuses = [
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "RETURNED_FOR_CORRECTION",
  "READY_TO_SCHEDULE",
  "SCHEDULED",
  "ASSIGNED",
  "INSPECTION_IN_PROGRESS",
  "INSPECTION_COMPLETED",
  "PASSED",
  "INSPECTION_FAILED",
  "CERTIFICATE_PENDING",
  "CERTIFIED",
  "WITHDRAWN",
  "EXPIRED"
] as const;
export type ApplicationStatus = (typeof applicationStatuses)[number];

export const documentKinds = [
  "PURCHASE_INVOICE",
  "MODEL_APPROVAL",
  "PREVIOUS_CERTIFICATE",
  "DEALER_OR_REPAIRER_LICENCE",
  "SEALING_PHOTOGRAPH",
  "OTHER"
] as const;
export type DocumentKind = (typeof documentKinds)[number];

export const documentStatuses = ["MISSING", "UPLOADED", "ACCEPTED", "REJECTED"] as const;
export type DocumentStatus = (typeof documentStatuses)[number];

export const certificateStatuses = ["VALID", "EXPIRED", "REVOKED"] as const;
export type CertificateStatus = (typeof certificateStatuses)[number];

export const evidenceKinds = ["INSTRUMENT", "SERIAL_PLATE", "SEAL", "TEST_SETUP", "OTHER"] as const;
export type EvidenceKind = (typeof evidenceKinds)[number];

export const syncStatuses = ["LOCAL", "PENDING", "SYNCING", "SYNCED", "CONFLICT", "ERROR"] as const;
export type SyncStatus = (typeof syncStatuses)[number];

export interface Jurisdiction {
  id: string;
  code: string;
  name: string;
  district: string;
  state: string;
  parentId?: string | null;
  active: boolean;
  createdAt: string;
}

export interface User {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  organizationId: string;
  organizationName: string;
  organizationType?: OrganizationType;
  jurisdictionId?: string | null;
  jurisdictionStatus?: JurisdictionStatus;
  active?: boolean;
  lastLoginAt?: string | null;
}

export interface AuthSession {
  accessToken: string;
  user: User;
}

export interface BusinessRegistrationResult extends AuthSession {
  jurisdictionStatus: JurisdictionStatus;
  message: string;
}

export interface Organization {
  id: string;
  name: string;
  type: OrganizationType;
  district: string;
  state: string;
  address: string;
  jurisdictionId?: string | null;
  jurisdictionStatus?: JurisdictionStatus;
  active?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface VerificationScope {
  id: string;
  organizationId: string;
  instrumentType: InstrumentType;
  jurisdictionId: string;
  canVerify: boolean;
  effectiveFrom: string;
  effectiveUntil?: string | null;
}

export interface Instrument {
  id: string;
  organizationId: string;
  ownerName: string;
  establishmentName: string;
  type: InstrumentType;
  regulatoryTypeCode?: string | null;
  regulatoryParameters?: Record<string, string | number | boolean | null>;
  status?: string;
  manufacturer: string;
  model: string;
  serialNumber: string;
  maxCapacity?: string | null;
  location: string;
  district: string;
  state: string;
  jurisdictionId?: string | null;
  capacityValue?: number | null;
  capacityUnit?: string | null;
  minimumCapacityValue?: number | null;
  verificationScaleInterval?: number | null;
  scaleInterval?: number | null;
  accuracyClass?: string | null;
  modelApprovalReference?: string | null;
  installationAddress?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface VerificationApplication {
  id: string;
  instrumentId: string;
  instrumentSerial?: string;
  establishmentName?: string;
  instrumentType?: InstrumentType;
  regulatoryTypeCode?: string | null;
  verificationType: VerificationType;
  status: ApplicationStatus;
  jurisdiction: string;
  jurisdictionId?: string | null;
  scheduledFor?: string | null;
  assignedOfficerId?: string | null;
  assignedOfficerName?: string | null;
  assignedOrganizationName?: string | null;
  assignedOrganizationType?: OrganizationType | null;
  ruleProfileCode?: string | null;
  ruleProfileVersion?: string | null;
  version?: number;
  returnedReason?: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentRequirement {
  id: string;
  verificationType: VerificationType;
  instrumentType: InstrumentType;
  documentKind: DocumentKind;
  required: boolean;
  effectiveFrom: string;
  effectiveUntil?: string | null;
  ruleProfileCode?: string | null;
  ruleProfileVersion?: string | null;
  disclaimer?: string | null;
}

export interface ApplicationDocument {
  id: string;
  applicationId: string;
  kind: DocumentKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  status: Exclude<DocumentStatus, "MISSING">;
  storageKey?: string | null;
  reviewNote?: string | null;
  uploadedBy: string;
  uploadedByName?: string | null;
  reviewedBy?: string | null;
  reviewedByName?: string | null;
  uploadedAt: string;
  reviewedAt?: string | null;
}

export interface DocumentChecklistItem {
  kind: DocumentKind;
  required: boolean;
  status: DocumentStatus;
  requirementId?: string;
  document?: ApplicationDocument | null;
}

export interface InspectionMeasurement {
  id?: string;
  sectionCode?: string;
  pointCode?: string;
  nominalValueKg: number;
  observedValueKg: number;
  errorGrams?: number;
  allowedErrorGrams?: number;
  passed?: boolean;
}

export interface InspectionEvidence {
  id: string;
  inspectionId: string;
  kind: EvidenceKind;
  storageKey: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  capturedAt?: string | null;
  uploadedAt: string;
  capturedLatitude?: number | null;
  capturedLongitude?: number | null;
  capturedAccuracyMeters?: number | null;
  createdBy: string;
}

export interface InspectionRecord {
  id: string;
  applicationId: string;
  officerId: string;
  officerName?: string;
  startedAt: string;
  completedAt?: string | null;
  notes?: string | null;
  gpsLatitude?: number | null;
  gpsLongitude?: number | null;
  gpsAccuracyMeters?: number | null;
  gpsCapturedAt?: string | null;
  serialMatched: boolean;
  sealChecked: boolean;
  visualInspectionPassed: boolean;
  repeatabilityPassed: boolean;
  eccentricLoadingPassed: boolean;
  discriminationPassed: boolean;
  overallResult?: "PASS" | "FAIL" | "REVIEW_REQUIRED" | "RECORDED" | null;
  measurements: InspectionMeasurement[];
  evidence?: InspectionEvidence[];
  ruleProfileCode?: string | null;
  ruleProfileVersion?: string | null;
  ruleSnapshotHash?: string | null;
  regulatoryTypeCode?: string | null;
  regulatoryRulePackId?: string | null;
  regulatoryRulePackStatus?: string | null;
  regulatoryEvaluatorReady?: boolean;
  regulatoryPlanHash?: string | null;
  decisionMode?: string | null;
  decisionReason?: string | null;
  decisionBy?: string | null;
  decisionAt?: string | null;
  adminVerifiedBy?: string | null;
  adminVerifierName?: string | null;
  adminVerifiedAt?: string | null;
  adminVerificationNote?: string | null;
  dynamicTestResults?: DynamicInspectionTestResult[];
  version?: number;
}

export interface DynamicInspectionTestResult {
  id: string;
  inspectionId: string;
  testCode: string;
  testName: string;
  testType: string;
  evaluationMode: string;
  resultStatus: "PASS" | "FAIL" | "RECORDED" | "NOT_APPLICABLE" | "PENDING_EVALUATION";
  inputs: Record<string, string | number | boolean | null>;
  evaluation: Record<string, unknown>;
  notes?: string | null;
  sourceLocator?: string | null;
  capturedAt: string;
  capturedBy: string;
  updatedAt: string;
}

export interface AdminVerificationReview {
  application: VerificationApplication;
  inspection: InspectionRecord;
  documentChecklist: DocumentChecklistItem[];
  regulatoryPlan: RegulatoryOfficerPlan | null;
}

export interface RuleTestPoint {
  code: string;
  label: string;
  nominalValueKg: number;
  allowedErrorGrams: number;
}

export interface RuleTemplateSection {
  code: string;
  label: string;
  kind: "CHECKLIST" | "MEASUREMENT";
  required: boolean;
  points?: RuleTestPoint[];
}

export interface RuleProfile {
  code: string;
  version: string;
  name: string;
  instrumentType: InstrumentType;
  authority: string;
  sourceReference?: string | null;
  effectiveFrom: string;
  effectiveUntil?: string | null;
  legalStatus: "DEMONSTRATION_ONLY" | "CONFIGURED_AUTHORITY_PROFILE" | "SOURCE_DERIVED_PROFILE";
  sourceUrl?: string | null;
  schedule?: string | null;
  heading?: string | null;
  dynamicPoints?: boolean;
  disclaimer: string;
  validityMonths: number;
  template: RuleTemplateSection[];
  points: Array<{ nominalValueKg: number; allowedErrorGrams: number }>;
}

export interface PublicVerificationCheck {
  code: string;
  name: string;
  result: string;
  calculation?: string | null;
  sourceLocator?: string | null;
}

export interface VerificationSummary {
  testCount: number;
  passedTests: number;
  failedTests: number;
  recordedTests: number;
  evidenceCount: number;
  keyChecks: PublicVerificationCheck[];
}

export interface CertificateSnapshot {
  certificateNumber: string;
  applicationId: string;
  verificationType: VerificationType;
  inspectionId: string;
  instrumentId: string;
  instrumentSerial: string;
  instrumentManufacturer: string;
  instrumentModel: string;
  instrumentCategory: InstrumentType;
  establishmentName: string;
  organizationName: string;
  jurisdiction: string;
  ruleProfileCode: string;
  ruleProfileVersion: string;
  ruleAuthority?: string;
  ruleSourceReference?: string | null;
  ruleLegalStatus?: RuleProfile["legalStatus"];
  verificationResult: "PASS";
  issuingAuthority: string;
  issuingUser: string;
  issuedAt: string;
  validUntil: string;
  regulatoryTypeCode?: string;
  verifyingOfficerName?: string;
  issuingOfficeName?: string;
  inspectionDate?: string;
  decisionMode?: string;
  adminVerifierName?: string;
  adminVerifiedAt?: string;
  verificationSummary?: VerificationSummary;
}

export interface Certificate {
  id: string;
  certificateNumber: string;
  applicationId: string;
  instrumentId: string;
  instrumentSerial: string;
  establishmentName: string;
  issuedAt: string;
  validUntil: string;
  status: CertificateStatus;
  revokedReason?: string | null;
  revokedAt?: string | null;
  snapshot?: CertificateSnapshot | null;
  snapshotSha256?: string | null;
  pdfSha256?: string | null;
}

export interface CertificateVerification {
  certificateNumber: string;
  authentic: boolean;
  status: CertificateStatus | "NOT_FOUND" | "TAMPERED";
  instrumentId?: string;
  instrumentSerial?: string;
  establishmentName?: string;
  organizationName?: string;
  instrumentType?: InstrumentType;
  regulatoryTypeCode?: string;
  verifyingOfficerName?: string;
  issuingOfficeName?: string;
  inspectionDate?: string;
  decisionMode?: string;
  adminVerifierName?: string;
  adminVerifiedAt?: string;
  verificationSummary?: VerificationSummary;
  manufacturer?: string;
  model?: string;
  verifiedOn?: string;
  issuedAt?: string;
  validUntil?: string;
  jurisdiction?: string;
  officerName?: string;
  ruleProfileCode?: string;
  ruleProfileVersion?: string;
  ruleAuthority?: string;
  ruleSourceReference?: string | null;
  ruleLegalStatus?: RuleProfile["legalStatus"];
  issuingAuthority?: string;
  revokedReason?: string | null;
  revokedAt?: string | null;
  snapshotSha256?: string | null;
}

export interface AuditEvent {
  id: string;
  sequenceNumber?: number;
  actorUserId: string;
  actorName?: string;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown>;
  previousHash?: string | null;
  eventHash?: string | null;
  createdAt: string;
}

export interface DashboardSummary {
  instruments: number;
  activeApplications: number;
  inspectionsDue: number;
  certificates: number;
  pendingReview: number;
  needsAction?: number;
  expiringSoon?: number;
  offlineAvailableJobs?: number;
  recentApplications: VerificationApplication[];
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

export interface RegulatoryTestStepPlan {
  code: string;
  sequenceNo: number;
  instruction: string;
  expectedObservation?: string | null;
  evaluationHint?: string | null;
  sourceLocator?: string | null;
}

export interface RegulatoryTestCriterionPlan {
  kind: 'METROLOGICAL_LIMIT' | 'TOLERANCE';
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
  steps?: RegulatoryTestStepPlan[];
  criteria?: RegulatoryTestCriterionPlan[];
}

export interface RegulatoryOfficerPlan {
  rulePackId: string;
  code: string;
  version: string;
  name: string;
  instrumentTypeCode: string;
  instrumentTypeName?: string;
  status?: string;
  coverageLevel?: string | null;
  legalStatus: string;
  sourceDerived: boolean;
  executable?: boolean;
  authorityReviewRequired?: boolean;
  tests: RegulatoryTestPlanItem[];
  parameters?: unknown[];
  verificationPeriod?: unknown;
  requirements?: unknown[];
  limits?: unknown[];
  tolerances?: unknown[];
  standards?: unknown[];
  sources?: unknown[];
}

export interface OfflineInspectionJob {
  application: VerificationApplication;
  instrument: Instrument;
  inspection?: InspectionRecord | null;
  ruleProfile: RuleProfile;
  regulatoryPlan?: RegulatoryOfficerPlan | null;
  documentChecklist: DocumentChecklistItem[];
  assignmentVersion: number;
  downloadedAt: string;
}

export interface OfflineInspectionDraft {
  localDraftId: string;
  applicationId: string;
  inspectionId?: string | null;
  baseServerVersion: number;
  updatedAt: string;
  syncStatus: SyncStatus;
  serialMatched: boolean;
  sealChecked: boolean;
  visualInspectionPassed: boolean;
  repeatabilityPassed: boolean;
  eccentricLoadingPassed: boolean;
  discriminationPassed: boolean;
  notes: string;
  gpsLatitude?: number | null;
  gpsLongitude?: number | null;
  gpsAccuracyMeters?: number | null;
  gpsCapturedAt?: string | null;
  measurements: Array<{ nominalValueKg: number; observedValueKg: number }>;
  localEvidenceIds?: string[];
}

export interface SyncConflict {
  code: "VERSION_CONFLICT";
  message: string;
  expectedVersion: number;
  serverVersion: number;
  serverUpdatedAt?: string;
}
