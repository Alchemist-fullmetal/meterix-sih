import {
  BadRequestException,
  CanActivate,
  ConflictException,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  HttpException,
  HttpStatus,
  NotFoundException,
  SetMetadata,
  ServiceUnavailableException,
  UnauthorizedException,
  createParamDecorator
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { compare, hash } from "bcryptjs";
import { createHash, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import type { JurisdictionStatus, OrganizationType, User, UserRole } from "@phoenix/contracts";
import { DatabaseService } from "./database.service";

export const IS_PUBLIC_KEY = "phoenix:isPublic";
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const ROLES_KEY = "phoenix:roles";
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export interface RequestUser extends User {}

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): RequestUser => {
  return ctx.switchToHttp().getRequest().user as RequestUser;
});

@Injectable()
export class AuthService {
  private readonly attempts = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly db: DatabaseService, private readonly jwt: JwtService) {}

  async login(email: string, password: string, expectedRole?: UserRole) {
    const normalizedEmail = normalizeEmail(email);
    this.assertRateLimit(normalizedEmail);
    const result = await this.db.query(
      `SELECT u.id, u.email, u.password_hash, u.display_name, u.role, u.organization_id, u.active, u.last_login_at,
              o.name AS organization_name, o.type AS organization_type, o.jurisdiction_id,
              o.jurisdiction_status, o.active AS organization_active
       FROM users u JOIN organizations o ON o.id = u.organization_id
       WHERE u.normalized_email = $1`,
      [normalizedEmail]
    );
    const row = result.rows[0];
    if (!row || !(await compare(password, row.password_hash))) {
      this.recordFailure(normalizedEmail);
      throw new UnauthorizedException("Invalid email or password.");
    }
    if (!row.active || !row.organization_active) throw new ForbiddenException("This account is disabled.");
    if (expectedRole && row.role !== expectedRole) {
      throw new ForbiddenException(`This account is registered as ${String(row.role).toLowerCase()}, not ${expectedRole.toLowerCase()}.`);
    }

    this.attempts.delete(normalizedEmail);
    await this.db.query("UPDATE users SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1", [row.id]);
    row.last_login_at = new Date().toISOString();
    const user = mapUser(row);
    const accessToken = await this.jwt.signAsync({ sub: user.id, role: user.role });
    return { accessToken, user };
  }

  async registerBusiness(input: {
    organizationName: string;
    address: string;
    district: string;
    state: string;
    displayName: string;
    email: string;
    password: string;
  }) {
    assertPassword(input.password);
    const normalizedEmail = normalizeEmail(input.email);
    const duplicate = await this.db.query("SELECT id FROM users WHERE normalized_email = $1", [normalizedEmail]);
    if (duplicate.rows.length) throw new ConflictException("An account with this email already exists.");

    const district = input.district.trim();
    const state = input.state.trim();
    const jurisdictionResult = await this.db.query(
      `SELECT id FROM jurisdictions
       WHERE LOWER(district) = LOWER($1) AND LOWER(state) = LOWER($2) AND active = TRUE
       LIMIT 1`,
      [district, state]
    );
    const jurisdictionId = jurisdictionResult.rows[0]?.id ?? null;
    const jurisdictionStatus: JurisdictionStatus = jurisdictionId ? "ASSIGNED" : "PENDING_ASSIGNMENT";

    const organizationId = `ORG-BIZ-${randomUUID().slice(0, 8).toUpperCase()}`;
    const userId = `USR-${randomUUID().slice(0, 10).toUpperCase()}`;
    const passwordHash = await hash(input.password, 10);
    await this.db.transaction(async (client) => {
      await client.query(
        `INSERT INTO organizations
         (id, name, type, district, state, address, jurisdiction_id, jurisdiction_status, active)
         VALUES ($1,$2,'BUSINESS',$3,$4,$5,$6,$7,TRUE)`,
        [organizationId, input.organizationName.trim(), district, state, input.address.trim(), jurisdictionId, jurisdictionStatus]
      );
      await client.query(
        `INSERT INTO users (id, email, normalized_email, password_hash, display_name, role, organization_id, active)
         VALUES ($1,$2,$3,$4,$5,'OWNER',$6,TRUE)`,
        [userId, input.email.trim(), normalizedEmail, passwordHash, input.displayName.trim(), organizationId]
      );
    });

    const session = await this.login(input.email, input.password);
    return {
      ...session,
      jurisdictionStatus,
      message: jurisdictionStatus === "PENDING_ASSIGNMENT"
        ? "Organization created. Legal Metrology jurisdiction assignment is pending."
        : "Organization created. Legal Metrology jurisdiction assigned."
    };
  }

  async registerInitialAdmin(input: {
    setupCode: string;
    jurisdictionCode: string;
    jurisdictionName: string;
    district: string;
    state: string;
    officeName: string;
    officeAddress: string;
    displayName: string;
    email: string;
    password: string;
    employeeId: string;
    phoneNumber: string;
    designation: string;
    department: string;
  }) {
    const adminCount = await this.db.query("SELECT COUNT(*)::int AS count FROM users WHERE role = 'ADMIN'");
    if (Number(adminCount.rows[0]?.count ?? 0) > 0) {
      throw new ConflictException("The initial administrator already exists. Additional administrators must be created by an existing administrator.");
    }

    const configuredSetupCode = String(process.env.PHOENIX_ADMIN_SETUP_CODE ?? "").trim();
    if (!configuredSetupCode) {
      throw new ServiceUnavailableException("Initial administrator registration is not configured. Set PHOENIX_ADMIN_SETUP_CODE on the server first.");
    }

    const normalizedEmail = normalizeEmail(input.email);
    const rateLimitKey = `admin-register:${normalizedEmail}`;
    this.assertRateLimit(rateLimitKey);
    if (!safeSecretEquals(input.setupCode.trim(), configuredSetupCode)) {
      this.recordFailure(rateLimitKey);
      throw new UnauthorizedException("Invalid administrator setup code.");
    }

    assertPassword(input.password);
    const duplicate = await this.db.query("SELECT id FROM users WHERE normalized_email = $1", [normalizedEmail]);
    if (duplicate.rows.length) throw new ConflictException("An account with this email already exists.");

    const jurisdictionCode = input.jurisdictionCode.trim().toUpperCase();
    const jurisdictionName = input.jurisdictionName.trim();
    const district = input.district.trim();
    const state = input.state.trim();
    const officeName = input.officeName.trim();
    const officeAddress = input.officeAddress.trim();
    const employeeId = normalizeEmployeeId(input.employeeId);
    const phoneNumber = normalizePhone(input.phoneNumber);
    const designation = normalizeHumanText(input.designation);
    const department = normalizeHumanText(input.department);
    const userId = `USR-${randomUUID().slice(0, 10).toUpperCase()}`;

    await this.db.transaction(async (client) => {
      const bootstrapClaim = await client.query(
        `INSERT INTO system_bootstrap_state(key) VALUES ('INITIAL_ADMIN')
         ON CONFLICT (key) DO NOTHING
         RETURNING key`
      );
      if (!bootstrapClaim.rows.length) {
        throw new ConflictException("The initial administrator bootstrap has already been consumed.");
      }
      const existingAdmin = await client.query("SELECT id FROM users WHERE role = 'ADMIN' LIMIT 1");
      if (existingAdmin.rows.length) {
        throw new ConflictException("The initial administrator already exists. Additional administrators must be created by an existing administrator.");
      }

      let jurisdictionId: string;
      const existingJurisdiction = await client.query(
        "SELECT id, district, state, active FROM jurisdictions WHERE code = $1",
        [jurisdictionCode]
      );
      if (existingJurisdiction.rows.length) {
        const jurisdiction = existingJurisdiction.rows[0];
        if (!jurisdiction.active) throw new BadRequestException("The selected jurisdiction is disabled.");
        if (String(jurisdiction.district).trim().toLowerCase() !== district.toLowerCase() || String(jurisdiction.state).trim().toLowerCase() !== state.toLowerCase()) {
          throw new ConflictException("That jurisdiction code already belongs to a different district or state.");
        }
        jurisdictionId = jurisdiction.id;
      } else {
        jurisdictionId = `JUR-${randomUUID().slice(0, 10).toUpperCase()}`;
        await client.query(
          `INSERT INTO jurisdictions (id, code, name, district, state, active)
           VALUES ($1,$2,$3,$4,$5,TRUE)`,
          [jurisdictionId, jurisdictionCode, jurisdictionName, district, state]
        );
      }

      let officeId: string;
      const existingOffice = await client.query(
        `SELECT id, active FROM organizations
         WHERE type = 'LEGAL_METROLOGY_OFFICE' AND LOWER(name) = LOWER($1) AND jurisdiction_id = $2
         LIMIT 1`,
        [officeName, jurisdictionId]
      );
      if (existingOffice.rows.length) {
        if (!existingOffice.rows[0].active) throw new BadRequestException("The Legal Metrology Office is disabled.");
        officeId = existingOffice.rows[0].id;
      } else {
        officeId = `ORG-LMO-${randomUUID().slice(0, 8).toUpperCase()}`;
        await client.query(
          `INSERT INTO organizations
           (id, name, type, district, state, address, jurisdiction_id, jurisdiction_status, active)
           VALUES ($1,$2,'LEGAL_METROLOGY_OFFICE',$3,$4,$5,$6,'ASSIGNED',TRUE)`,
          [officeId, officeName, district, state, officeAddress, jurisdictionId]
        );
      }

      const duplicateInsideTransaction = await client.query("SELECT id FROM users WHERE normalized_email = $1", [normalizedEmail]);
      if (duplicateInsideTransaction.rows.length) throw new ConflictException("An account with this email already exists.");
      await client.query(
        `INSERT INTO users (id, email, normalized_email, password_hash, display_name, role, organization_id, active)
         VALUES ($1,$2,$3,$4,$5,'ADMIN',$6,TRUE)`,
        [userId, input.email.trim(), normalizedEmail, await hash(input.password, 12), input.displayName.trim(), officeId]
      );
      await client.query(
        `INSERT INTO privileged_user_profiles
         (user_id, employee_id, phone_number, designation, department, verification_method)
         VALUES ($1,$2,$3,$4,$5,'BOOTSTRAP')`,
        [userId, employeeId, phoneNumber, designation, department]
      );
      await client.query(
        "UPDATE system_bootstrap_state SET completed_at = NOW(), completed_by_user_id = $1 WHERE key = 'INITIAL_ADMIN'",
        [userId]
      );
    });

    this.attempts.delete(rateLimitKey);
    const session = await this.login(input.email, input.password);
    return { ...session, message: "Initial administrator account created. Administrator self-registration is now closed." };
  }

  async createOfficerInvite(input: {
    organizationId: string;
    email: string;
    displayName: string;
    employeeId: string;
    phoneNumber: string;
    designation: string;
    department: string;
    expiresInHours?: number;
  }, actor: RequestUser) {
    if (actor.role !== "ADMIN") throw new ForbiddenException("Administrator access required.");
    if (!actor.jurisdictionId) throw new ForbiddenException("Your administrative jurisdiction is not configured.");

    const organizationResult = await this.db.query(
      `SELECT id, name, type, jurisdiction_id, jurisdiction_status, active
       FROM organizations WHERE id = $1`,
      [input.organizationId]
    );
    const organization = organizationResult.rows[0];
    if (!organization?.active) throw new BadRequestException("Target organization is unavailable.");
    if (organization.type !== 'LEGAL_METROLOGY_OFFICE') {
      throw new BadRequestException("Officer registration codes can only be created for a Legal Metrology Office.");
    }
    if (organization.jurisdiction_status !== "ASSIGNED" || !organization.jurisdiction_id) {
      throw new BadRequestException("Target organization does not have an assigned Legal Metrology jurisdiction.");
    }
    if (organization.jurisdiction_id !== actor.jurisdictionId) {
      throw new ForbiddenException("The target organization is outside your administrative jurisdiction.");
    }

    const email = input.email.trim();
    const normalizedEmail = normalizeEmail(email);
    const displayName = normalizeHumanText(input.displayName);
    const employeeId = normalizeEmployeeId(input.employeeId);
    const phoneNumber = normalizePhone(input.phoneNumber);
    const designation = normalizeHumanText(input.designation);
    const department = normalizeHumanText(input.department);
    const duplicate = await this.db.query("SELECT id FROM users WHERE normalized_email = $1", [normalizedEmail]);
    if (duplicate.rows.length) throw new ConflictException("An account with this email already exists.");
    const duplicateEmployee = await this.db.query("SELECT user_id FROM privileged_user_profiles WHERE employee_id = $1", [employeeId]);
    if (duplicateEmployee.rows.length) throw new ConflictException("An account with this Employee / Service ID already exists.");

    const expiresInHours = Math.min(168, Math.max(1, Number(input.expiresInHours ?? 72)));
    const referenceCode = generateOfficerReferenceCode();
    const id = `INV-OFF-${randomUUID().slice(0, 10).toUpperCase()}`;
    const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);
    await this.db.query(
      `INSERT INTO officer_registration_invites
       (id, code_hash, organization_id, created_by_user_id, intended_email, intended_normalized_email, expires_at,
        identity_bound, intended_display_name, intended_employee_id, intended_phone_number, intended_designation, intended_department)
       VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE,$8,$9,$10,$11,$12)`,
      [id, hashReferenceCode(referenceCode), organization.id, actor.id, email, normalizedEmail, expiresAt.toISOString(),
       displayName, employeeId, phoneNumber, designation, department]
    );
    return {
      id,
      referenceCode,
      organizationId: organization.id,
      organizationName: organization.name,
      intendedEmail: email,
      intendedDisplayName: displayName,
      intendedEmployeeId: employeeId,
      expiresAt: expiresAt.toISOString(),
      message: "Officer registration code created. It is shown only in this response and can be used once."
    };
  }

  async listOfficerInvites(actor: RequestUser) {
    if (actor.role !== "ADMIN") throw new ForbiddenException("Administrator access required.");
    if (!actor.jurisdictionId) return [];
    const result = await this.db.query(
      `SELECT i.id, i.organization_id, o.name AS organization_name, i.intended_email, i.intended_display_name,
              i.intended_employee_id, i.intended_designation, i.expires_at, i.used_at, i.revoked_at, i.created_at,
              creator.display_name AS created_by_name
       FROM officer_registration_invites i
       JOIN organizations o ON o.id = i.organization_id
       JOIN users creator ON creator.id = i.created_by_user_id
       WHERE o.jurisdiction_id = $1
       ORDER BY i.created_at DESC
       LIMIT 100`,
      [actor.jurisdictionId]
    );
    return result.rows.map((row) => ({
      id: row.id,
      organizationId: row.organization_id,
      organizationName: row.organization_name,
      intendedEmail: row.intended_email ?? null,
      intendedDisplayName: row.intended_display_name ?? null,
      intendedEmployeeId: row.intended_employee_id ?? null,
      intendedDesignation: row.intended_designation ?? null,
      expiresAt: row.expires_at,
      usedAt: row.used_at ?? null,
      revokedAt: row.revoked_at ?? null,
      createdAt: row.created_at,
      createdByName: row.created_by_name,
      status: row.revoked_at ? "REVOKED" : row.used_at ? "USED" : new Date(row.expires_at).getTime() <= Date.now() ? "EXPIRED" : "ACTIVE"
    }));
  }

  async revokeOfficerInvite(inviteId: string, actor: RequestUser) {
    if (actor.role !== "ADMIN") throw new ForbiddenException("Administrator access required.");
    if (!actor.jurisdictionId) throw new ForbiddenException("Your administrative jurisdiction is not configured.");
    const result = await this.db.query(
      `UPDATE officer_registration_invites i
       SET revoked_at = NOW()
       FROM organizations o
       WHERE i.id = $1 AND i.organization_id = o.id AND o.jurisdiction_id = $2
         AND i.used_at IS NULL AND i.revoked_at IS NULL
       RETURNING i.id, i.revoked_at`,
      [inviteId, actor.jurisdictionId]
    );
    if (!result.rows.length) throw new NotFoundException("Active officer registration code not found.");
    return { id: result.rows[0].id, status: "REVOKED", revokedAt: result.rows[0].revoked_at };
  }

  async registerOfficer(input: {
    referenceCode: string;
    displayName: string;
    email: string;
    password: string;
    employeeId: string;
    phoneNumber: string;
    designation: string;
    department: string;
  }) {
    assertPassword(input.password);
    const normalizedEmail = normalizeEmail(input.email);
    const normalizedCode = normalizeReferenceCode(input.referenceCode);
    const employeeId = normalizeEmployeeId(input.employeeId);
    const phoneNumber = normalizePhone(input.phoneNumber);
    const displayName = normalizeHumanText(input.displayName);
    const designation = normalizeHumanText(input.designation);
    const department = normalizeHumanText(input.department);
    const rateLimitKey = `officer-register:${normalizedEmail}`;
    this.assertRateLimit(rateLimitKey);

    let createdUserId = "";
    try {
      await this.db.transaction(async (client) => {
        const inviteResult = await client.query(
          `SELECT i.id, i.organization_id, i.intended_normalized_email, i.identity_bound,
                  i.intended_display_name, i.intended_employee_id, i.intended_phone_number,
                  i.intended_designation, i.intended_department, i.expires_at, i.used_at, i.revoked_at,
                  o.type AS organization_type, o.jurisdiction_id, o.jurisdiction_status, o.active AS organization_active
           FROM officer_registration_invites i
           JOIN organizations o ON o.id = i.organization_id
           WHERE i.code_hash = $1
           FOR UPDATE OF i`,
          [hashReferenceCode(normalizedCode)]
        );
        const invite = inviteResult.rows[0];
        if (!invite || invite.revoked_at || invite.used_at || new Date(invite.expires_at).getTime() <= Date.now()) {
          throw new UnauthorizedException("The officer registration code is invalid, expired, revoked, or already used.");
        }
        if (!invite.organization_active || invite.jurisdiction_status !== "ASSIGNED" || !invite.jurisdiction_id) {
          throw new ForbiddenException("The organization linked to this registration code is not currently authorized.");
        }
        if (invite.organization_type !== 'LEGAL_METROLOGY_OFFICE') {
          throw new ForbiddenException("The registration code is not linked to an authorized verification organization.");
        }
        if (!invite.identity_bound) {
          throw new ForbiddenException("This legacy registration code is not identity-bound. Ask an administrator to generate a new code.");
        }
        if (invite.intended_normalized_email !== normalizedEmail ||
            normalizeHumanText(invite.intended_display_name).toLowerCase() !== displayName.toLowerCase() ||
            normalizeEmployeeId(invite.intended_employee_id) !== employeeId ||
            normalizePhone(invite.intended_phone_number) !== phoneNumber ||
            normalizeHumanText(invite.intended_designation).toLowerCase() !== designation.toLowerCase() ||
            normalizeHumanText(invite.intended_department).toLowerCase() !== department.toLowerCase()) {
          throw new ForbiddenException("The entered official identity does not match the officer registration code issued by the administrator.");
        }

        const duplicate = await client.query("SELECT id FROM users WHERE normalized_email = $1", [normalizedEmail]);
        if (duplicate.rows.length) throw new ConflictException("An account with this email already exists.");
        const duplicateEmployee = await client.query("SELECT user_id FROM privileged_user_profiles WHERE employee_id = $1", [employeeId]);
        if (duplicateEmployee.rows.length) throw new ConflictException("An account with this Employee / Service ID already exists.");

        createdUserId = `USR-${randomUUID().slice(0, 10).toUpperCase()}`;
        await client.query(
          `INSERT INTO users (id, email, normalized_email, password_hash, display_name, role, organization_id, active)
           VALUES ($1,$2,$3,$4,$5,'OFFICER',$6,TRUE)`,
          [createdUserId, input.email.trim(), normalizedEmail, await hash(input.password, 12), displayName, invite.organization_id]
        );
        await client.query(
          `INSERT INTO privileged_user_profiles
           (user_id, employee_id, phone_number, designation, department, verification_method, invite_id)
           VALUES ($1,$2,$3,$4,$5,'OFFICER_INVITE',$6)`,
          [createdUserId, employeeId, phoneNumber, designation, department, invite.id]
        );
        const consumed = await client.query(
          `UPDATE officer_registration_invites
           SET used_at = NOW(), used_by_user_id = $1
           WHERE id = $2 AND used_at IS NULL AND revoked_at IS NULL
           RETURNING id`,
          [createdUserId, invite.id]
        );
        if (!consumed.rows.length) throw new ConflictException("This officer registration code has already been used.");
      });
    } catch (error) {
      if (error instanceof UnauthorizedException || error instanceof ForbiddenException) this.recordFailure(rateLimitKey);
      throw error;
    }

    this.attempts.delete(rateLimitKey);
    const session = await this.login(input.email, input.password);
    return { ...session, message: "Officer account created. Verification work will be available only for scopes authorized to your organization." };
  }

  async createPrivilegedUser(input: {
    email: string;
    displayName: string;
    password: string;
    organizationId: string;
    employeeId: string;
    phoneNumber: string;
    designation: string;
    department: string;
  }, actor: RequestUser) {
    if (actor.role !== "ADMIN") throw new ForbiddenException("Only an administrator can create privileged users.");
    if (!actor.jurisdictionId) throw new ForbiddenException("Your administrative jurisdiction is not configured.");
    assertPassword(input.password);
    const normalizedEmail = normalizeEmail(input.email);
    const employeeId = normalizeEmployeeId(input.employeeId);
    const phoneNumber = normalizePhone(input.phoneNumber);
    const designation = normalizeHumanText(input.designation);
    const department = normalizeHumanText(input.department);
    const duplicate = await this.db.query("SELECT id FROM users WHERE normalized_email = $1", [normalizedEmail]);
    if (duplicate.rows.length) throw new ConflictException("An account with this email already exists.");
    const duplicateEmployee = await this.db.query("SELECT user_id FROM privileged_user_profiles WHERE employee_id = $1", [employeeId]);
    if (duplicateEmployee.rows.length) throw new ConflictException("An account with this Employee / Service ID already exists.");
    const organization = await this.db.query(
      `SELECT id, type, jurisdiction_id, jurisdiction_status, active FROM organizations WHERE id = $1`,
      [input.organizationId]
    );
    const target = organization.rows[0];
    if (!target || !target.active) throw new BadRequestException("Target organization is unavailable.");
    if (target.jurisdiction_status !== "ASSIGNED" || !target.jurisdiction_id) {
      throw new BadRequestException("Target organization does not have an assigned Legal Metrology jurisdiction.");
    }
    if (target.type !== "LEGAL_METROLOGY_OFFICE") {
      throw new BadRequestException("Department administrators must belong to a Legal Metrology Office.");
    }
    if (actor.jurisdictionId !== target.jurisdiction_id) {
      throw new ForbiddenException("The target organization is outside your administrative jurisdiction.");
    }
    const userId = `USR-${randomUUID().slice(0, 10).toUpperCase()}`;
    await this.db.transaction(async (client) => {
      await client.query(
        `INSERT INTO users (id, email, normalized_email, password_hash, display_name, role, organization_id, active)
         VALUES ($1,$2,$3,$4,$5,'ADMIN',$6,TRUE)`,
        [userId, input.email.trim(), normalizedEmail, await hash(input.password, 12), normalizeHumanText(input.displayName), target.id]
      );
      await client.query(
        `INSERT INTO privileged_user_profiles
         (user_id, employee_id, phone_number, designation, department, verification_method)
         VALUES ($1,$2,$3,$4,$5,'ADMIN_PROVISIONED')`,
        [userId, employeeId, phoneNumber, designation, department]
      );
    });
    return this.getUserById(userId);
  }

  async getOrganizationForUser(actor: RequestUser) {
    const result = await this.db.query(
      `SELECT id, name, type, district, state, address, jurisdiction_id, jurisdiction_status, active, created_at, updated_at
       FROM organizations WHERE id = $1`,
      [actor.organizationId]
    );
    if (!result.rows[0]) throw new NotFoundException("Organization not found.");
    return mapOrganization(result.rows[0]);
  }

  async listAdminUsers(actor: RequestUser) {
    if (actor.role !== "ADMIN") throw new ForbiddenException("Administrator access required.");
    if (!actor.jurisdictionId) return [];
    const result = await this.db.query(
      `SELECT u.id, u.email, u.display_name, u.role, u.organization_id, u.active, u.last_login_at,
              o.name AS organization_name, o.type AS organization_type, o.jurisdiction_id, o.jurisdiction_status,
              o.active AS organization_active
       FROM users u JOIN organizations o ON o.id=u.organization_id
       WHERE o.jurisdiction_id=$1
       ORDER BY u.role,u.display_name`,
      [actor.jurisdictionId]
    );
    return result.rows.filter((row) => row.organization_active).map(mapUser);
  }

  async listAdminOrganizations(actor: RequestUser, type?: OrganizationType) {
    if (actor.role !== "ADMIN") throw new ForbiddenException("Administrator access required.");
    if (!actor.jurisdictionId) return [];
    const params: unknown[] = [actor.jurisdictionId];
    let filter = "";
    if (type) { params.push(type); filter = " AND type=$2"; }
    const result = await this.db.query(
      `SELECT id,name,type,district,state,address,jurisdiction_id,jurisdiction_status,active,created_at,updated_at
       FROM organizations WHERE jurisdiction_id=$1${filter} ORDER BY type,name`, params
    );
    return result.rows.map(mapOrganization);
  }

  async createManagedOrganization(input: { name: string; address: string; district: string; state: string }, actor: RequestUser) {
    if (actor.role !== "ADMIN") throw new ForbiddenException("Administrator access required.");
    if (!actor.jurisdictionId) throw new ForbiddenException("Your administrative jurisdiction is not configured.");
    const jurisdictionResult = await this.db.query("SELECT district,state,active FROM jurisdictions WHERE id=$1", [actor.jurisdictionId]);
    const jurisdiction = jurisdictionResult.rows[0];
    if (!jurisdiction?.active) throw new BadRequestException("Administrative jurisdiction is unavailable.");
    if (String(jurisdiction.state).trim().toLowerCase() !== input.state.trim().toLowerCase()) {
      throw new BadRequestException("Managed organization must be in the administrator's state.");
    }
    if (String(jurisdiction.district).trim().toLowerCase() !== input.district.trim().toLowerCase()) {
      throw new BadRequestException("Managed organization must be in the administrator's jurisdiction district.");
    }
    const id = `ORG-LMO-${randomUUID().slice(0,8).toUpperCase()}`;
    await this.db.query(
      `INSERT INTO organizations(id,name,type,district,state,address,jurisdiction_id,jurisdiction_status,active,created_at,updated_at)
       VALUES($1,$2,$3,$4,$5,$6,$7,'ASSIGNED',TRUE,NOW(),NOW())`,
      [id,input.name.trim(),"LEGAL_METROLOGY_OFFICE",input.district.trim(),input.state.trim(),input.address.trim(),actor.jurisdictionId]
    );
    const result = await this.db.query(
      `SELECT id,name,type,district,state,address,jurisdiction_id,jurisdiction_status,active,created_at,updated_at FROM organizations WHERE id=$1`, [id]
    );
    return mapOrganization(result.rows[0]);
  }

  async listJurisdictions(actor: RequestUser) {
    if (actor.role !== "ADMIN") throw new ForbiddenException("Administrator access required.");
    if (!actor.jurisdictionId) return [];
    const result = await this.db.query(
      `SELECT id, code, name, district, state, parent_id, active, created_at
       FROM jurisdictions
       WHERE id = $1 OR parent_id = $1
       ORDER BY state, district, name`,
      [actor.jurisdictionId]
    );
    return result.rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      district: row.district,
      state: row.state,
      parentId: row.parent_id ?? null,
      active: Boolean(row.active),
      createdAt: row.created_at
    }));
  }

  async listPendingJurisdictionOrganizations(actor: RequestUser) {
    if (actor.role !== "ADMIN") throw new ForbiddenException("Administrator access required.");
    if (!actor.jurisdictionId) return [];
    const adminJurisdiction = await this.db.query("SELECT district, state FROM jurisdictions WHERE id = $1", [actor.jurisdictionId]);
    const district = adminJurisdiction.rows[0]?.district;
    const state = adminJurisdiction.rows[0]?.state;
    if (!district || !state) return [];
    const result = await this.db.query(
      `SELECT id, name, type, district, state, address, jurisdiction_id, jurisdiction_status, active, created_at, updated_at
       FROM organizations
       WHERE jurisdiction_status = 'PENDING_ASSIGNMENT'
         AND LOWER(state) = LOWER($1) AND LOWER(district) = LOWER($2)
       ORDER BY created_at ASC`,
      [state, district]
    );
    return result.rows.map(mapOrganization);
  }

  async assignOrganizationJurisdiction(organizationId: string, jurisdictionId: string, actor: RequestUser) {
    if (actor.role !== "ADMIN") throw new ForbiddenException("Administrator access required.");
    if (!actor.jurisdictionId) throw new ForbiddenException("Your administrative jurisdiction is not configured.");
    if (jurisdictionId !== actor.jurisdictionId) {
      throw new ForbiddenException("You can only assign organizations to your configured administrative jurisdiction.");
    }

    const jurisdictionResult = await this.db.query(
      "SELECT id, district, state, active FROM jurisdictions WHERE id = $1",
      [jurisdictionId]
    );
    const jurisdiction = jurisdictionResult.rows[0];
    if (!jurisdiction?.active) throw new BadRequestException("Selected jurisdiction is unavailable.");

    const organizationResult = await this.db.query(
      "SELECT id, district, state, active FROM organizations WHERE id = $1",
      [organizationId]
    );
    const organization = organizationResult.rows[0];
    if (!organization) throw new NotFoundException("Organization not found.");
    if (!organization.active) throw new BadRequestException("Organization is disabled.");
    if (String(organization.state).trim().toLowerCase() !== String(jurisdiction.state).trim().toLowerCase()) {
      throw new BadRequestException("Organization state does not match the selected jurisdiction state.");
    }
    if (String(organization.district ?? "").trim().toLowerCase() !== String(jurisdiction.district).trim().toLowerCase()) {
      throw new BadRequestException("Organization district does not match the selected jurisdiction district.");
    }

    await this.db.transaction(async (client) => {
      await client.query(
        `UPDATE organizations
         SET jurisdiction_id = $1, jurisdiction_status = 'ASSIGNED', updated_at = NOW()
         WHERE id = $2`,
        [jurisdictionId, organizationId]
      );
      await client.query(
        `UPDATE instruments
         SET jurisdiction_id = $1, updated_at = NOW()
         WHERE organization_id = $2 AND jurisdiction_id IS NULL
           AND LOWER(state) = LOWER($3) AND LOWER(district) = LOWER($4)`,
        [jurisdictionId, organizationId, jurisdiction.state, jurisdiction.district]
      );
    });

    const result = await this.db.query(
      `SELECT id, name, type, district, state, address, jurisdiction_id, jurisdiction_status, active, created_at, updated_at
       FROM organizations WHERE id = $1`,
      [organizationId]
    );
    return mapOrganization(result.rows[0]);
  }

  async getUserById(id: string): Promise<User | null> {
    const result = await this.db.query(
      `SELECT u.id, u.email, u.display_name, u.role, u.organization_id, u.active, u.last_login_at,
              o.name AS organization_name, o.type AS organization_type, o.jurisdiction_id,
              o.jurisdiction_status, o.active AS organization_active
       FROM users u JOIN organizations o ON o.id = u.organization_id WHERE u.id = $1`,
      [id]
    );
    const row = result.rows[0];
    if (!row || !row.active || !row.organization_active) return null;
    return mapUser(row);
  }

  private assertRateLimit(key: string) {
    const now = Date.now();
    const entry = this.attempts.get(key);
    if (!entry || entry.resetAt <= now) return;
    if (entry.count >= 8) {
      const seconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      throw new HttpException(`Too many sign-in attempts. Try again in ${seconds} seconds.`, HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  private recordFailure(key: string) {
    const now = Date.now();
    const current = this.attempts.get(key);
    if (!current || current.resetAt <= now) {
      this.attempts.set(key, { count: 1, resetAt: now + 5 * 60 * 1000 });
      return;
    }
    current.count += 1;
  }
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly jwt: JwtService, private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext) {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()])) return true;
    const request = context.switchToHttp().getRequest();
    const authorization = String(request.headers.authorization ?? "");
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) throw new UnauthorizedException("Authentication required.");
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string }>(token);
      const user = await this.auth.getUserById(payload.sub);
      if (!user) throw new UnauthorizedException("User no longer exists or is disabled.");
      request.user = user;
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException("Invalid or expired access token.");
    }
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const required = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (!required?.length) return true;
    const user = context.switchToHttp().getRequest().user as RequestUser | undefined;
    if (!user || !required.includes(user.role)) throw new ForbiddenException("Your role cannot perform this action.");
    return true;
  }
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function normalizeReferenceCode(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

function normalizeEmployeeId(value: string) {
  return value.trim().toUpperCase();
}

function normalizePhone(value: string) {
  const trimmed = value.trim();
  const prefix = trimmed.startsWith("+") ? "+" : "";
  return prefix + trimmed.replace(/\D/g, "");
}

function normalizeHumanText(value: string) {
  return String(value ?? "").trim().replace(/\s+/g, " ");
}

function hashReferenceCode(value: string) {
  return createHash("sha256").update(normalizeReferenceCode(value), "utf8").digest("hex");
}

function safeSecretEquals(left: string, right: string) {
  const a = createHash("sha256").update(left, "utf8").digest();
  const b = createHash("sha256").update(right, "utf8").digest();
  return timingSafeEqual(a, b);
}

function generateOfficerReferenceCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const groups: string[] = [];
  for (let group = 0; group < 4; group += 1) {
    let value = "";
    for (let index = 0; index < 4; index += 1) value += alphabet[randomInt(alphabet.length)];
    groups.push(value);
  }
  return `OFF-${groups.join("-")}`;
}

function assertPassword(password: string) {
  if (password.length < 10 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
    throw new BadRequestException("Password must be at least 10 characters and include upper-case, lower-case and numeric characters.");
  }
}

function mapUser(row: any): User {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationType: row.organization_type as OrganizationType,
    jurisdictionId: row.jurisdiction_id ?? null,
    jurisdictionStatus: (row.jurisdiction_status ?? (row.jurisdiction_id ? "ASSIGNED" : "PENDING_ASSIGNMENT")) as JurisdictionStatus,
    active: Boolean(row.active),
    lastLoginAt: row.last_login_at ?? null
  };
}

function mapOrganization(row: any) {
  return {
    id: row.id,
    name: row.name,
    type: row.type as OrganizationType,
    district: row.district,
    state: row.state,
    address: row.address,
    jurisdictionId: row.jurisdiction_id ?? null,
    jurisdictionStatus: (row.jurisdiction_status ?? (row.jurisdiction_id ? "ASSIGNED" : "PENDING_ASSIGNMENT")) as JurisdictionStatus,
    active: Boolean(row.active),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
