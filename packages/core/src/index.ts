import { createHash } from "node:crypto";
import type {
  ApplicationStatus,
  CertificateSnapshot,
  InspectionMeasurement,
  Instrument,
  RuleProfile
} from "@phoenix/contracts";

export const allowedTransitions: Readonly<Record<ApplicationStatus, readonly ApplicationStatus[]>> = {
  DRAFT: ["SUBMITTED", "WITHDRAWN"],
  SUBMITTED: ["UNDER_REVIEW", "WITHDRAWN"],
  UNDER_REVIEW: ["RETURNED_FOR_CORRECTION", "READY_TO_SCHEDULE"],
  RETURNED_FOR_CORRECTION: ["SUBMITTED", "WITHDRAWN"],
  READY_TO_SCHEDULE: ["SCHEDULED", "RETURNED_FOR_CORRECTION"],
  SCHEDULED: ["ASSIGNED", "READY_TO_SCHEDULE"],
  ASSIGNED: ["INSPECTION_IN_PROGRESS", "SCHEDULED"],
  INSPECTION_IN_PROGRESS: ["INSPECTION_COMPLETED"],
  INSPECTION_COMPLETED: ["PASSED", "INSPECTION_FAILED"],
  PASSED: ["CERTIFICATE_PENDING"],
  INSPECTION_FAILED: ["READY_TO_SCHEDULE"],
  CERTIFICATE_PENDING: ["CERTIFIED"],
  CERTIFIED: ["EXPIRED"],
  WITHDRAWN: [],
  EXPIRED: ["DRAFT"]
};

export function canTransition(from: ApplicationStatus, to: ApplicationStatus): boolean {
  return allowedTransitions[from].includes(to);
}

export interface RawMeasurement {
  nominalValueKg: number;
  observedValueKg: number;
}

export interface InspectionChecks {
  serialMatched: boolean;
  sealChecked: boolean;
  visualInspectionPassed: boolean;
  repeatabilityPassed?: boolean;
  eccentricLoadingPassed?: boolean;
  discriminationPassed?: boolean;
}

export interface InspectionEvaluation {
  measurements: InspectionMeasurement[];
  overallPass: boolean;
}

function measurementKey(value: number): string {
  return Number(value.toFixed(9)).toString();
}

export function evaluateInspection(profile: RuleProfile, checks: InspectionChecks, measurements: RawMeasurement[]): InspectionEvaluation {
  if (profile.points.length === 0) throw new Error(`Rule profile ${profile.code}@${profile.version} has no executable measurement points.`);
  if (measurements.length === 0) throw new Error("At least one measurement is required.");

  const pointMap = new Map<string, number>(profile.points.map((point) => [measurementKey(point.nominalValueKg), point.allowedErrorGrams]));
  const seen = new Set<string>();
  const evaluated = measurements.map((measurement) => {
    if (!Number.isFinite(measurement.nominalValueKg) || measurement.nominalValueKg <= 0) {
      throw new Error("Nominal values must be positive numbers.");
    }
    if (!Number.isFinite(measurement.observedValueKg) || measurement.observedValueKg < 0) {
      throw new Error("Observed values must be non-negative numbers.");
    }
    const key = measurementKey(measurement.nominalValueKg);
    if (seen.has(key)) throw new Error(`Duplicate nominal test point: ${measurement.nominalValueKg} kg.`);
    seen.add(key);
    const allowedErrorGrams = pointMap.get(key);
    if (allowedErrorGrams === undefined) {
      throw new Error(`Nominal value ${measurement.nominalValueKg} kg is not in rule profile ${profile.code}@${profile.version}.`);
    }
    if (!Number.isFinite(allowedErrorGrams) || allowedErrorGrams < 0) {
      throw new Error(`Rule profile ${profile.code}@${profile.version} contains an invalid tolerance for ${measurement.nominalValueKg} kg.`);
    }
    const signedErrorGrams = (measurement.observedValueKg - measurement.nominalValueKg) * 1000;
    return {
      nominalValueKg: measurement.nominalValueKg,
      observedValueKg: measurement.observedValueKg,
      errorGrams: signedErrorGrams,
      allowedErrorGrams,
      passed: Math.abs(signedErrorGrams) <= allowedErrorGrams + 1e-9
    } satisfies InspectionMeasurement;
  });

  const missing = profile.points.filter((point) => !seen.has(measurementKey(point.nominalValueKg)));
  if (missing.length) {
    throw new Error(`Required measurement points are missing: ${missing.map((point) => `${point.nominalValueKg} kg`).join(", ")}.`);
  }

  const requiredPhysicalChecksPass =
    checks.serialMatched &&
    checks.sealChecked &&
    checks.visualInspectionPassed &&
    (checks.repeatabilityPassed ?? true) &&
    (checks.eccentricLoadingPassed ?? true) &&
    (checks.discriminationPassed ?? true);

  return { measurements: evaluated, overallPass: requiredPhysicalChecksPass && evaluated.every((measurement) => measurement.passed) };
}

export type NawiAccuracyClass = "I" | "II" | "III" | "IV";

export interface NawiValidationInput {
  capacityValue: number;
  capacityUnit: string;
  minimumCapacityValue: number;
  verificationScaleInterval: number;
  scaleInterval: number;
  accuracyClass: string;
}

export interface NawiValidationResult {
  accuracyClass: NawiAccuracyClass;
  maxKg: number;
  minKg: number;
  eKg: number;
  eGrams: number;
  dKg: number;
  verificationIntervals: number;
  minimumCapacityRequiredKg: number;
}

const unitToKg: Readonly<Record<string, number>> = { kg: 1, g: 0.001, t: 1000 };

export function normalizeNawiAccuracyClass(value: string): NawiAccuracyClass {
  const normalized = value.trim().toUpperCase().replace(/^CLASS\s+/, "").replace("IIII", "IV");
  if (!["I", "II", "III", "IV"].includes(normalized)) throw new Error("NAWI accuracy class must be I, II, III, or IV.");
  return normalized as NawiAccuracyClass;
}

function is125Interval(valueGrams: number): boolean {
  if (!Number.isFinite(valueGrams) || valueGrams <= 0) return false;
  const exponent = Math.floor(Math.log10(valueGrams));
  const mantissa = valueGrams / 10 ** exponent;
  return [1, 2, 5].some((candidate) => Math.abs(mantissa - candidate) < 1e-8);
}

export function validateNawiInstrument(input: NawiValidationInput): NawiValidationResult {
  const unit = input.capacityUnit.trim().toLowerCase();
  const multiplier = unitToKg[unit];
  if (!multiplier) throw new Error("NAWI capacity unit must be g, kg, or t.");
  for (const [label, value] of [
    ["maximum capacity", input.capacityValue],
    ["minimum capacity", input.minimumCapacityValue],
    ["verification scale interval", input.verificationScaleInterval],
    ["scale interval", input.scaleInterval]
  ] as const) {
    if (!Number.isFinite(value) || value <= 0) throw new Error(`NAWI ${label} must be a positive number.`);
  }

  const accuracyClass = normalizeNawiAccuracyClass(input.accuracyClass);
  const maxKg = input.capacityValue * multiplier;
  const minKg = input.minimumCapacityValue * multiplier;
  const eKg = input.verificationScaleInterval * multiplier;
  const dKg = input.scaleInterval * multiplier;
  const eGrams = eKg * 1000;
  if (minKg > maxKg) throw new Error("NAWI minimum capacity cannot exceed maximum capacity.");
  if (dKg > eKg * 10 + 1e-12) throw new Error("NAWI scale interval (d) is not compatible with the configured verification interval (e).");
  if (!is125Interval(eGrams)) throw new Error("NAWI verification scale interval (e) must follow the 1, 2, or 5 × 10^k series.");

  const n = maxKg / eKg;
  const approximatelyInteger = Math.abs(n - Math.round(n)) < 1e-7;
  if (!approximatelyInteger) throw new Error("NAWI maximum capacity divided by verification scale interval (Max/e) must be an integer number of verification intervals.");
  const verificationIntervals = Math.round(n);

  let nMin: number;
  let nMax = Number.POSITIVE_INFINITY;
  let minMultiple: number;
  if (accuracyClass === "I") {
    if (eGrams < 0.001 - 1e-12) throw new Error("Class I NAWI requires e ≥ 0.001 g under Table 17.");
    nMin = 50000; minMultiple = 100;
  } else if (accuracyClass === "II") {
    nMax = 100000;
    if (eGrams >= 0.001 - 1e-12 && eGrams <= 0.05 + 1e-12) { nMin = 100; minMultiple = 20; }
    else if (eGrams >= 0.1 - 1e-12) { nMin = 5000; minMultiple = 50; }
    else throw new Error("Class II NAWI e does not fall in a Table 17 verification-interval band.");
  } else if (accuracyClass === "III") {
    nMax = 10000;
    if (eGrams >= 0.1 - 1e-12 && eGrams <= 2 + 1e-12) { nMin = 100; minMultiple = 20; }
    else if (eGrams >= 5 - 1e-12) { nMin = 500; minMultiple = 20; }
    else throw new Error("Class III NAWI e does not fall in a Table 17 verification-interval band.");
  } else {
    nMax = 1000;
    if (eGrams < 5 - 1e-12) throw new Error("Class IV NAWI requires e ≥ 5 g under Table 17.");
    nMin = 100; minMultiple = 10;
  }

  if (verificationIntervals < nMin || verificationIntervals > nMax) {
    throw new Error(`NAWI Max/e = ${verificationIntervals} is outside the Table 17 range for Class ${accuracyClass}.`);
  }
  const minimumCapacityRequiredKg = minMultiple * eKg;
  if (minKg + 1e-12 < minimumCapacityRequiredKg) {
    throw new Error(`NAWI minimum capacity must be at least ${Number((minimumCapacityRequiredKg / multiplier).toPrecision(12))} ${unit} for Class ${accuracyClass} under Table 17.`);
  }

  return { accuracyClass, maxKg, minKg, eKg, eGrams, dKg, verificationIntervals, minimumCapacityRequiredKg };
}

export function nawiVerificationMpeGrams(accuracyClass: NawiAccuracyClass, loadKg: number, eKg: number): number {
  if (!Number.isFinite(loadKg) || loadKg < 0 || !Number.isFinite(eKg) || eKg <= 0) throw new Error("Invalid NAWI MPE input.");
  const intervals = loadKg / eKg;
  let multiplier: number;
  if (accuracyClass === "I") multiplier = intervals <= 50000 ? 0.5 : intervals <= 200000 ? 1 : 1.5;
  else if (accuracyClass === "II") multiplier = intervals <= 5000 ? 0.5 : intervals <= 20000 ? 1 : 1.5;
  else if (accuracyClass === "III") multiplier = intervals <= 500 ? 0.5 : intervals <= 2000 ? 1 : 1.5;
  else multiplier = intervals <= 50 ? 0.5 : intervals <= 200 ? 1 : 1.5;
  return multiplier * eKg * 1000;
}

function nawiThresholds(accuracyClass: NawiAccuracyClass): readonly [number, number] {
  if (accuracyClass === "I") return [50000, 200000];
  if (accuracyClass === "II") return [5000, 20000];
  if (accuracyClass === "III") return [500, 2000];
  return [50, 200];
}

export function deriveNawiRuleProfile(base: RuleProfile, instrument: Pick<Instrument, "type" | "capacityValue" | "capacityUnit" | "minimumCapacityValue" | "verificationScaleInterval" | "scaleInterval" | "accuracyClass">): RuleProfile {
  if (instrument.type !== "NON_AUTOMATIC_WEIGHING_INSTRUMENT") throw new Error("The NAWI rule pack can only be applied to a non-automatic weighing instrument.");
  const validated = validateNawiInstrument({
    capacityValue: Number(instrument.capacityValue),
    capacityUnit: instrument.capacityUnit ?? "",
    minimumCapacityValue: Number(instrument.minimumCapacityValue),
    verificationScaleInterval: Number(instrument.verificationScaleInterval),
    scaleInterval: Number(instrument.scaleInterval),
    accuracyClass: instrument.accuracyClass ?? ""
  });

  const [firstBand, secondBand] = nawiThresholds(validated.accuracyClass);
  const candidateIntervals = [
    validated.minKg / validated.eKg,
    firstBand,
    firstBand + 1,
    secondBand,
    secondBand + 1,
    validated.verificationIntervals
  ];
  const uniqueIntervals = Array.from(new Set(candidateIntervals.map((value) => Math.round(value))))
    .filter((value) => value >= Math.ceil(validated.minKg / validated.eKg - 1e-9) && value <= validated.verificationIntervals)
    .sort((a, b) => a - b);
  const points = uniqueIntervals.map((intervals, index) => {
    const nominalValueKg = Number((intervals * validated.eKg).toPrecision(12));
    return {
      code: `MPE-${String(index + 1).padStart(2, "0")}`,
      label: `${nominalValueKg} kg MPE boundary point`,
      nominalValueKg,
      allowedErrorGrams: nawiVerificationMpeGrams(validated.accuracyClass, nominalValueKg, validated.eKg)
    };
  });

  return {
    ...base,
    name: `${base.name} · Class ${validated.accuracyClass} · Max ${validated.maxKg} kg`,
    dynamicPoints: true,
    template: [
      { code: "IDENTITY", label: "Identity and markings", kind: "CHECKLIST", required: true },
      { code: "SEAL", label: "Seal / stamping condition", kind: "CHECKLIST", required: true },
      { code: "VISUAL", label: "Visual inspection", kind: "CHECKLIST", required: true },
      { code: "REPEATABILITY", label: "Repeatability", kind: "CHECKLIST", required: true },
      { code: "ECCENTRIC", label: "Eccentric loading", kind: "CHECKLIST", required: true },
      { code: "DISCRIMINATION", label: "Discrimination / sensitivity", kind: "CHECKLIST", required: true },
      { code: "ACCURACY", label: "Table 20 verification MPE boundary evaluation", kind: "MEASUREMENT", required: true, points }
    ],
    points: points.map(({ nominalValueKg, allowedErrorGrams }) => ({ nominalValueKg, allowedErrorGrams }))
  };
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => item === undefined ? "null" : canonicalJson(item)).join(",")}]`;
  const object = value as Record<string, unknown>;
  const keys = Object.keys(object).filter((key) => object[key] !== undefined).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(object[key])}`).join(",")}}`;
}

export function sha256Canonical(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

export function canonicalCertificatePayload(snapshot: CertificateSnapshot): string {
  return canonicalJson(snapshot);
}

export function addUtcMonths(isoDate: string, months: number): string {
  if (!Number.isInteger(months) || months <= 0) throw new Error("Validity months must be a positive integer.");
  const source = new Date(isoDate);
  if (Number.isNaN(source.getTime())) throw new Error("Invalid ISO date.");
  const originalDay = source.getUTCDate();
  const target = new Date(source.getTime());
  target.setUTCDate(1);
  target.setUTCMonth(target.getUTCMonth() + months);
  const lastDayOfTargetMonth = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(originalDay, lastDayOfTargetMonth));
  return target.toISOString();
}

export function isSafeBase64Payload(value: string, maxBytes: number): { bytes: number; normalized: string } {
  if (!Number.isInteger(maxBytes) || maxBytes <= 0) throw new Error("Maximum payload size must be a positive integer.");
  const normalized = value.replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, "");
  if (!normalized || normalized.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
    throw new Error("Document content is not valid base64.");
  }
  const padding = normalized.endsWith("==") ? 2 : normalized.endsWith("=") ? 1 : 0;
  const bytes = (normalized.length * 3) / 4 - padding;
  if (bytes <= 0) throw new Error("Document cannot be empty.");
  if (bytes > maxBytes) throw new Error(`Document exceeds the ${Math.round(maxBytes / 1024 / 1024)} MB limit.`);
  return { bytes, normalized };
}

export const allowedDocumentMimeTypes = ["application/pdf", "image/jpeg", "image/png", "text/plain"] as const;

export function isAllowedDocumentMimeType(mimeType: string): boolean {
  return (allowedDocumentMimeTypes as readonly string[]).includes(mimeType.trim().toLowerCase());
}
