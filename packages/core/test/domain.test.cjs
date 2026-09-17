const assert = require("node:assert/strict");
const {
  canTransition,
  evaluateInspection,
  canonicalCertificatePayload,
  canonicalJson,
  sha256Canonical,
  addUtcMonths,
  isSafeBase64Payload,
  isAllowedDocumentMimeType,
  deriveNawiRuleProfile,
  validateNawiInstrument,
  nawiVerificationMpeGrams
} = require("../dist/index.js");

const baseRegulatoryProfile = {
  code: "LMGR2011_NAWI",
  version: "2026.09.08",
  name: "NAWI · Legal Metrology General Rules",
  instrumentType: "NON_AUTOMATIC_WEIGHING_INSTRUMENT",
  authority: "Legal Metrology (General) Rules, 2011 — source-derived Phoenix profile",
  effectiveFrom: "2026-09-08T00:00:00.000Z",
  legalStatus: "SOURCE_DERIVED_PROFILE",
  sourceReference: "Seventh Schedule · Heading A · Table 17 · Table 20",
  sourceUrl: "https://consumeraffairs.gov.in/pages/legal-metrology-act",
  schedule: "Seventh Schedule",
  heading: "Heading A",
  disclaimer: "Source-derived prototype rule profile; physical statutory verification remains with authorized Legal Metrology personnel.",
  validityMonths: 12,
  dynamicPoints: true,
  template: [],
  points: []
};

const nawi30kg = {
  type: "NON_AUTOMATIC_WEIGHING_INSTRUMENT",
  capacityValue: 30,
  capacityUnit: "kg",
  minimumCapacityValue: 0.2,
  verificationScaleInterval: 0.01,
  scaleInterval: 0.01,
  accuracyClass: "III"
};

assert.equal(canTransition("DRAFT", "SUBMITTED"), true);
assert.equal(canTransition("DRAFT", "CERTIFIED"), false);
assert.equal(canTransition("SUBMITTED", "UNDER_REVIEW"), true);
assert.equal(canTransition("UNDER_REVIEW", "RETURNED_FOR_CORRECTION"), true);
assert.equal(canTransition("UNDER_REVIEW", "READY_TO_SCHEDULE"), true);
assert.equal(canTransition("RETURNED_FOR_CORRECTION", "SUBMITTED"), true);
assert.equal(canTransition("READY_TO_SCHEDULE", "SCHEDULED"), true);
assert.equal(canTransition("INSPECTION_COMPLETED", "PASSED"), true);
assert.equal(canTransition("INSPECTION_COMPLETED", "INSPECTION_FAILED"), true);
assert.equal(canTransition("INSPECTION_FAILED", "READY_TO_SCHEDULE"), true);
assert.equal(canTransition("PASSED", "CERTIFICATE_PENDING"), true);
assert.equal(canTransition("CERTIFICATE_PENDING", "CERTIFIED"), true);
assert.equal(canTransition("CERTIFIED", "EXPIRED"), true);

const validation = validateNawiInstrument({
  capacityValue: 30,
  capacityUnit: "kg",
  minimumCapacityValue: 0.2,
  verificationScaleInterval: 0.01,
  scaleInterval: 0.01,
  accuracyClass: "III"
});
assert.equal(validation.accuracyClass, "III");
assert.equal(validation.verificationIntervals, 3000);
assert.equal(validation.eGrams, 10);
assert.equal(validation.minimumCapacityRequiredKg, 0.2);

const derived = deriveNawiRuleProfile(baseRegulatoryProfile, nawi30kg);
assert.deepEqual(derived.points.map((p) => p.nominalValueKg), [0.2, 5, 5.01, 20, 20.01, 30]);
assert.deepEqual(derived.points.map((p) => p.allowedErrorGrams), [5, 5, 10, 10, 15, 15]);
assert.equal(nawiVerificationMpeGrams("III", 5, 0.01), 5);
assert.equal(nawiVerificationMpeGrams("III", 5.01, 0.01), 10);
assert.equal(nawiVerificationMpeGrams("III", 20, 0.01), 10);
assert.equal(nawiVerificationMpeGrams("III", 20.01, 0.01), 15);

const nominalMeasurements = derived.points.map((point) => ({ nominalValueKg: point.nominalValueKg, observedValueKg: point.nominalValueKg }));
const allChecks = {
  serialMatched: true,
  sealChecked: true,
  visualInspectionPassed: true,
  repeatabilityPassed: true,
  eccentricLoadingPassed: true,
  discriminationPassed: true
};
const pass = evaluateInspection(derived, allChecks, nominalMeasurements);
assert.equal(pass.overallPass, true);
assert.equal(pass.measurements.every((m) => m.passed), true);

const withinMpe = nominalMeasurements.map((m) => ({ ...m }));
withinMpe[2].observedValueKg = 5.019; // +9 g against ±10 g at 5.01 kg.
assert.equal(evaluateInspection(derived, allChecks, withinMpe).overallPass, true);

const overMpe = nominalMeasurements.map((m) => ({ ...m }));
overMpe[2].observedValueKg = 5.021; // +11 g against ±10 g.
const failedMeasurement = evaluateInspection(derived, allChecks, overMpe);
assert.equal(failedMeasurement.overallPass, false);
assert.equal(failedMeasurement.measurements[2].passed, false);
assert.equal(evaluateInspection(derived, { ...allChecks, repeatabilityPassed: false }, nominalMeasurements).overallPass, false);
assert.throws(() => evaluateInspection(derived, allChecks, nominalMeasurements.slice(0, -1)), /Required measurement points are missing/);
assert.throws(() => evaluateInspection(derived, allChecks, [...nominalMeasurements, nominalMeasurements[0]]), /Duplicate nominal/);
assert.throws(() => evaluateInspection(derived, allChecks, [{ nominalValueKg: 1, observedValueKg: 1 }, ...nominalMeasurements]), /not in rule profile/);
assert.throws(() => validateNawiInstrument({ capacityValue: 30, capacityUnit: "kg", minimumCapacityValue: 0.01, verificationScaleInterval: 0.01, scaleInterval: 0.01, accuracyClass: "III" }), /minimum capacity/);
assert.throws(() => validateNawiInstrument({ capacityValue: 30, capacityUnit: "kg", minimumCapacityValue: 0.2, verificationScaleInterval: 0.003, scaleInterval: 0.003, accuracyClass: "III" }), /1, 2, or 5/);

const snapshot = {
  certificateNumber: "PHX-VC-2026-TEST",
  applicationId: "VER-TEST",
  verificationType: "INITIAL",
  inspectionId: "INSP-TEST",
  instrumentId: "INST-TEST",
  instrumentSerial: "SER-001",
  instrumentManufacturer: "Maker",
  instrumentModel: "M1",
  instrumentCategory: "NON_AUTOMATIC_WEIGHING_INSTRUMENT",
  establishmentName: "Test Store",
  organizationName: "Test Organization",
  jurisdiction: "Hyderabad Legal Metrology Jurisdiction",
  ruleProfileCode: "LMGR2011_NAWI",
  ruleProfileVersion: "2026.09.08",
  ruleAuthority: baseRegulatoryProfile.authority,
  ruleSourceReference: baseRegulatoryProfile.sourceReference,
  ruleLegalStatus: baseRegulatoryProfile.legalStatus,
  verificationResult: "PASS",
  issuingAuthority: "Legal Metrology Office",
  issuingUser: "Authorized issuer",
  issuedAt: "2026-09-08T00:00:00.000Z",
  validUntil: "2027-09-08T00:00:00.000Z"
};
assert.equal(canonicalCertificatePayload(snapshot), canonicalJson(snapshot));
assert.equal(canonicalCertificatePayload({ ...snapshot, organizationName: "Changed" }) === canonicalCertificatePayload(snapshot), false);
assert.equal(sha256Canonical(snapshot).length, 64);
assert.equal(sha256Canonical({ b: 2, a: 1 }), sha256Canonical({ a: 1, b: 2 }));

assert.equal(addUtcMonths("2026-01-15T00:00:00.000Z", 12), "2027-01-15T00:00:00.000Z");
assert.equal(addUtcMonths("2026-01-31T00:00:00.000Z", 1), "2026-02-28T00:00:00.000Z");
assert.equal(addUtcMonths("2028-01-31T00:00:00.000Z", 1), "2028-02-29T00:00:00.000Z");
assert.throws(() => addUtcMonths("bad-date", 1), /Invalid ISO date/);
const payload = Buffer.from("phoenix-document").toString("base64");
assert.equal(isSafeBase64Payload(payload, 1024).bytes, Buffer.byteLength("phoenix-document"));
assert.throws(() => isSafeBase64Payload("not base64!", 1024), /valid base64/);
assert.equal(isAllowedDocumentMimeType("application/pdf"), true);
assert.equal(isAllowedDocumentMimeType(" IMAGE/PNG "), true);
assert.equal(isAllowedDocumentMimeType("text/html"), false);
console.log("Phoenix domain tests passed: source-derived NAWI Table 17/Table 20 resolution, complete measurement enforcement, workflow, certificate canonicalization, and payload validation.");
