import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Res,
  ServiceUnavailableException,
  UploadedFile,
  UseInterceptors
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { AuthService, CurrentUser, Public, Roles, type RequestUser } from "./auth";
import {
  AdminVerifyInspectionDto,
  AssignOfficerDto,
  AssignOrganizationJurisdictionDto,
  CompleteInspectionDto,
  FinalizeDynamicInspectionDto,
  InspectionDecisionDto,
  SaveInspectionTestResultDto,
  CreateApplicationDto,
  CreateManagedOrganizationDto,
  CreateInstrumentDto,
  CreateOfficerInviteDto,
  CreatePrivilegedUserDto,
  LegacyUploadApplicationDocumentDto,
  LoginDto,
  OfflineSyncDto,
  RegisterAdminDto,
  RegisterBusinessDto,
  RegisterOfficerDto,
  ReturnApplicationDto,
  ReviewApplicationDocumentDto,
  RevokeCertificateDto,
  ReplaceVerificationScopesDto,
  ScheduleApplicationDto
} from "./dto";
import { RegistryService } from "./registry.service";
import { RegulatoryService } from "./regulatory.service";
import { DatabaseService } from "./database.service";

@Controller()
export class AppController {
  constructor(private readonly registry: RegistryService, private readonly auth: AuthService, private readonly regulatory: RegulatoryService, private readonly db: DatabaseService) {}

  @Public()
  @Get("health")
  health() {
    return { ok: true, service: "phoenix-api", version: "1.0.2", problemStatement: "SIH26036" };
  }


  @Public()
  @Get("health/readiness")
  async readiness() {
    await this.db.query("SELECT 1 AS ok");
    const regulatoryAvailable = await this.regulatory.isAvailable();
    if (!regulatoryAvailable) {
      throw new ServiceUnavailableException("Regulatory SQL layer is unavailable; Meterix is not ready to process verification workflows.");
    }
    return { ok: true, database: "ready", regulatory: "ready", version: "1.0.2" };
  }

  @Public()
  @Post("auth/login")
  @HttpCode(200)
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto.email, dto.password, dto.expectedRole);
  }

  @Public()
  @Post("auth/register-business")
  registerBusiness(@Body() dto: RegisterBusinessDto) {
    return this.auth.registerBusiness(dto);
  }

  @Public()
  @Post("auth/register-admin")
  registerAdmin(@Body() dto: RegisterAdminDto) {
    return this.auth.registerInitialAdmin(dto);
  }

  @Public()
  @Post("auth/register-officer")
  registerOfficer(@Body() dto: RegisterOfficerDto) {
    return this.auth.registerOfficer(dto);
  }

  @Get("auth/me")
  me(@CurrentUser() user: RequestUser) {
    return user;
  }

  @Get("organization")
  organization(@CurrentUser() user: RequestUser) {
    return this.auth.getOrganizationForUser(user);
  }

  @Roles("ADMIN")
  @Get("admin/users")
  adminUsers(@CurrentUser() user: RequestUser) {
    return this.auth.listAdminUsers(user);
  }

  @Roles("ADMIN")
  @Get("admin/organizations")
  adminOrganizations(@Query("type") type: any, @CurrentUser() user: RequestUser) {
    const allowed = ["BUSINESS", "LEGAL_METROLOGY_OFFICE"];
    if (type && !allowed.includes(type)) throw new BadRequestException("Invalid organization type.");
    return this.auth.listAdminOrganizations(user, type);
  }

  @Roles("ADMIN")
  @Post("admin/organizations")
  createManagedOrganization(@Body() dto: CreateManagedOrganizationDto, @CurrentUser() user: RequestUser) {
    return this.auth.createManagedOrganization(dto, user);
  }

  @Roles("ADMIN")
  @Post("admin/users")
  createPrivilegedUser(@Body() dto: CreatePrivilegedUserDto, @CurrentUser() user: RequestUser) {
    return this.auth.createPrivilegedUser(dto, user);
  }

  @Roles("ADMIN")
  @Post("admin/officer-invites")
  createOfficerInvite(@Body() dto: CreateOfficerInviteDto, @CurrentUser() user: RequestUser) {
    return this.auth.createOfficerInvite(dto, user);
  }

  @Roles("ADMIN")
  @Get("admin/officer-invites")
  officerInvites(@CurrentUser() user: RequestUser) {
    return this.auth.listOfficerInvites(user);
  }

  @Roles("ADMIN")
  @Patch("admin/officer-invites/:id/revoke")
  revokeOfficerInvite(@Param("id") id: string, @CurrentUser() user: RequestUser) {
    return this.auth.revokeOfficerInvite(id, user);
  }

  @Roles("ADMIN")
  @Get("admin/jurisdictions")
  jurisdictions(@CurrentUser() user: RequestUser) {
    return this.auth.listJurisdictions(user);
  }

  @Roles("ADMIN")
  @Get("admin/organizations/pending-jurisdiction")
  pendingJurisdictionOrganizations(@CurrentUser() user: RequestUser) {
    return this.auth.listPendingJurisdictionOrganizations(user);
  }

  @Roles("ADMIN")
  @Get("admin/organizations/:id/verification-scopes")
  organizationVerificationScopes(@Param("id") id: string, @CurrentUser() user: RequestUser) {
    return this.registry.listOrganizationVerificationScopes(id, user);
  }

  @Roles("ADMIN")
  @Patch("admin/organizations/:id/verification-scopes")
  replaceOrganizationVerificationScopes(
    @Param("id") id: string,
    @Body() dto: ReplaceVerificationScopesDto,
    @CurrentUser() user: RequestUser
  ) {
    return this.registry.replaceOrganizationVerificationScopes(id, dto.instrumentTypeCodes, user);
  }

  @Roles("ADMIN")
  @Patch("admin/organizations/:id/jurisdiction")
  assignOrganizationJurisdiction(
    @Param("id") id: string,
    @Body() dto: AssignOrganizationJurisdictionDto,
    @CurrentUser() user: RequestUser
  ) {
    return this.auth.assignOrganizationJurisdiction(id, dto.jurisdictionId, user);
  }

  @Get("dashboard")
  dashboard(@CurrentUser() user: RequestUser) {
    return this.registry.dashboard(user);
  }

  @Get("search")
  search(@Query("q") query: string | undefined, @CurrentUser() user: RequestUser) {
    return this.registry.search(query ?? "", user);
  }

  @Get("instruments")
  instruments(@CurrentUser() user: RequestUser) {
    return this.registry.listInstruments(user);
  }

  @Get("instruments/:id")
  instrument(@Param("id") id: string, @CurrentUser() user: RequestUser) {
    return this.registry.getInstrument(id, user);
  }

  @Roles("OWNER")
  @Post("instruments")
  createInstrument(@Body() dto: CreateInstrumentDto, @CurrentUser() user: RequestUser) {
    return this.registry.createInstrument(dto, user);
  }

  @Get("applications")
  applications(@CurrentUser() user: RequestUser) {
    return this.registry.listApplications(user);
  }

  @Get("applications/:id")
  application(@Param("id") id: string, @CurrentUser() user: RequestUser) {
    return this.registry.getApplication(id, user);
  }

  @Roles("OWNER", "ADMIN")
  @Post("applications")
  createApplication(@Body() dto: CreateApplicationDto, @CurrentUser() user: RequestUser) {
    return this.registry.createApplication(dto, user);
  }

  @Get("applications/:id/documents")
  applicationDocuments(@Param("id") id: string, @CurrentUser() user: RequestUser) {
    return this.registry.listApplicationDocuments(id, user);
  }

  @Get("applications/:id/document-checklist")
  applicationDocumentChecklist(@Param("id") id: string, @CurrentUser() user: RequestUser) {
    return this.registry.documentChecklist(id, user);
  }

  @Roles("OWNER", "ADMIN")
  @Post("applications/:id/documents")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 10 * 1024 * 1024 } }))
  uploadApplicationDocument(
    @Param("id") id: string,
    @UploadedFile() file: any,
    @Body("kind") kind: any,
    @CurrentUser() user: RequestUser
  ) {
    if (!file?.buffer) throw new BadRequestException("A document file is required.");
    return this.registry.uploadApplicationDocumentFile(id, kind, file, user);
  }

  // Compatibility endpoint for old clients. v0.5 web uses multipart uploads.
  @Roles("OWNER", "ADMIN")
  @Post("applications/:id/documents/base64")
  uploadApplicationDocumentLegacy(
    @Param("id") id: string,
    @Body() dto: LegacyUploadApplicationDocumentDto,
    @CurrentUser() user: RequestUser
  ) {
    return this.registry.uploadApplicationDocumentLegacy(id, dto, user);
  }

  @Roles("OFFICER", "ADMIN")
  @Patch("applications/:id/documents/:documentId/review")
  reviewApplicationDocument(
    @Param("id") id: string,
    @Param("documentId") documentId: string,
    @Body() dto: ReviewApplicationDocumentDto,
    @CurrentUser() user: RequestUser
  ) {
    return this.registry.reviewApplicationDocument(id, documentId, dto, user);
  }

  @Get("applications/:id/documents/:documentId/content")
  async applicationDocumentContent(
    @Param("id") id: string,
    @Param("documentId") documentId: string,
    @CurrentUser() user: RequestUser,
    @Res() response: Response
  ) {
    const document = await this.registry.getApplicationDocumentContent(id, documentId, user);
    response.setHeader("Content-Type", document.mimeType);
    response.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(document.fileName)}`);
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.send(document.buffer);
  }

  @Roles("OWNER", "ADMIN")
  @Patch("applications/:id/submit")
  submitApplication(@Param("id") id: string, @CurrentUser() user: RequestUser) {
    return this.registry.submitApplication(id, user);
  }

  @Roles("OFFICER", "ADMIN")
  @Patch("applications/:id/review")
  beginReview(@Param("id") id: string, @CurrentUser() user: RequestUser) {
    return this.registry.beginReview(id, user);
  }

  @Roles("OFFICER", "ADMIN")
  @Patch("applications/:id/review/return")
  returnApplication(@Param("id") id: string, @Body() dto: ReturnApplicationDto, @CurrentUser() user: RequestUser) {
    return this.registry.returnForCorrection(id, dto.reason, user);
  }

  @Roles("OFFICER", "ADMIN")
  @Patch("applications/:id/review/approve")
  approveReview(@Param("id") id: string, @CurrentUser() user: RequestUser) {
    return this.registry.approveReview(id, user);
  }

  @Roles("OFFICER", "ADMIN")
  @Patch("applications/:id/schedule")
  schedule(@Param("id") id: string, @Body() dto: ScheduleApplicationDto, @CurrentUser() user: RequestUser) {
    return this.registry.schedule(id, dto.scheduledFor, dto.ruleProfileCode, dto.ruleProfileVersion, user);
  }

  @Roles("OFFICER", "ADMIN")
  @Get("officers")
  officers(@Query("applicationId") applicationId: string | undefined, @CurrentUser() user: RequestUser) {
    return this.registry.listOfficers(user, applicationId);
  }

  @Roles("ADMIN")
  @Patch("applications/:id/assign")
  assignOfficer(@Param("id") id: string, @Body() dto: AssignOfficerDto, @CurrentUser() user: RequestUser) {
    return this.registry.assignOfficer(id, dto.officerId, user);
  }

  @Roles("OFFICER", "ADMIN")
  @Get("inspections")
  inspections(@CurrentUser() user: RequestUser) {
    return this.registry.listInspections(user);
  }

  @Roles("OFFICER")
  @Get("applications/:id/offline-job")
  offlineJob(@Param("id") id: string, @CurrentUser() user: RequestUser) {
    return this.registry.getOfflineJob(id, user);
  }

  @Roles("OFFICER")
  @Post("applications/:id/inspection/start")
  startInspection(@Param("id") id: string, @CurrentUser() user: RequestUser) {
    return this.registry.startInspection(id, user);
  }

  @Roles("OFFICER")
  @Post("applications/:id/inspection/complete")
  completeInspection(@Param("id") id: string, @Body() dto: CompleteInspectionDto, @CurrentUser() user: RequestUser) {
    return this.registry.completeInspection(id, dto, user);
  }

  @Roles("OFFICER", "ADMIN")
  @Get("applications/:id/inspection/plan")
  inspectionPlan(@Param("id") id: string, @CurrentUser() user: RequestUser) {
    return this.registry.getInspectionPlan(id, user);
  }

  @Roles("OFFICER", "ADMIN")
  @Get("applications/:id/inspection/tests")
  inspectionTests(@Param("id") id: string, @CurrentUser() user: RequestUser) {
    return this.registry.listInspectionTestResults(id, user);
  }

  @Roles("OFFICER")
  @Patch("applications/:id/inspection/tests/:testCode")
  saveInspectionTest(
    @Param("id") id: string,
    @Param("testCode") testCode: string,
    @Body() dto: SaveInspectionTestResultDto,
    @CurrentUser() user: RequestUser
  ) {
    return this.registry.saveInspectionTestResult(id, testCode, dto, user);
  }

  @Roles("OFFICER")
  @Post("applications/:id/inspection/finalize-dynamic")
  finalizeDynamicInspection(@Param("id") id: string, @Body() dto: FinalizeDynamicInspectionDto, @CurrentUser() user: RequestUser) {
    return this.registry.finalizeDynamicInspection(id, dto, user);
  }

  @Roles("OFFICER", "ADMIN")
  @Post("applications/:id/inspection/decision")
  inspectionDecision(@Param("id") id: string, @Body() dto: InspectionDecisionDto, @CurrentUser() user: RequestUser) {
    return this.registry.recordInspectionDecision(id, dto, user);
  }


  @Roles("ADMIN")
  @Get("applications/:id/inspection/admin-review")
  adminVerificationReview(@Param("id") id: string, @CurrentUser() user: RequestUser) {
    return this.registry.getAdminVerificationReview(id, user);
  }

  @Roles("ADMIN")
  @Post("applications/:id/inspection/admin-verify")
  adminVerifyInspection(@Param("id") id: string, @Body() dto: AdminVerifyInspectionDto, @CurrentUser() user: RequestUser) {
    return this.registry.adminVerifyInspection(id, dto, user);
  }

  @Roles("OFFICER")
  @Post("applications/:id/inspection/sync")
  syncOfflineInspection(@Param("id") id: string, @Body() dto: OfflineSyncDto, @CurrentUser() user: RequestUser) {
    return this.registry.syncOfflineInspection(id, dto, user);
  }

  @Roles("OFFICER", "ADMIN")
  @Get("applications/:id/inspection")
  inspection(@Param("id") id: string, @CurrentUser() user: RequestUser) {
    return this.registry.getInspection(id, user);
  }

  @Roles("OFFICER")
  @Post("applications/:id/inspection/evidence")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 12 * 1024 * 1024 } }))
  uploadInspectionEvidence(
    @Param("id") id: string,
    @UploadedFile() file: any,
    @Body() body: Record<string, string | undefined>,
    @CurrentUser() user: RequestUser
  ) {
    if (!file?.buffer) throw new BadRequestException("An evidence image is required.");
    return this.registry.uploadInspectionEvidence(id, body.kind as any, file, {
      capturedAt: body.capturedAt,
      capturedLatitude: optionalNumber(body.capturedLatitude, "capturedLatitude"),
      capturedLongitude: optionalNumber(body.capturedLongitude, "capturedLongitude"),
      capturedAccuracyMeters: optionalNumber(body.capturedAccuracyMeters, "capturedAccuracyMeters"),
      idempotencyKey: body.idempotencyKey
    }, user);
  }

  @Get("applications/:id/inspection/evidence/:evidenceId/content")
  async inspectionEvidenceContent(
    @Param("id") id: string,
    @Param("evidenceId") evidenceId: string,
    @CurrentUser() user: RequestUser,
    @Res() response: Response
  ) {
    const evidence = await this.registry.inspectionEvidenceContent(id, evidenceId, user);
    response.setHeader("Content-Type", evidence.mimeType);
    response.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(evidence.fileName)}`);
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.send(evidence.buffer);
  }

  @Roles("ADMIN")
  @Post("applications/:id/certificate")
  issueCertificate(@Param("id") id: string, @CurrentUser() user: RequestUser) {
    return this.registry.issueCertificate(id, user);
  }

  @Get("certificates")
  certificates(@CurrentUser() user: RequestUser) {
    return this.registry.listCertificates(user);
  }

  @Get("certificates/:certificateNumber")
  certificate(@Param("certificateNumber") certificateNumber: string, @CurrentUser() user: RequestUser) {
    return this.registry.getCertificateByNumber(certificateNumber, user);
  }

  @Roles("ADMIN")
  @Patch("certificates/:certificateNumber/revoke")
  revokeCertificate(
    @Param("certificateNumber") certificateNumber: string,
    @Body() dto: RevokeCertificateDto,
    @CurrentUser() user: RequestUser
  ) {
    return this.registry.revokeCertificate(certificateNumber, dto.reason, user);
  }

  @Public()
  @Get("certificates/:certificateNumber/verify")
  verifyCertificate(@Param("certificateNumber") certificateNumber: string) {
    return this.registry.verifyCertificate(certificateNumber);
  }

  @Public()
  @Get("certificates/:certificateNumber/qr")
  async certificateQr(@Param("certificateNumber") certificateNumber: string, @Res() response: Response) {
    const png = await this.registry.certificateQrPng(certificateNumber);
    response.setHeader("Content-Type", "image/png");
    // Public certificate artifacts may be embedded by a separately deployed web frontend.
    response.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    response.setHeader("Cache-Control", "public, max-age=300");
    response.send(png);
  }

  @Public()
  @Get("certificates/:certificateNumber/pdf")
  async certificatePdf(@Param("certificateNumber") certificateNumber: string, @Res() response: Response) {
    const pdf = await this.registry.certificatePdf(certificateNumber);
    response.setHeader("Content-Type", "application/pdf");
    response.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    response.setHeader("Content-Disposition", `inline; filename="${certificateNumber}.pdf"`);
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.send(pdf);
  }

  @Get("rule-profiles")
  ruleProfiles() {
    return this.registry.getRuleProfiles();
  }

  @Get("regulatory/sources")
  regulatorySources() {
    return this.regulatory.listSources();
  }

  @Get("regulatory/source-audit")
  regulatorySourceAudit() {
    return this.regulatory.sourceAudit();
  }

  @Get("regulatory/provisions")
  regulatoryProvisions(@Query("type") type?: string, @Query("current") current?: string) {
    return this.regulatory.listProvisions(type, current !== "false" && current !== "0");
  }

  @Get("regulatory/verification-policy")
  regulatoryVerificationPolicy(@Query("kind") kind?: string, @Query("current") current?: string) {
    return this.regulatory.verificationPolicy(kind, current !== "false" && current !== "0");
  }

  @Get("regulatory/instrument-types")
  regulatoryInstrumentTypes() {
    return this.regulatory.listInstrumentTypes();
  }

  @Get("regulatory/instrument-types/:code")
  regulatoryInstrumentType(@Param("code") code: string) {
    return this.regulatory.instrumentDefinition(code);
  }

  @Get("regulatory/instrument-types/:code/officer-plan")
  regulatoryInstrumentOfficerPlan(@Param("code") code: string, @Query("preview") preview?: string) {
    return this.regulatory.officerPlanByInstrumentType(code, preview !== "false");
  }

  @Get("regulatory/instrument-types/:code/verification-period")
  regulatoryVerificationPeriod(@Param("code") code: string, @Query("scope") scope?: string) {
    return this.regulatory.verificationPeriod(code, scope);
  }

  @Get("regulatory/rule-packs/:code")
  regulatoryRulePack(@Param("code") code: string, @Query("version") version?: string, @Query("preview") preview?: string) {
    return this.regulatory.rulePackDetails(code, version, preview !== "false");
  }

  @Get("regulatory/rule-packs/:code/officer-plan")
  regulatoryOfficerPlan(@Param("code") code: string, @Query("version") version?: string, @Query("preview") preview?: string) {
    return this.regulatory.officerPlan(code, version, preview === "true");
  }

  @Roles("ADMIN")
  @Get("admin/regulatory/coverage")
  regulatoryCoverage() {
    return this.regulatory.listCoverage();
  }


  @Get("notifications")
  notifications(@Query("unread") unread: string | undefined, @CurrentUser() user: RequestUser) {
    return this.registry.listNotifications(user, unread === "true" || unread === "1");
  }

  @Patch("notifications/:id/read")
  markNotificationRead(@Param("id") id: string, @CurrentUser() user: RequestUser) {
    return this.registry.markNotificationRead(id, user);
  }

  @Patch("notifications/read-all")
  markAllNotificationsRead(@CurrentUser() user: RequestUser) {
    return this.registry.markAllNotificationsRead(user);
  }

  @Roles("ADMIN")
  @Get("admin/api-requests")
  apiRequests(
    @Query("limit") limit: string | undefined,
    @Query("status") status: string | undefined,
    @Query("requestId") requestId: string | undefined,
    @CurrentUser() user: RequestUser
  ) {
    const parsedLimit = limit == null ? undefined : Number(limit);
    const parsedStatus = status == null ? undefined : Number(status);
    if (parsedLimit != null && (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 500)) {
      throw new BadRequestException("limit must be an integer from 1 to 500.");
    }
    if (parsedStatus != null && (!Number.isInteger(parsedStatus) || parsedStatus < 100 || parsedStatus > 599)) {
      throw new BadRequestException("status must be a valid HTTP status code.");
    }
    return this.registry.listApiRequests(user, { limit: parsedLimit, statusCode: parsedStatus, requestId });
  }

  @Roles("ADMIN")
  @Get("audit")
  audit(@CurrentUser() user: RequestUser) {
    return this.registry.getAudit(user);
  }

  @Roles("ADMIN")
  @Get("audit/integrity")
  auditIntegrity(@CurrentUser() user: RequestUser) {
    return this.registry.verifyAuditIntegrity(user);
  }
}

function optionalNumber(value: string | undefined, field = "value"): number | undefined {
  if (value == null || value === "") return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new BadRequestException(`${field} must be a finite number.`);
  return parsed;
}
