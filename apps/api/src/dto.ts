import { Type } from "class-transformer";
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsISO8601,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  Matches,
  IsObject,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested
} from "class-validator";
import {
  documentKinds,
  documentStatuses,
  evidenceKinds,
  instrumentTypes,
  verificationTypes,
  type DocumentKind,
  type DocumentStatus,
  type EvidenceKind,
  type InstrumentType,
  type VerificationType
} from "@phoenix/contracts";

export class LoginDto {
  @IsEmail() email!: string;
  @IsString() @IsNotEmpty() password!: string;
  @IsOptional() @IsIn(["OWNER", "OFFICER", "ADMIN"]) expectedRole?: "OWNER" | "OFFICER" | "ADMIN";
}

export class RegisterBusinessDto {
  @IsString() @IsNotEmpty() @MaxLength(160) organizationName!: string;
  @IsString() @IsNotEmpty() @MaxLength(240) address!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) district!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) state!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) displayName!: string;
  @IsEmail() email!: string;
  @IsString() @MinLength(10) @MaxLength(128) password!: string;
}


export class RegisterAdminDto {
  @IsString() @IsNotEmpty() @MaxLength(256) setupCode!: string;
  @IsString() @IsNotEmpty() @MaxLength(60) jurisdictionCode!: string;
  @IsString() @IsNotEmpty() @MaxLength(160) jurisdictionName!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) district!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) state!: string;
  @IsString() @IsNotEmpty() @MaxLength(160) officeName!: string;
  @IsString() @IsNotEmpty() @MaxLength(240) officeAddress!: string;
  @IsString() @IsNotEmpty() @MinLength(2) @MaxLength(120) displayName!: string;
  @IsEmail() email!: string;
  @IsString() @MinLength(10) @MaxLength(128) password!: string;
  @IsString() @IsNotEmpty() @MaxLength(80) @Matches(/^[A-Za-z0-9][A-Za-z0-9._\/-]{2,79}$/) employeeId!: string;
  @IsString() @IsNotEmpty() @Matches(/^\+?[0-9][0-9 ()-]{6,24}$/) phoneNumber!: string;
  @IsString() @IsNotEmpty() @MinLength(2) @MaxLength(120) designation!: string;
  @IsString() @IsNotEmpty() @MinLength(2) @MaxLength(160) department!: string;
}

export class RegisterOfficerDto {
  @IsString() @IsNotEmpty() @MaxLength(80) referenceCode!: string;
  @IsString() @IsNotEmpty() @MinLength(2) @MaxLength(120) displayName!: string;
  @IsEmail() email!: string;
  @IsString() @MinLength(10) @MaxLength(128) password!: string;
  @IsString() @IsNotEmpty() @MaxLength(80) @Matches(/^[A-Za-z0-9][A-Za-z0-9._\/-]{2,79}$/) employeeId!: string;
  @IsString() @IsNotEmpty() @Matches(/^\+?[0-9][0-9 ()-]{6,24}$/) phoneNumber!: string;
  @IsString() @IsNotEmpty() @MinLength(2) @MaxLength(120) designation!: string;
  @IsString() @IsNotEmpty() @MinLength(2) @MaxLength(160) department!: string;
}

export class CreateOfficerInviteDto {
  @IsString() @IsNotEmpty() organizationId!: string;
  @IsEmail() email!: string;
  @IsString() @IsNotEmpty() @MinLength(2) @MaxLength(120) displayName!: string;
  @IsString() @IsNotEmpty() @MaxLength(80) @Matches(/^[A-Za-z0-9][A-Za-z0-9._\/-]{2,79}$/) employeeId!: string;
  @IsString() @IsNotEmpty() @Matches(/^\+?[0-9][0-9 ()-]{6,24}$/) phoneNumber!: string;
  @IsString() @IsNotEmpty() @MinLength(2) @MaxLength(120) designation!: string;
  @IsString() @IsNotEmpty() @MinLength(2) @MaxLength(160) department!: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(168) expiresInHours?: number;
}


export class CreateManagedOrganizationDto {
  @IsString() @IsNotEmpty() @MaxLength(160) name!: string;
  @IsString() @IsNotEmpty() @MaxLength(240) address!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) district!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) state!: string;
}


export class ReplaceVerificationScopesDto {
  @IsArray() @IsString({ each: true }) instrumentTypeCodes!: string[];
}

export class AssignOrganizationJurisdictionDto {
  @IsString() @IsNotEmpty() jurisdictionId!: string;
}

export class CreatePrivilegedUserDto {
  @IsEmail() email!: string;
  @IsString() @IsNotEmpty() @MinLength(2) @MaxLength(120) displayName!: string;
  @IsString() @MinLength(10) @MaxLength(128) password!: string;
  @IsString() @IsNotEmpty() organizationId!: string;
  @IsString() @IsNotEmpty() @MaxLength(80) @Matches(/^[A-Za-z0-9][A-Za-z0-9._\/-]{2,79}$/) employeeId!: string;
  @IsString() @IsNotEmpty() @Matches(/^\+?[0-9][0-9 ()-]{6,24}$/) phoneNumber!: string;
  @IsString() @IsNotEmpty() @MinLength(2) @MaxLength(120) designation!: string;
  @IsString() @IsNotEmpty() @MinLength(2) @MaxLength(160) department!: string;
}

export class CreateInstrumentDto {
  @IsString() @IsNotEmpty() @MaxLength(120) ownerName!: string;
  @IsString() @IsNotEmpty() @MaxLength(160) establishmentName!: string;
  @IsIn(instrumentTypes) type!: InstrumentType;
  @IsOptional() @IsString() @MaxLength(100) regulatoryTypeCode?: string;
  @IsOptional() @IsObject() regulatoryParameters?: Record<string, string | number | boolean | null>;
  @IsString() @IsNotEmpty() @MaxLength(120) manufacturer!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) model!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) serialNumber!: string;
  @IsOptional() @IsString() @MaxLength(80) maxCapacity?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0.000001) capacityValue?: number;
  @IsOptional() @IsString() @MaxLength(24) capacityUnit?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0.000001) minimumCapacityValue?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0.000001) verificationScaleInterval?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0.000001) scaleInterval?: number;
  @IsOptional() @IsString() @MaxLength(32) accuracyClass?: string;
  @IsOptional() @IsString() @MaxLength(120) modelApprovalReference?: string;
  @IsString() @IsNotEmpty() @MaxLength(240) location!: string;
  @IsOptional() @IsString() @MaxLength(300) installationAddress?: string;
  @IsString() @IsNotEmpty() @MaxLength(120) district!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) state!: string;
}

export class CreateApplicationDto {
  @IsString() @IsNotEmpty() instrumentId!: string;
  @IsIn(verificationTypes) verificationType!: VerificationType;
}

export class LegacyUploadApplicationDocumentDto {
  @IsIn(documentKinds) kind!: DocumentKind;
  @IsString() @IsNotEmpty() @MaxLength(180) fileName!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) mimeType!: string;
  @IsString() @IsNotEmpty() contentBase64!: string;
}

export class ReviewApplicationDocumentDto {
  @IsIn(documentStatuses.filter((status) => status === "ACCEPTED" || status === "REJECTED")) status!: Exclude<DocumentStatus, "MISSING" | "UPLOADED">;
  @IsOptional() @IsString() @MaxLength(500) reviewNote?: string;
}

export class ReturnApplicationDto {
  @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}

export class ScheduleApplicationDto {
  @IsISO8601() scheduledFor!: string;
  // Optional for new clients: the backend resolves the applicable regulatory pack from the instrument.
  @IsOptional() @IsString() @IsNotEmpty() ruleProfileCode?: string;
  @IsOptional() @IsString() ruleProfileVersion?: string;
}

export class SaveInspectionTestResultDto {
  @IsObject() inputs!: Record<string, string | number | boolean | null>;
  @IsOptional() @IsIn(["PASS", "FAIL", "NOT_APPLICABLE", "RECORDED"]) observation?: "PASS" | "FAIL" | "NOT_APPLICABLE" | "RECORDED";
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @IsOptional() @IsISO8601() capturedAt?: string;
}


export class InspectionDecisionDto {
  @IsIn(["PASS", "FAIL"]) result!: "PASS" | "FAIL";
  @IsString() @IsNotEmpty() @MaxLength(2000) reason!: string;
}

export class AdminVerifyInspectionDto {
  @IsString() @IsNotEmpty() @MaxLength(2000) verificationNote!: string;
}

export class FinalizeDynamicInspectionDto {
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-90) @Max(90) gpsLatitude?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-180) @Max(180) gpsLongitude?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) gpsAccuracyMeters?: number;
  @IsOptional() @IsISO8601() gpsCapturedAt?: string;
}

export class AssignOfficerDto {
  @IsString() @IsNotEmpty() officerId!: string;
}

export class MeasurementDto {
  @Type(() => Number) @IsNumber() @Min(0.001) nominalValueKg!: number;
  @Type(() => Number) @IsNumber() @Min(0) observedValueKg!: number;
}

export class CompleteInspectionDto {
  @IsBoolean() serialMatched!: boolean;
  @IsBoolean() sealChecked!: boolean;
  @IsBoolean() visualInspectionPassed!: boolean;
  @IsBoolean() repeatabilityPassed!: boolean;
  @IsBoolean() eccentricLoadingPassed!: boolean;
  @IsBoolean() discriminationPassed!: boolean;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-90) @Max(90) gpsLatitude?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-180) @Max(180) gpsLongitude?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) gpsAccuracyMeters?: number;
  @IsOptional() @IsISO8601() gpsCapturedAt?: string;
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => MeasurementDto)
  measurements!: MeasurementDto[];
}

export class OfflineSyncDto extends CompleteInspectionDto {
  @IsString() @IsNotEmpty() @MaxLength(160) idempotencyKey!: string;
  @Type(() => Number) @IsInt() @Min(1) expectedVersion!: number;
  @IsString() @IsNotEmpty() @MaxLength(160) localDraftId!: string;
}

export class InspectionEvidenceMetadataDto {
  @IsIn(evidenceKinds) kind!: EvidenceKind;
  @IsOptional() @IsISO8601() capturedAt?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-90) @Max(90) capturedLatitude?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-180) @Max(180) capturedLongitude?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) capturedAccuracyMeters?: number;
  @IsOptional() @IsString() @MaxLength(160) idempotencyKey?: string;
}

export class RevokeCertificateDto {
  @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}
