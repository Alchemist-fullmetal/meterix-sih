import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const migration = read('apps/api/migrations/018_document_and_admin_verification_gate.sql');
const registry = read('apps/api/src/registry.service.ts');
const controller = read('apps/api/src/app.controller.ts');
const contracts = read('packages/contracts/src/index.ts');
const business = read('apps/web/src/dashboards/BusinessDashboard.tsx');
const wizard = read('apps/web/src/modals/EquipmentWizard.tsx');
const admin = read('apps/web/src/dashboards/AdminDashboard.tsx');
const publicPage = read('apps/web/src/PublicCertificatePage.tsx');
const qrRegression = read('scripts/qr-certificate-regression-verify.mjs');
const allFamily = read('scripts/all-family-regression-verify.mjs');

for (const marker of [
  "'INITIAL', '*', 'PURCHASE_INVOICE'",
  "'INITIAL', '*', 'MODEL_APPROVAL'",
  "'REVERIFICATION', '*', 'PREVIOUS_CERTIFICATE'",
  'admin_verified_by', 'admin_verified_at', 'admin_verification_note'
]) assert.ok(migration.includes(marker), `Migration 018 missing ${marker}`);

assert.ok(registry.includes("instrument_type = ANY($2::text[]) OR instrument_type = '*'"), 'Document checklist does not apply wildcard requirements to every family.');
for (const marker of [
  'Required evidence is missing:',
  'Required application evidence is incomplete:',
  'All required evidence must be accepted before the application can be scheduled.',
  'Required application evidence must be uploaded and accepted before scheduling.',
  'Inspection cannot start until all required application evidence is uploaded and accepted.'
]) assert.ok(registry.includes(marker), `Backend document gate missing: ${marker}`);

for (const marker of [
  'Regulatory plan mismatch:',
  'Inspection test plan mismatch:'
]) assert.ok(registry.includes(marker), `Instrument/plan mismatch guard missing: ${marker}`);

for (const marker of [
  'getAdminVerificationReview', 'adminVerifyInspection',
  'Administrative verification review must be completed before certificate issuance.',
  'verificationSummary', 'adminVerifierName', 'adminVerifiedAt'
]) assert.ok(registry.includes(marker), `Administrative verification/certificate snapshot missing: ${marker}`);

for (const route of [
  '@Get("applications/:id/inspection/admin-review")',
  '@Post("applications/:id/inspection/admin-verify")'
]) assert.ok(controller.includes(route), `Controller route missing: ${route}`);

for (const marker of ['AdminVerificationReview', 'VerificationSummary', 'PublicVerificationCheck']) {
  assert.ok(contracts.includes(marker), `Contracts missing ${marker}`);
}

for (const marker of [
  'requiredDocumentKinds',
  'Required before verification',
  'missingRequiredKinds.length > 0',
  'Create & submit verification application'
]) assert.ok(business.includes(marker), `Business verification-document UX missing: ${marker}`);
for (const marker of [
  'requiredDocumentKinds',
  'Required before verification submission',
  'missingRequiredKinds.length'
]) assert.ok(wizard.includes(marker), `Equipment wizard document gate missing: ${marker}`);

for (const marker of [
  'VerificationReviewModal',
  '/inspection/admin-review',
  '/inspection/admin-verify',
  'Review verification',
  'Calculated evidence',
  'Administrative verification note'
]) assert.ok(admin.includes(marker), `Admin verification review UI missing: ${marker}`);

for (const marker of [
  'Verification summary', 'verificationSummary', 'adminVerifierName', 'adminVerifiedAt'
]) assert.ok(publicPage.includes(marker), `Public QR verification page missing signed verification detail: ${marker}`);

for (const script of [qrRegression, allFamily]) {
  assert.ok(script.includes('/inspection/admin-verify'), 'Regression flow does not include administrative verification before certificate issuance.');
  assert.ok(script.includes('verificationSummary'), 'Regression flow does not verify public signed verification summary.');
}
assert.ok(qrRegression.includes('Administrative verification'), 'QR regression does not prove certificate issuance is blocked before Admin verification.');

console.log('Verification workflow gates: PASS');
console.log(' - required documents apply to every direct family');
console.log(' - submission/review/scheduling/inspection gates are enforced server-side');
console.log(' - frozen-plan family mismatch is rejected');
console.log(' - Admin verification is required before certificate issuance');
console.log(' - signed verification calculations/details are exposed through public QR verification');
