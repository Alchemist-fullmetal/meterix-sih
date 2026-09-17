import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { InstrumentType, OrganizationType } from "@phoenix/contracts";
import type { RequestUser } from "./auth";
import { DatabaseService } from "./database.service";

export interface ApplicationPolicyRecord {
  id: string;
  status: string;
  jurisdictionId: string;
  instrumentId: string;
  instrumentType: InstrumentType;
  instrumentOrganizationId: string;
  assignedOfficerId?: string | null;
}

@Injectable()
export class PolicyService {
  constructor(private readonly db: DatabaseService) {}

  async applicationRecord(applicationId: string): Promise<ApplicationPolicyRecord> {
    const result = await this.db.query(
      `SELECT a.id, a.status, a.jurisdiction_id, a.instrument_id, a.assigned_officer_id,
              COALESCE(i.regulatory_type_code, i.type) AS instrument_type, i.organization_id AS instrument_organization_id
       FROM applications a JOIN instruments i ON i.id = a.instrument_id WHERE a.id = $1`,
      [applicationId]
    );
    const row = result.rows[0];
    if (!row) throw new NotFoundException("Application not found.");
    return {
      id: row.id,
      status: row.status,
      jurisdictionId: row.jurisdiction_id,
      instrumentId: row.instrument_id,
      instrumentType: row.instrument_type,
      instrumentOrganizationId: row.instrument_organization_id,
      assignedOfficerId: row.assigned_officer_id
    };
  }

  async assertCanReadApplication(applicationId: string, user: RequestUser): Promise<ApplicationPolicyRecord> {
    const record = await this.applicationRecord(applicationId);
    if (user.role === "OWNER") {
      if (record.instrumentOrganizationId !== user.organizationId) throw new ForbiddenException("Application belongs to another organization.");
      return record;
    }
    await this.assertUserJurisdiction(user, record.jurisdictionId);
    // Any active Legal Metrology Officer in the same jurisdiction may read assigned/eligible work.
    // Instrument-specific verification scopes remain available as metadata, not a hard blocker.
    return record;
  }

  async assertCanReviewApplication(applicationId: string, user: RequestUser): Promise<ApplicationPolicyRecord> {
    if (!(["OFFICER", "ADMIN"] as const).includes(user.role as "OFFICER" | "ADMIN")) {
      throw new ForbiddenException("Your role cannot review applications.");
    }
    const record = await this.applicationRecord(applicationId);
    await this.assertUserJurisdiction(user, record.jurisdictionId);
    return record;
  }

  async assertCanInspectApplication(applicationId: string, user: RequestUser): Promise<ApplicationPolicyRecord> {
    if (user.role !== "OFFICER") throw new ForbiddenException("Only an assigned verification professional can perform field inspection.");
    const record = await this.applicationRecord(applicationId);
    if (record.assignedOfficerId !== user.id) throw new ForbiddenException("This inspection is assigned to another verification professional.");
    await this.assertUserJurisdiction(user, record.jurisdictionId);
    return record;
  }

  async assertCanAdministerApplication(applicationId: string, user: RequestUser): Promise<ApplicationPolicyRecord> {
    if (user.role !== "ADMIN") throw new ForbiddenException("Administrative access is required.");
    const record = await this.applicationRecord(applicationId);
    await this.assertUserJurisdiction(user, record.jurisdictionId);
    return record;
  }

  async assertCanReadInstrument(instrumentId: string, user: RequestUser) {
    const result = await this.db.query(
      "SELECT organization_id, jurisdiction_id, COALESCE(regulatory_type_code, type) AS instrument_type FROM instruments WHERE id = $1",
      [instrumentId]
    );
    const row = result.rows[0];
    if (!row) throw new NotFoundException("Instrument not found.");
    if (user.role === "OWNER" && row.organization_id !== user.organizationId) throw new ForbiddenException("Instrument belongs to another organization.");
    if (user.role !== "OWNER") {
      await this.assertUserJurisdiction(user, row.jurisdiction_id);
    }
  }

  async assertEligibleVerifier(officerId: string, applicationId: string) {
    const record = await this.applicationRecord(applicationId);
    const result = await this.db.query(
      `SELECT u.id, u.display_name, u.organization_id, u.active,
              o.name AS organization_name, o.type AS organization_type, o.active AS organization_active
       FROM users u JOIN organizations o ON o.id = u.organization_id
       WHERE u.id = $1 AND u.role = 'OFFICER'`,
      [officerId]
    );
    const verifier = result.rows[0];
    if (!verifier || !verifier.active || !verifier.organization_active) {
      throw new ForbiddenException("Selected verifier is not an active verification professional.");
    }
    const orgScope = await this.db.query("SELECT jurisdiction_id,type FROM organizations WHERE id=$1", [verifier.organization_id]);
    if (!orgScope.rows[0] || orgScope.rows[0].type !== "LEGAL_METROLOGY_OFFICE" || orgScope.rows[0].jurisdiction_id !== record.jurisdictionId) {
      throw new ForbiddenException("Selected Officer is outside the application's Legal Metrology jurisdiction.");
    }
    return {
      id: verifier.id as string,
      displayName: verifier.display_name as string,
      organizationId: verifier.organization_id as string,
      organizationName: verifier.organization_name as string,
      organizationType: verifier.organization_type as OrganizationType
    };
  }

  async assertUserJurisdiction(user: RequestUser, jurisdictionId: string) {
    const result = await this.db.query(
      `SELECT o.jurisdiction_id, o.active, u.active AS user_active
       FROM users u JOIN organizations o ON o.id = u.organization_id WHERE u.id = $1`,
      [user.id]
    );
    const row = result.rows[0];
    if (!row || !row.active || !row.user_active) throw new ForbiddenException("Your account or organization is disabled.");
    if (row.jurisdiction_id !== jurisdictionId) throw new ForbiddenException("This record is outside your configured jurisdiction scope.");
  }

  private async assertOrganizationScope(organizationId: string, instrumentType: InstrumentType, jurisdictionId: string) {
    const candidates = scopeTypeCandidates(instrumentType);
    const result = await this.db.query(
      `SELECT id FROM verification_scopes
       WHERE organization_id = $1 AND instrument_type = ANY($2::text[]) AND jurisdiction_id = $3 AND can_verify = TRUE
         AND effective_from <= NOW() AND (effective_until IS NULL OR effective_until > NOW())`,
      [organizationId, candidates, jurisdictionId]
    );
    if (!result.rows.length) throw new ForbiddenException("This Legal Metrology Office is not configured to verify this instrument category in this jurisdiction.");
  }
}


function scopeTypeCandidates(type: InstrumentType): string[] {
  const code = String(type);
  const aliases: Record<string, string[]> = {
    NAWI: ["NAWI", "NON_AUTOMATIC_WEIGHING_INSTRUMENT", "WEIGHBRIDGE"],
    NON_AUTOMATIC_WEIGHING_INSTRUMENT: ["NON_AUTOMATIC_WEIGHING_INSTRUMENT", "NAWI"],
    LIQUIDS_OTHER_THAN_WATER: ["LIQUIDS_OTHER_THAN_WATER", "FUEL_DISPENSER"],
    LENGTH_MEASURES_NON_FLEXIBLE: ["LENGTH_MEASURES_NON_FLEXIBLE", "LENGTH_MEASURE"],
    LIQUID_CAPACITY_MEASURES: ["LIQUID_CAPACITY_MEASURES", "CAPACITY_MEASURE"]
  };
  return aliases[code] ?? [code];
}
