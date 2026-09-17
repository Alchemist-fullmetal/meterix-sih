export type Role = 'OWNER' | 'ADMIN' | 'OFFICER';
export type VerificationType = 'INITIAL' | 'REVERIFICATION';

export interface User {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  organizationId: string;
  organizationName: string;
  organizationType?: 'BUSINESS' | 'LEGAL_METROLOGY_OFFICE';
  jurisdictionId?: string | null;
  jurisdictionStatus?: 'ASSIGNED' | 'PENDING_ASSIGNMENT';
  active?: boolean;
  lastLoginAt?: string | null;
  /** compatibility alias used only by a few presentational components */
  name?: string;
}

export interface Organization {
  id: string;
  name: string;
  type: 'BUSINESS' | 'LEGAL_METROLOGY_OFFICE';
  district: string;
  state: string;
  address: string;
  jurisdictionId?: string | null;
  jurisdictionStatus?: 'ASSIGNED' | 'PENDING_ASSIGNMENT';
  active?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface RegulatoryParameterDefinition {
  code: string;
  label: string;
  dataType: string;
  canonicalUnit?: string | null;
  required: boolean;
  sequenceNo: number;
  enumValues?: string[] | null;
  validation?: Record<string, unknown> | null;
}

export interface RegulatoryRulePackSummary {
  id: string;
  code: string;
  version: string;
  name?: string;
  status: string;
  coverageLevel?: string | null;
  legalStatus?: string | null;
  executable?: boolean;
  officerPlanReady?: boolean;
  serverEvaluatorReady?: boolean;
  authorityReviewRequired?: boolean;
  effectiveFrom?: string | null;
  effectiveUntil?: string | null;
  notes?: string | null;
}

export interface InstrumentSchema {
  code: string;
  name: string;
  description?: string | null;
  schedule?: string | number | null;
  heading?: string | null;
  part?: string | null;
  itemKind?: string | null;
  coverageStatus?: string | null;
  regulatoryStatus?: string | null;
  parameters: RegulatoryParameterDefinition[];
  rulePack?: RegulatoryRulePackSummary | null;
  verificationPeriod?: any;
}

export interface PublicConfig {
  instrumentSchemas: InstrumentSchema[];
}

export interface AppData {
  summary: Record<string, any>;
  instruments: any[];
  applications: any[];
  inspections: any[];
  certificates: any[];
  notifications: any[];
  ruleProfiles: any[];
  jurisdictions: any[];
  organizations: Organization[];
  pendingOrganizations: Organization[];
  users: User[];
  regulatoryCoverage: any[];
  regulatorySourceAudit: any | null;
  verificationPolicy: any[];
  audit: any[];
  apiRequests: any[];
}

export const emptyAppData = (): AppData => ({
  summary: {},
  instruments: [],
  applications: [],
  inspections: [],
  certificates: [],
  notifications: [],
  ruleProfiles: [],
  jurisdictions: [],
  organizations: [],
  pendingOrganizations: [],
  users: [],
  regulatoryCoverage: [],
  regulatorySourceAudit: null,
  verificationPolicy: [],
  audit: [],
  apiRequests: [],
});
