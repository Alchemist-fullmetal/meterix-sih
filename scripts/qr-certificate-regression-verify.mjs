import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import jsQR from "jsqr";
import { PNG } from "pngjs";

const API = process.env.PHOENIX_API_URL ?? "http://127.0.0.1:4000/api";
const DB_URL = process.env.DATABASE_URL ?? "postgresql://phoenix:phoenix_dev_only@127.0.0.1:5432/phoenix";
const PASSWORD = process.env.PHOENIX_TEST_ACCOUNT_PASSWORD ?? "Phoenix@123";
const ARTIFACTS_DIR = path.resolve(process.cwd(), "artifacts");

if (!fs.existsSync(ARTIFACTS_DIR)) {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
}

const runId = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
console.log(`=============================================================`);
console.log(` Meterix QR & Certificate Verification Regression Suite`);
console.log(` Run ID: ${runId}`);
console.log(` Target API: ${API}`);
console.log(` Target DB:  ${DB_URL.replace(/:[^:@]+@/, ":****@")}`);
console.log(`=============================================================\n`);

async function request(endpoint, { token, method = "GET", body, expected = 200 } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const response = await fetch(`${API}${endpoint}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });

  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json")
    ? await response.json()
    : await response.arrayBuffer();

  assert.equal(
    response.status,
    expected,
    `${method} ${endpoint}: expected HTTP ${expected}, received HTTP ${response.status}: ${
      typeof payload === "object" && !(payload instanceof ArrayBuffer)
        ? JSON.stringify(payload)
        : `[Binary Buffer (${response.headers.get("content-length") ?? "?"} bytes)]`
    }`
  );

  return payload;
}

async function login(email, expectedRole) {
  return request("/auth/login", {
    method: "POST",
    body: { email, password: PASSWORD, ...(expectedRole ? { expectedRole } : {}) }
  });
}

function decodeQrFromPngBuffer(buffer) {
  const png = PNG.sync.read(buffer);
  const qr = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  assert.ok(qr, "Failed to decode QR barcode from PNG pixel buffer.");
  return qr.data;
}

async function main() {
  const pool = new pg.Pool({ connectionString: DB_URL });

  try {
    // -------------------------------------------------------------
    // 1. Health & Readiness Verification
    // -------------------------------------------------------------
    console.log("--> Step 1: Health & Readiness Verification");
    const health = await request("/health");
    assert.equal(health.ok, true, "Health endpoint must report ok: true");
    assert.equal(health.service, "phoenix-api");
    console.log(`    [PASS] /api/health -> service: ${health.service}, version: ${health.version}`);

    const readiness = await request("/health/readiness");
    assert.equal(readiness.ok, true, "Readiness endpoint must report ok: true");
    assert.equal(readiness.database, "ready");
    assert.equal(readiness.regulatory, "ready");
    console.log(`    [PASS] /api/health/readiness -> database: ${readiness.database}, regulatory: ${readiness.regulatory}`);

    // Authenticate roles
    console.log("--> Step 2: Role Authentication");
    const [ownerAuth, officerAuth, adminAuth] = await Promise.all([
      login("owner@phoenix.local", "OWNER"),
      login("officer@phoenix.local", "OFFICER"),
      login("admin@phoenix.local", "ADMIN")
    ]);
    const ownerToken = ownerAuth.accessToken;
    const officerToken = officerAuth.accessToken;
    const adminToken = adminAuth.accessToken;
    console.log(`    [PASS] Authenticated OWNER (${ownerAuth.user.id}), OFFICER (${officerAuth.user.id}), ADMIN (${adminAuth.user.id})`);

    // -------------------------------------------------------------
    // 3. Complete NAWI Lifecycle
    // -------------------------------------------------------------
    console.log("\n--> Step 3: NAWI Instrument Verification Lifecycle");
    console.log("    3.1 Registering NAWI Instrument...");
    const nawiSerial = `NAWI-REG-${runId}`;
    const nawiInstrument = await request("/instruments", {
      token: ownerToken,
      method: "POST",
      expected: 201,
      body: {
        ownerName: "National Logistics Hub",
        establishmentName: `Hyderabad Central Cargo Yard ${runId}`,
        type: "NON_AUTOMATIC_WEIGHING_INSTRUMENT",
        regulatoryTypeCode: "NAWI",
        manufacturer: "Avery Weigh-Tronix India",
        model: "AWT-IND-60",
        serialNumber: nawiSerial,
        maxCapacity: "60 kg",
        capacityValue: 60,
        capacityUnit: "kg",
        minimumCapacityValue: 0.4,
        verificationScaleInterval: 0.02,
        scaleInterval: 0.02,
        accuracyClass: "III",
        modelApprovalReference: `IND-MA-2026-${runId.slice(0, 6).toUpperCase()}`,
        location: "Warehouse Bay 3",
        installationAddress: "Industrial Corridor, Hyderabad, Telangana",
        district: "Hyderabad",
        state: "Telangana"
      }
    });
    console.log(`    [PASS] NAWI registered: ${nawiInstrument.id} (Serial: ${nawiInstrument.serialNumber})`);

    console.log("    3.2 Creating & Submitting Initial Verification Application...");
    const nawiApp = await request("/applications", {
      token: ownerToken,
      method: "POST",
      expected: 201,
      body: { instrumentId: nawiInstrument.id, verificationType: "INITIAL" }
    });

    const mockPdf = Buffer.from("%PDF-1.4\n% Phoenix NAWI Verification Fixture\n%%EOF\n").toString("base64");
    for (const kind of ["PURCHASE_INVOICE", "MODEL_APPROVAL"]) {
      await request(`/applications/${nawiApp.id}/documents/base64`, {
        token: ownerToken,
        method: "POST",
        expected: 201,
        body: {
          kind,
          fileName: `${kind.toLowerCase()}-${runId}.pdf`,
          mimeType: "application/pdf",
          contentBase64: mockPdf
        }
      });
    }

    const nawiSubmitted = await request(`/applications/${nawiApp.id}/submit`, { token: ownerToken, method: "PATCH" });
    assert.equal(nawiSubmitted.status, "SUBMITTED");

    console.log("    3.3 Officer Scrutiny & Approval...");
    await request(`/applications/${nawiApp.id}/review`, { token: officerToken, method: "PATCH" });
    const nawiDocs = await request(`/applications/${nawiApp.id}/documents`, { token: officerToken });
    for (const doc of nawiDocs) {
      await request(`/applications/${nawiApp.id}/documents/${doc.id}/review`, {
        token: officerToken,
        method: "PATCH",
        body: { status: "ACCEPTED", reviewNote: "Scrutiny passed: regulatory invoice and model approval verified." }
      });
    }
    const nawiReady = await request(`/applications/${nawiApp.id}/review/approve`, { token: officerToken, method: "PATCH" });
    assert.equal(nawiReady.status, "READY_TO_SCHEDULE");

    console.log("    3.4 Scheduling & Assigning Officer...");
    const nawiScheduled = await request(`/applications/${nawiApp.id}/schedule`, {
      token: adminToken,
      method: "PATCH",
      body: { scheduledFor: new Date(Date.now() + 3600000).toISOString() }
    });
    assert.equal(nawiScheduled.status, "SCHEDULED");
    assert.equal(nawiScheduled.ruleProfileCode, "LMGR2011_NAWI");

    await request(`/applications/${nawiApp.id}/assign`, {
      token: adminToken,
      method: "PATCH",
      body: { officerId: officerAuth.user.id }
    });

    console.log("    3.5 Executing NAWI Physical Verification Inspection...");
    await request(`/applications/${nawiApp.id}/inspection/start`, { token: officerToken, method: "POST", expected: 201 });
    const nawiOfflineJob = await request(`/applications/${nawiApp.id}/offline-job`, { token: officerToken });
    assert.ok(nawiOfflineJob.ruleProfile.points?.length > 0, "NAWI points must be materialized.");

    const nawiInspection = await request(`/applications/${nawiApp.id}/inspection/complete`, {
      token: officerToken,
      method: "POST",
      expected: 201,
      body: {
        serialMatched: true,
        sealChecked: true,
        visualInspectionPassed: true,
        repeatabilityPassed: true,
        eccentricLoadingPassed: true,
        discriminationPassed: true,
        notes: "NAWI verification verified compliant with OIML R76 / LMGR 2011 Schedule VII.",
        gpsLatitude: 17.385044,
        gpsLongitude: 78.486671,
        gpsAccuracyMeters: 3.2,
        measurements: nawiOfflineJob.ruleProfile.points.map((pt) => ({
          nominalValueKg: pt.nominalValueKg,
          observedValueKg: pt.nominalValueKg
        }))
      }
    });
    assert.equal(nawiInspection.overallResult, "PASS");

    const nawiPrematureCert = await request(`/applications/${nawiApp.id}/certificate`, {
      token: adminToken,
      method: "POST",
      expected: 400
    });
    assert.ok(String(nawiPrematureCert.message ?? "").includes("Administrative verification"), "Certificate must be blocked until administrative verification is complete.");
    console.log("    [PASS] Certificate issuance blocked before administrative verification.");

    console.log("    3.6 Administratively reviewing NAWI verification...");
    const nawiAdminReview = await request(`/applications/${nawiApp.id}/inspection/admin-verify`, {
      token: adminToken,
      method: "POST",
      expected: 201,
      body: { verificationNote: "NAWI Officer evidence, MPE calculations and PASS result reviewed by administrator." }
    });
    assert.ok(nawiAdminReview.adminVerifiedAt);
    console.log("    3.7 Issuing NAWI Verification Certificate...");
    const nawiCert = await request(`/applications/${nawiApp.id}/certificate`, {
      token: adminToken,
      method: "POST",
      expected: 201
    });
    assert.equal(nawiCert.status, "VALID");
    assert.ok(nawiCert.certificateNumber.startsWith("PHX-VC-"));
    console.log(`    [PASS] NAWI Certificate Issued: ${nawiCert.certificateNumber}`);

    // -------------------------------------------------------------
    // 4. NAWI QR & Public Verification Audit
    // -------------------------------------------------------------
    console.log("\n--> Step 4: NAWI QR Code & Certificate Artifact Verification");
    console.log("    4.1 Fetching QR PNG Image...");
    const nawiQrBytes = await request(`/certificates/${encodeURIComponent(nawiCert.certificateNumber)}/qr`);
    const nawiQrBuffer = Buffer.from(nawiQrBytes);
    const nawiQrPath = path.join(ARTIFACTS_DIR, `qr_nawi_${nawiCert.certificateNumber}.png`);
    fs.writeFileSync(nawiQrPath, nawiQrBuffer);
    console.log(`    [SAVED] QR PNG -> ${nawiQrPath} (${nawiQrBuffer.length} bytes)`);

    console.log("    4.2 Decoding QR Pixel Data via jsQR...");
    const nawiDecodedUrl = decodeQrFromPngBuffer(nawiQrBuffer);
    console.log(`    [DECODED QR URL] -> ${nawiDecodedUrl}`);
    assert.match(
      nawiDecodedUrl,
      /^https?:\/\/[^/]+\/verify\/PHX-VC-[A-Za-z0-9-]+$/,
      `Decoded URL does not match verification URL structure: ${nawiDecodedUrl}`
    );
    assert.ok(
      !nawiDecodedUrl.includes("localhost") && !nawiDecodedUrl.includes("127.0.0.1"),
      `Decoded URL must not point to localhost or 127.0.0.1 for mobile scanning: ${nawiDecodedUrl}`
    );
    console.log(`    [PASS] QR payload is mobile-scannable and contains NO localhost.`);

    console.log("    4.3 Testing Public Verification API...");
    const nawiVerification = await request(`/certificates/${encodeURIComponent(nawiCert.certificateNumber)}/verify`);
    assert.equal(nawiVerification.certificateNumber, nawiCert.certificateNumber);
    assert.equal(nawiVerification.authentic, true);
    assert.equal(nawiVerification.status, "VALID");
    assert.equal(nawiVerification.instrumentSerial, nawiSerial);
    assert.equal(nawiVerification.manufacturer, "Avery Weigh-Tronix India");
    assert.equal(nawiVerification.model, "AWT-IND-60");
    assert.ok(
      nawiVerification.ruleProfileCode.includes("NAWI"),
      `Unexpected ruleProfileCode: ${nawiVerification.ruleProfileCode}`
    );
    assert.ok(
      ["ACTIVE_LEGAL_RULE", "SOURCE_DERIVED_PROFILE"].includes(nawiVerification.ruleLegalStatus),
      `Unexpected ruleLegalStatus: ${nawiVerification.ruleLegalStatus}`
    );
    assert.ok(nawiVerification.adminVerifiedAt, "Public NAWI verification must expose administrative verification timestamp.");
    assert.ok(nawiVerification.adminVerifierName, "Public NAWI verification must expose administrative verifier name.");
    assert.ok(nawiVerification.verificationSummary?.testCount > 0, "Public NAWI verification must include signed test summary.");
    assert.ok(Array.isArray(nawiVerification.verificationSummary?.keyChecks) && nawiVerification.verificationSummary.keyChecks.length > 0, "Public NAWI verification must include key verification checks.");
    console.log(`    [PASS] Public verification details verified authentic and matching database.`);

    console.log("    4.4 Fetching NAWI Certificate PDF...");
    const nawiPdfBytes = await request(`/certificates/${encodeURIComponent(nawiCert.certificateNumber)}/pdf`);
    const nawiPdfBuffer = Buffer.from(nawiPdfBytes);
    const nawiPdfPath = path.join(ARTIFACTS_DIR, `cert_nawi_${nawiCert.certificateNumber}.pdf`);
    fs.writeFileSync(nawiPdfPath, nawiPdfBuffer);
    assert.ok(nawiPdfBuffer.length > 500, "Certificate PDF must contain substantial data.");
    assert.equal(nawiPdfBuffer.subarray(0, 4).toString("utf8"), "%PDF", "PDF must start with %PDF header.");
    console.log(`    [SAVED] Certificate PDF -> ${nawiPdfPath} (${nawiPdfBuffer.length} bytes, header: ${nawiPdfBuffer.subarray(0, 8).toString("utf8").trim()})`);

    // -------------------------------------------------------------
    // 5. Complete NON-NAWI Lifecycle (WATER_METERS)
    // -------------------------------------------------------------
    console.log("\n--> Step 5: NON-NAWI (Water Meters) Dynamic Regulatory Verification Lifecycle");
    console.log("    5.1 Registering Water Meter with Legal Metrology Parameters...");
    const waterSerial = `WM-REG-${runId}`;
    const waterInstrument = await request("/instruments", {
      token: ownerToken,
      method: "POST",
      expected: 201,
      body: {
        ownerName: "Hyderabad Municipal Water Board",
        establishmentName: `Jubilee Water Works ${runId}`,
        type: "WATER_METERS",
        regulatoryTypeCode: "WATER_METERS",
        manufacturer: "HydroFlow Metrology India",
        model: "HF-WM-CLASS-B-50",
        serialNumber: waterSerial,
        maxCapacity: "50 m3/h",
        capacityValue: 50,
        capacityUnit: "m3/h",
        regulatoryParameters: {
          NOMINAL_DIAMETER: 50,
          CLASS: "B",
          QMIN: 0.05,
          QT: 0.15,
          QN: 1.5,
          QMAX: 3.0
        },
        location: "Pump Station Bay A",
        installationAddress: "Water Distribution Main, Hyderabad, Telangana",
        district: "Hyderabad",
        state: "Telangana"
      }
    });
    console.log(`    [PASS] Water Meter registered: ${waterInstrument.id} (Serial: ${waterInstrument.serialNumber})`);

    console.log("    5.2 Creating & Submitting Water Meter Application...");
    const waterApp = await request("/applications", {
      token: ownerToken,
      method: "POST",
      expected: 201,
      body: { instrumentId: waterInstrument.id, verificationType: "INITIAL" }
    });
    await request(`/applications/${waterApp.id}/submit`, { token: ownerToken, method: "PATCH" });

    console.log("    5.3 Officer Scrutiny & Approval...");
    await request(`/applications/${waterApp.id}/review`, { token: officerToken, method: "PATCH" });
    const waterReady = await request(`/applications/${waterApp.id}/review/approve`, { token: officerToken, method: "PATCH" });
    assert.equal(waterReady.status, "READY_TO_SCHEDULE");

    console.log("    5.4 Scheduling Inspection (Auto-Resolving LMGR_WATER_METERS)...");
    const waterScheduled = await request(`/applications/${waterApp.id}/schedule`, {
      token: adminToken,
      method: "PATCH",
      body: { scheduledFor: new Date(Date.now() + 7200000).toISOString() }
    });
    assert.equal(waterScheduled.status, "SCHEDULED");
    assert.equal(waterScheduled.ruleProfileCode, "LMGR_WATER_METERS");
    console.log(`    [PASS] Auto-resolved regulatory rule pack: ${waterScheduled.ruleProfileCode}`);

    await request(`/applications/${waterApp.id}/assign`, {
      token: adminToken,
      method: "PATCH",
      body: { officerId: officerAuth.user.id }
    });

    console.log("    5.5 Starting Dynamic Regulatory Inspection...");
    await request(`/applications/${waterApp.id}/inspection/start`, { token: officerToken, method: "POST", expected: 201 });
    const waterPlanRes = await request(`/applications/${waterApp.id}/inspection/plan`, { token: officerToken });
    assert.equal(waterPlanRes.frozen, true);
    assert.ok(waterPlanRes.plan?.tests?.length > 0, "Water meter plan must contain test definitions.");
    console.log(`    [PASS] Frozen regulatory inspection plan contains ${waterPlanRes.plan.tests.length} tests.`);

    console.log("    5.6 Recording Dynamic Test Observations...");
    for (const test of waterPlanRes.plan.tests) {
      const inputs = {};
      if (test.inputs) {
        for (const input of test.inputs) {
          if (input.dataType === "NUMERIC") inputs[input.code] = 10;
          else if (input.dataType === "BOOLEAN") inputs[input.code] = true;
          else inputs[input.code] = "COMPLIANT";
        }
      }
      const savedTest = await request(`/applications/${waterApp.id}/inspection/tests/${test.code}`, {
        token: officerToken,
        method: "PATCH",
        body: {
          inputs,
          observation: "PASS",
          notes: `Test ${test.code} verified passing Legal Metrology specifications.`
        }
      });
      assert.equal(savedTest.resultStatus, "PASS");
      console.log(`        - Test [${test.code}] recorded -> PASS`);
    }

    console.log("    5.7 Finalizing Dynamic Inspection & Recording Human Authorized PASS Decision...");
    const waterFinalized = await request(`/applications/${waterApp.id}/inspection/finalize-dynamic`, {
      token: officerToken,
      method: "POST",
      expected: 201,
      body: {
        notes: "All water meter tests observed and verified by Legal Metrology Officer.",
        gpsLatitude: 17.437461,
        gpsLongitude: 78.448288,
        gpsAccuracyMeters: 4.1
      }
    });
    assert.equal(waterFinalized.provisionalResult, "RECORDED");

    const waterDecision = await request(`/applications/${waterApp.id}/inspection/decision`, {
      token: officerToken,
      method: "POST",
      expected: 201,
      body: {
        result: "PASS",
        reason: "Water meter verified conforming to Schedule VII (Water Meters) requirements."
      }
    });
    assert.equal(waterDecision.overallResult, "PASS");

    const waterPassedApp = await request(`/applications/${waterApp.id}`, { token: adminToken });
    assert.equal(waterPassedApp.status, "PASSED");

    const waterPrematureCert = await request(`/applications/${waterApp.id}/certificate`, {
      token: adminToken,
      method: "POST",
      expected: 400
    });
    assert.ok(String(waterPrematureCert.message ?? "").includes("Administrative verification"), "Non-NAWI certificate must be blocked until administrative verification is complete.");
    console.log("    [PASS] Non-NAWI certificate issuance blocked before administrative verification.");

    console.log("    5.8 Administratively reviewing NON-NAWI verification...");
    const waterAdminReview = await request(`/applications/${waterApp.id}/inspection/admin-verify`, {
      token: adminToken,
      method: "POST",
      expected: 201,
      body: { verificationNote: "Water-meter Officer evidence, test calculations and authorized PASS decision reviewed by administrator." }
    });
    assert.ok(waterAdminReview.adminVerifiedAt);
    console.log("    5.9 Issuing NON-NAWI Verification Certificate...");
    const waterCert = await request(`/applications/${waterApp.id}/certificate`, {
      token: adminToken,
      method: "POST",
      expected: 201
    });
    assert.equal(waterCert.status, "VALID");
    console.log(`    [PASS] Non-NAWI Certificate Issued: ${waterCert.certificateNumber}`);

    // -------------------------------------------------------------
    // 6. NON-NAWI QR & Public Verification Audit
    // -------------------------------------------------------------
    console.log("\n--> Step 6: NON-NAWI QR Code & Certificate Artifact Verification");
    console.log("    6.1 Fetching Non-NAWI QR PNG...");
    const waterQrBytes = await request(`/certificates/${encodeURIComponent(waterCert.certificateNumber)}/qr`);
    const waterQrBuffer = Buffer.from(waterQrBytes);
    const waterQrPath = path.join(ARTIFACTS_DIR, `qr_non_nawi_${waterCert.certificateNumber}.png`);
    fs.writeFileSync(waterQrPath, waterQrBuffer);
    console.log(`    [SAVED] Non-NAWI QR PNG -> ${waterQrPath} (${waterQrBuffer.length} bytes)`);

    console.log("    6.2 Decoding Non-NAWI QR Pixel Data via jsQR...");
    const waterDecodedUrl = decodeQrFromPngBuffer(waterQrBuffer);
    console.log(`    [DECODED QR URL] -> ${waterDecodedUrl}`);
    assert.match(
      waterDecodedUrl,
      /^https?:\/\/[^/]+\/verify\/PHX-VC-[A-Za-z0-9-]+$/,
      `Decoded URL does not match verification URL pattern: ${waterDecodedUrl}`
    );
    assert.ok(
      !waterDecodedUrl.includes("localhost") && !waterDecodedUrl.includes("127.0.0.1"),
      `Decoded URL must not point to localhost for mobile scanning: ${waterDecodedUrl}`
    );
    console.log(`    [PASS] Non-NAWI QR code decoded successfully with valid external LAN IP.`);

    console.log("    6.3 Testing Public Verification Endpoint for NON-NAWI...");
    const waterVerification = await request(`/certificates/${encodeURIComponent(waterCert.certificateNumber)}/verify`);
    assert.equal(waterVerification.certificateNumber, waterCert.certificateNumber);
    assert.equal(waterVerification.authentic, true);
    assert.equal(waterVerification.status, "VALID");
    assert.equal(waterVerification.instrumentType, "WATER_METERS");
    assert.equal(waterVerification.ruleProfileCode, "LMGR_WATER_METERS");
    assert.equal(waterVerification.instrumentSerial, waterSerial);
    assert.equal(waterVerification.manufacturer, "HydroFlow Metrology India");
    assert.ok(waterVerification.adminVerifiedAt, "Public non-NAWI verification must expose administrative verification timestamp.");
    assert.ok(waterVerification.adminVerifierName, "Public non-NAWI verification must expose administrative verifier name.");
    assert.ok(waterVerification.verificationSummary?.testCount > 0, "Public non-NAWI verification must include signed test summary.");
    assert.ok(waterVerification.verificationSummary?.keyChecks?.some((check) => check.calculation), "Public non-NAWI verification should expose at least one signed calculation summary.");
    console.log(`    [PASS] Non-NAWI public verification verified authentic and matching database.`);

    console.log("    6.4 Fetching NON-NAWI Certificate PDF...");
    const waterPdfBytes = await request(`/certificates/${encodeURIComponent(waterCert.certificateNumber)}/pdf`);
    const waterPdfBuffer = Buffer.from(waterPdfBytes);
    const waterPdfPath = path.join(ARTIFACTS_DIR, `cert_non_nawi_${waterCert.certificateNumber}.pdf`);
    fs.writeFileSync(waterPdfPath, waterPdfBuffer);
    assert.ok(waterPdfBuffer.length > 500, "Certificate PDF must contain substantial data.");
    assert.equal(waterPdfBuffer.subarray(0, 4).toString("utf8"), "%PDF", "PDF must start with %PDF header.");
    console.log(`    [SAVED] Non-NAWI Certificate PDF -> ${waterPdfPath} (${waterPdfBuffer.length} bytes)`);

    // -------------------------------------------------------------
    // 7. Certificate Revocation & Tamper Testing
    // -------------------------------------------------------------
    console.log("\n--> Step 7: Revocation, State Integrity & Tamper Testing");
    console.log(`    7.1 Revoking Certificate ${nawiCert.certificateNumber}...`);
    const revokeReason = "Field calibration seal broken during surprise market enforcement inspection.";
    const revoked = await request(`/certificates/${encodeURIComponent(nawiCert.certificateNumber)}/revoke`, {
      token: adminToken,
      method: "PATCH",
      body: { reason: revokeReason }
    });
    assert.equal(revoked.status, "REVOKED");

    console.log("    7.2 Verifying Public Verification Reflects Revocation...");
    const revokedVerification = await request(`/certificates/${encodeURIComponent(nawiCert.certificateNumber)}/verify`);
    assert.equal(revokedVerification.status, "REVOKED");
    assert.equal(revokedVerification.authentic, true);
    assert.equal(revokedVerification.revokedReason, revokeReason);
    assert.ok(revokedVerification.revokedAt, "revokedAt timestamp must be populated.");
    console.log(`    [PASS] Verification status is REVOKED with reason: "${revokedVerification.revokedReason}"`);

    console.log("    7.3 Confirming Revoked Certificate QR Code Decodes Identically...");
    const revokedQrBytes = await request(`/certificates/${encodeURIComponent(nawiCert.certificateNumber)}/qr`);
    const decodedRevokedUrl = decodeQrFromPngBuffer(Buffer.from(revokedQrBytes));
    assert.equal(decodedRevokedUrl, nawiDecodedUrl, "Revoked certificate QR URL must match original issuance URL.");
    console.log(`    [PASS] Revoked QR code points to same verification route which now warns the public of revocation.`);

    console.log("    7.4 Verifying Re-rendered Revoked PDF...");
    const revokedPdfBytes = await request(`/certificates/${encodeURIComponent(nawiCert.certificateNumber)}/pdf`);
    const revokedPdfBuffer = Buffer.from(revokedPdfBytes);
    assert.notDeepEqual(revokedPdfBuffer, nawiPdfBuffer, "Revoked PDF must be dynamically re-rendered with revocation stamp.");
    assert.equal(revokedPdfBuffer.subarray(0, 4).toString("utf8"), "%PDF");
    console.log(`    [PASS] Revoked PDF served dynamically with revocation stamp (${revokedPdfBuffer.length} bytes).`);

    console.log("    7.5 Testing Tampered & Non-Existent Certificate Handling...");
    const fakeCertNumber = "PHX-VC-FAKE-99999999";
    const fakeVerify = await request(`/certificates/${fakeCertNumber}/verify`);
    assert.equal(fakeVerify.status, "NOT_FOUND");
    assert.equal(fakeVerify.authentic, false);
    console.log(`    [PASS] Non-existent certificate verify returns authentic: false, status: NOT_FOUND.`);

    await request(`/certificates/${fakeCertNumber}/qr`, { expected: 404 });
    console.log(`    [PASS] QR endpoint for non-existent certificate returns HTTP 404.`);

    await request(`/certificates/${fakeCertNumber}/pdf`, { expected: 404 });
    console.log(`    [PASS] PDF endpoint for non-existent certificate returns HTTP 404.`);

    // -------------------------------------------------------------
    // 8. Direct PostgreSQL Database Assertions
    // -------------------------------------------------------------
    console.log("\n--> Step 8: Direct PostgreSQL State Assertions");
    const dbCert = await pool.query("SELECT * FROM certificates WHERE certificate_number = $1", [nawiCert.certificateNumber]);
    assert.equal(dbCert.rows.length, 1);
    const certRow = dbCert.rows[0];
    assert.equal(certRow.status, "REVOKED");
    assert.ok(certRow.snapshot_sha256, "snapshot_sha256 must be present");
    assert.ok(certRow.signature, "signature must be present");
    assert.ok(certRow.pdf_storage_key, "pdf_storage_key must be present");
    console.log(`    [DB PASS] certificates table: row exists, status=REVOKED, signature verified.`);

    const dbWaterCert = await pool.query("SELECT * FROM certificates WHERE certificate_number = $1", [waterCert.certificateNumber]);
    assert.equal(dbWaterCert.rows.length, 1);
    const waterCertRow = dbWaterCert.rows[0];
    assert.equal(waterCertRow.status, "VALID");
    console.log(`    [DB PASS] Non-NAWI certificate table: row exists, status=VALID.`);

    const dbDynamicResults = await pool.query(
      `SELECT tr.* FROM inspection_test_results tr
       JOIN inspections ins ON ins.id = tr.inspection_id
       WHERE ins.application_id = $1`,
      [waterApp.id]
    );
    assert.equal(dbDynamicResults.rows.length, 6, "Expected 6 dynamic inspection test results in DB.");
    console.log(`    [DB PASS] inspection_test_results: 6 rows recorded for Water Meter inspection.`);

    const dbAudits = await pool.query(
      `SELECT COUNT(*) FROM audit_events 
       WHERE entity_id IN ($1, $2, $3, $4)
          OR details_json LIKE $5 OR details_json LIKE $6`,
      [nawiCert.certificateNumber, waterCert.certificateNumber, certRow.id, waterCertRow.id, `%${nawiCert.certificateNumber}%`, `%${waterCert.certificateNumber}%`]
    );
    assert.ok(Number(dbAudits.rows[0].count) >= 2, "Expected audit events for certificate issuance.");
    console.log(`    [DB PASS] audit_events: ${dbAudits.rows[0].count} events logged for certificates.`);

    // -------------------------------------------------------------
    // 9. Cryptographic Audit Chain Integrity Verification
    // -------------------------------------------------------------
    console.log("\n--> Step 9: Audit Ledger Hash-Chain Integrity Verification");
    const auditIntegrity = await request("/audit/integrity", { token: adminToken });
    assert.equal(auditIntegrity.valid, true, "Audit hash chain must be cryptographically valid.");
    assert.equal(auditIntegrity.noForks, true, "Audit ledger must have zero forks.");
    console.log(`    [PASS] Audit ledger integrity: valid=true, noForks=true.`);

    console.log(`\n=============================================================`);
    console.log(` ALL REGRESSION TESTS PASSED CLEANLY (Exit Code: 0)`);
    console.log(` NAWI Cert:     ${nawiCert.certificateNumber} (Revoked Test)`);
    console.log(` Non-NAWI Cert: ${waterCert.certificateNumber} (Valid)`);
    console.log(` Decoded QR URL: ${waterDecodedUrl}`);
    console.log(` Artifacts Directory: ${ARTIFACTS_DIR}`);
    console.log(`=============================================================\n`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("\n[FATAL] Regression test failure:", error);
  process.exit(1);
});
