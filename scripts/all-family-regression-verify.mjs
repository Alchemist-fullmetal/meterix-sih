import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import jsQR from "jsqr";
import { PNG } from "pngjs";

const API = process.env.PHOENIX_API_URL ?? "http://127.0.0.1:4000/api";
const PASSWORD = process.env.PHOENIX_TEST_ACCOUNT_PASSWORD ?? "Phoenix@123";
const ARTIFACTS_DIR = path.resolve(process.cwd(), "artifacts");

if (!fs.existsSync(ARTIFACTS_DIR)) {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
}

const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
console.log(`=============================================================`);
console.log(` Meterix 30-Instrument Family Regulatory Verification Suite`);
console.log(` Run ID: ${runId}`);
console.log(` Target API: ${API}`);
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

const FAMILY_CONFIGS = {
  VOLUMETRIC_CONTAINER_FILLING: {
    regulatoryParameters: { NOMINAL_CAPACITY: 1000 },
    maxCapacity: "1000 L"
  },
  BULK_METERS: {
    regulatoryParameters: { PRODUCT: "DIESEL" },
    maxCapacity: "2000 L/min"
  },
  WATER_METERS: {
    regulatoryParameters: { NOMINAL_DIAMETER: 50, CLASS: "B", QMIN: 0.05, QT: 0.15, QN: 1.5, QMAX: 3.0 },
    maxCapacity: "50 m3/h"
  },
  LIQUIDS_OTHER_THAN_WATER: {
    regulatoryParameters: { ACCURACY_CLASS: "0.5", PRODUCT: "PETROL" },
    maxCapacity: "60 L/min"
  },
  CNG_MEASURING_SYSTEM: {
    regulatoryParameters: {},
    maxCapacity: "50 kg/min"
  },
  VOLUMETRIC_CONTAINER_LIQUID_DEVICE: {
    regulatoryParameters: { NOMINAL_CAPACITY: "20", SMALLEST_GRADUATION: 0.1 },
    maxCapacity: "20 L"
  },
  CLINICAL_THERMOMETER: {
    regulatoryParameters: { THERMOMETER_TYPE: "DIGITAL" },
    maxCapacity: "42 C"
  },
  CONTINUOUS_ELECTRICAL_THERMOMETER: {
    regulatoryParameters: {},
    maxCapacity: "50 C"
  },
  SPHYGMOMANOMETER: {
    regulatoryParameters: { DEVICE_TYPE: "ANEROID" },
    maxCapacity: "300 mmHg"
  },
  TAXIMETER: {
    regulatoryParameters: {},
    maxCapacity: "9999.99 INR"
  },
  RADAR_SPEED: {
    regulatoryParameters: {},
    maxCapacity: "250 km/h"
  },
  GAS_METERS: {
    regulatoryParameters: { MEASUREMENT_PRINCIPLE: "DIAPHRAGM", QMIN: 0.016, QMAX: 6.0 },
    maxCapacity: "6 m3/h"
  },
  MOISTURE_METERS: {
    regulatoryParameters: { COMMODITY: "WHEAT", RESOLUTION: 0.1, CALIBRATION_VERSION: "v1.0" },
    maxCapacity: "40 %"
  },
  EVIDENTIAL_BREATH_ANALYSER: {
    regulatoryParameters: { UNIT: "mg/100ml" },
    maxCapacity: "200 mg/100ml"
  },
  NAWI: {
    regulatoryParameters: { MAX_CAPACITY: 60, MIN_CAPACITY: 0.4, VERIFICATION_SCALE_INTERVAL: 0.02, SCALE_INTERVAL: 0.02, ACCURACY_CLASS: "III" },
    capacityValue: 60,
    capacityUnit: "kg",
    minimumCapacityValue: 0.4,
    verificationScaleInterval: 0.02,
    scaleInterval: 0.02,
    accuracyClass: "III",
    maxCapacity: "60 kg"
  },
  BEAM_SCALES: {
    regulatoryParameters: { CAPACITY: 20, CLASS: "C" },
    maxCapacity: "20 kg"
  },
  COUNTER_MACHINES: {
    regulatoryParameters: { CAPACITY: 10 },
    maxCapacity: "10 kg"
  },
  AUTOMATIC_RAIL_WEIGHBRIDGE: {
    regulatoryParameters: { ACCURACY_CLASS: "0.5", SCALE_INTERVAL_D: 20, MAX_WAGON_MASS: 100000 },
    maxCapacity: "100 t"
  },
  AUTOMATIC_GRAVIMETRIC_FILLING: {
    regulatoryParameters: { FILL_MASS: 50, CLASS_FACTOR: 1 },
    maxCapacity: "50 kg"
  },
  TOTALIZING_HOPPER_WEIGHERS: {
    regulatoryParameters: { ACCURACY_CLASS: "0.5", DT: 0.05, MAX_CAPACITY: 5000, MIN_TOTALIZED_LOAD: 1000 },
    maxCapacity: "5000 kg"
  },
  ROAD_VEHICLE_IN_MOTION: {
    regulatoryParameters: { VEHICLE_MASS_CLASS: "1", D: 20 },
    maxCapacity: "60 t"
  },
  LIQUID_CAPACITY_MEASURES: {
    regulatoryParameters: { NOMINAL_CAPACITY: 1, FORM: "CYLINDRICAL" },
    maxCapacity: "1 L"
  },
  DISPENSING_MEASURES: {
    regulatoryParameters: { NOMINAL_CAPACITY: 500, MEASURE_STYLE: "CONICAL" },
    maxCapacity: "500 ml"
  },
  LIQUOR_MEASURES: {
    regulatoryParameters: { NOMINAL_CAPACITY: 60 },
    maxCapacity: "60 ml"
  },
  LENGTH_MEASURES_NON_FLEXIBLE: {
    regulatoryParameters: { NOMINAL_LENGTH: 1, MATERIAL: "METAL" },
    maxCapacity: "1 m"
  },
  OIL_QUANTITY_TAPES: {
    regulatoryParameters: { NOMINAL_LENGTH: 20 },
    maxCapacity: "20 m"
  },
  FOLDING_SCALES: {
    regulatoryParameters: { NOMINAL_LENGTH: 1 },
    maxCapacity: "1 m"
  },
  FABRIC_PLASTIC_TAPES: {
    regulatoryParameters: { NOMINAL_LENGTH: 5, ACCURACY_CLASS: "II" },
    maxCapacity: "5 m"
  },
  STEEL_TAPE_MEASURES: {
    regulatoryParameters: { NOMINAL_LENGTH: 5, ACCURACY_CLASS: "II" },
    maxCapacity: "5 m"
  },
  SURVEYING_CHAINS: {
    regulatoryParameters: { NOMINAL_LENGTH: 30 },
    maxCapacity: "30 m"
  }
};

async function main() {
  console.log("--> Step 1: Health & Readiness Verification");
  const health = await request("/health");
  assert.equal(health.ok, true, "Health endpoint must report ok: true");
  const readiness = await request("/health/readiness");
  assert.equal(readiness.ok, true, "Readiness endpoint must report ok: true");
  console.log(`    [PASS] Service healthy and ready.`);

  console.log("--> Step 2: Role Authentication");
  const [ownerAuth, officerAuth, adminAuth] = await Promise.all([
    login("owner@phoenix.local", "OWNER"),
    login("officer@phoenix.local", "OFFICER"),
    login("admin@phoenix.local", "ADMIN")
  ]);
  const ownerToken = ownerAuth.accessToken;
  const officerToken = officerAuth.accessToken;
  const adminToken = adminAuth.accessToken;
  console.log(`    [PASS] Authenticated OWNER, OFFICER, ADMIN`);

  // Resolve schedule/part metadata from the canonical regulatory database instead of
  // hardcoding it in the regression fixture. This keeps evidence artifacts aligned
  // with the catalogue and amendment seeds (Schedules VI-VIII).
  const regulatoryCoverage = await request("/admin/regulatory/coverage", { token: adminToken });
  const coverageByCode = new Map(regulatoryCoverage.map((row) => [row.code, row]));
  for (const familyCode of Object.keys(FAMILY_CONFIGS)) {
    const metadata = coverageByCode.get(familyCode);
    assert.ok(metadata, `Canonical regulatory coverage missing for ${familyCode}.`);
    assert.ok(metadata.schedule, `Canonical schedule missing for ${familyCode}.`);
    assert.ok(metadata.part || metadata.heading, `Canonical part/heading missing for ${familyCode}.`);
  }
  console.log(`    [PASS] Canonical schedule metadata resolved for all 30 direct families.`);

  console.log("--> Step 3: Ensure Organization Verification Scopes for All 30 Families");
  const allCodes = Object.keys(FAMILY_CONFIGS);
  await request("/admin/organizations/test-org-lmo-hyd/verification-scopes", {
    token: adminToken,
    method: "PATCH",
    body: { instrumentTypeCodes: allCodes }
  });
  console.log(`    [PASS] Scopes verified & configured for all 30 families on test-org-lmo-hyd.`);

  console.log("\n--> Step 4: Executing Verification Lifecycle across All 30 Families\n");

  const results = [];
  const mockPdf = Buffer.from("%PDF-1.4\n% Phoenix Legal Metrology Verification Fixture\n%%EOF\n").toString("base64");

  for (let i = 0; i < allCodes.length; i++) {
    const code = allCodes[i];
    const cfg = FAMILY_CONFIGS[code];
    const canonicalMetadata = coverageByCode.get(code);
    const canonicalSchedule = canonicalMetadata.schedule;
    const canonicalPart = canonicalMetadata.part ?? canonicalMetadata.heading;
    const indexStr = `[${String(i + 1).padStart(2, " ")}/30]`;
    const serial = `VER30-${code.slice(0, 8)}-${runId}-${String(i + 1).padStart(2, "0")}`.toUpperCase();

    try {
      // 1. Register Instrument
      const inst = await request("/instruments", {
        token: ownerToken,
        method: "POST",
        expected: 201,
        body: {
          ownerName: "Hyderabad Industrial Metrology Hub",
          establishmentName: `Verified Facility ${code}`,
          type: code,
          regulatoryTypeCode: code,
          manufacturer: `National Metrology Instruments Ltd (${code})`,
          model: `NMI-${code.slice(0, 6)}-2026`,
          serialNumber: serial,
          maxCapacity: cfg.maxCapacity || "100 units",
          capacityValue: cfg.capacityValue,
          capacityUnit: cfg.capacityUnit,
          minimumCapacityValue: cfg.minimumCapacityValue,
          verificationScaleInterval: cfg.verificationScaleInterval,
          scaleInterval: cfg.scaleInterval,
          accuracyClass: cfg.accuracyClass,
          regulatoryParameters: cfg.regulatoryParameters,
          location: "Testing Bay Alpha",
          installationAddress: "Industrial Area, Hyderabad, Telangana",
          district: "Hyderabad",
          state: "Telangana"
        }
      });

      // 2. Application
      const app = await request("/applications", {
        token: ownerToken,
        method: "POST",
        expected: 201,
        body: { instrumentId: inst.id, verificationType: "INITIAL" }
      });

      // 3. Documents
      for (const kind of ["PURCHASE_INVOICE", "MODEL_APPROVAL"]) {
        await request(`/applications/${app.id}/documents/base64`, {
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
      await request(`/applications/${app.id}/submit`, { token: ownerToken, method: "PATCH" });

      // 4. Scrutiny Review
      await request(`/applications/${app.id}/review`, { token: officerToken, method: "PATCH" });
      const docs = await request(`/applications/${app.id}/documents`, { token: officerToken });
      for (const doc of docs) {
        await request(`/applications/${app.id}/documents/${doc.id}/review`, {
          token: officerToken,
          method: "PATCH",
          body: { status: "ACCEPTED", reviewNote: "Scrutiny approved: statutory invoice and model approval verified." }
        });
      }
      const scrutinyApproved = await request(`/applications/${app.id}/review/approve`, { token: officerToken, method: "PATCH" });
      assert.equal(scrutinyApproved.status, "READY_TO_SCHEDULE");

      // 5. Schedule & Assign
      const scheduled = await request(`/applications/${app.id}/schedule`, {
        token: adminToken,
        method: "PATCH",
        body: { scheduledFor: new Date(Date.now() + 3600000).toISOString() }
      });
      assert.equal(scheduled.status, "SCHEDULED");
      const resolvedRulePack = scheduled.ruleProfileCode;

      await request(`/applications/${app.id}/assign`, {
        token: adminToken,
        method: "PATCH",
        body: { officerId: officerAuth.user.id }
      });

      // 6. Start Inspection
      await request(`/applications/${app.id}/inspection/start`, { token: officerToken, method: "POST", expected: 201 });

      let testsRun = 0;
      let inspectionMode = "DYNAMIC";

      // 7. Complete Inspection
      if (code === "NAWI") {
        inspectionMode = "EVALUATOR_AUTOMATED";
        const offlineJob = await request(`/applications/${app.id}/offline-job`, { token: officerToken });
        assert.ok(offlineJob.ruleProfile?.points?.length > 0, "NAWI points must be materialized.");
        testsRun = offlineJob.ruleProfile.points.length;

        const nawiResult = await request(`/applications/${app.id}/inspection/complete`, {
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
            measurements: offlineJob.ruleProfile.points.map((pt) => ({
              nominalValueKg: pt.nominalValueKg,
              observedValueKg: pt.nominalValueKg
            }))
          }
        });
        assert.equal(nawiResult.overallResult, "PASS");
      } else {
        inspectionMode = "DYNAMIC_CHECKLIST";
        const planRes = await request(`/applications/${app.id}/inspection/plan`, { token: officerToken });
        assert.equal(planRes.frozen, true);
        assert.ok(planRes.plan?.tests?.length > 0, `Plan for ${code} must contain test definitions.`);
        testsRun = planRes.plan.tests.length;

        for (const test of planRes.plan.tests) {
          const inputs = {};
          if (test.inputs) {
            for (const input of test.inputs) {
              if (input.dataType === "NUMERIC") inputs[input.code] = 10;
              else if (input.dataType === "BOOLEAN") inputs[input.code] = true;
              else inputs[input.code] = "COMPLIANT";
            }
          }
          const savedTest = await request(`/applications/${app.id}/inspection/tests/${test.code}`, {
            token: officerToken,
            method: "PATCH",
            body: {
              inputs,
              observation: "PASS",
              notes: `Test ${test.code} verified passing statutory specifications.`
            }
          });
          assert.equal(savedTest.resultStatus, "PASS");
        }

        const finalized = await request(`/applications/${app.id}/inspection/finalize-dynamic`, {
          token: officerToken,
          method: "POST",
          expected: 201,
          body: {
            notes: `All ${testsRun} statutory inspection tests observed and verified by Legal Metrology Officer.`,
            gpsLatitude: 17.437461,
            gpsLongitude: 78.448288,
            gpsAccuracyMeters: 4.1
          }
        });
        assert.equal(finalized.provisionalResult, "RECORDED");

        const decision = await request(`/applications/${app.id}/inspection/decision`, {
          token: officerToken,
          method: "POST",
          expected: 201,
          body: {
            result: "PASS",
            reason: `${code} verified conforming to ${canonicalSchedule} ${canonicalPart}.`
          }
        });
        assert.equal(decision.overallResult, "PASS");
      }

      // Verify application status
      const passedApp = await request(`/applications/${app.id}`, { token: adminToken });
      assert.equal(passedApp.status, "PASSED");

      // 8. Administrative verification review, then certificate issuance
      const adminVerified = await request(`/applications/${app.id}/inspection/admin-verify`, {
        token: adminToken,
        method: "POST",
        expected: 201,
        body: { verificationNote: `${code} Officer evidence, test calculations and PASS basis reviewed by administrator.` }
      });
      assert.ok(adminVerified.adminVerifiedAt, "Administrative verification timestamp must be recorded.");
      const cert = await request(`/applications/${app.id}/certificate`, {
        token: adminToken,
        method: "POST",
        expected: 201
      });
      assert.equal(cert.status, "VALID");
      assert.ok(cert.certificateNumber.startsWith("PHX-VC-"));

      // 9. QR Code Verification
      const qrBytes = await request(`/certificates/${encodeURIComponent(cert.certificateNumber)}/qr`);
      const qrBuffer = Buffer.from(qrBytes);
      const decodedUrl = decodeQrFromPngBuffer(qrBuffer);
      assert.ok(decodedUrl.includes(`/verify/${cert.certificateNumber}`), "QR URL must contain verification path.");
      assert.ok(!decodedUrl.includes("localhost") && !decodedUrl.includes("127.0.0.1"), "QR URL must use LAN IP.");

      // 10. Public Verification API
      const pubVerify = await request(`/certificates/${encodeURIComponent(cert.certificateNumber)}/verify`);
      assert.equal(pubVerify.authentic, true);
      assert.equal(pubVerify.status, "VALID");
      assert.equal(pubVerify.instrumentSerial, serial);
      assert.ok(pubVerify.adminVerifiedAt, "Public verification must include administrative verification timestamp.");
      assert.ok(pubVerify.verificationSummary?.testCount > 0, "Public verification must include signed verification summary.");

      // 11. PDF Verification
      const pdfBytes = await request(`/certificates/${encodeURIComponent(cert.certificateNumber)}/pdf`);
      const pdfBuffer = Buffer.from(pdfBytes);
      assert.equal(pdfBuffer.subarray(0, 4).toString("utf8"), "%PDF");
      assert.ok(pdfBuffer.length > 500);

      results.push({
        familyCode: code,
        schedule: canonicalSchedule,
        part: canonicalPart,
        rulePack: resolvedRulePack,
        mode: inspectionMode,
        testsCount: testsRun,
        certificateNumber: cert.certificateNumber,
        qrDecodedUrl: decodedUrl,
        publicAuthentic: pubVerify.authentic ? "YES" : "NO",
        pdfBytes: pdfBuffer.length,
        status: "PASS"
      });

      console.log(`    ${indexStr} [PASS] ${code.padEnd(36)} -> RulePack: ${resolvedRulePack.padEnd(35)} Tests: ${String(testsRun).padStart(2)} -> Cert: ${cert.certificateNumber}`);
    } catch (err) {
      console.error(`    ${indexStr} [FAIL] ${code}:`, err.message);
      results.push({
        familyCode: code,
        schedule: canonicalSchedule,
        part: canonicalPart,
        rulePack: "ERROR",
        mode: "FAILED",
        testsCount: 0,
        certificateNumber: "N/A",
        qrDecodedUrl: "N/A",
        publicAuthentic: "NO",
        pdfBytes: 0,
        status: `FAIL: ${err.message}`
      });
    }
  }

  // Generate CSV Matrix
  console.log("\n--> Step 5: Generating Verification Matrix Artifacts...");
  const csvHeader = "Family Code,Schedule,Part,Rule Pack,Inspection Mode,Tests Run,Certificate Number,Public Authentic,PDF Bytes,Status\n";
  const csvRows = results.map(r =>
    `"${r.familyCode}","${r.schedule}","${r.part}","${r.rulePack}","${r.mode}",${r.testsCount},"${r.certificateNumber}","${r.publicAuthentic}",${r.pdfBytes},"${r.status}"`
  ).join("\n");
  const csvContent = csvHeader + csvRows;

  const csvPath = path.join(ARTIFACTS_DIR, "ALL_FAMILY_VERIFICATION_MATRIX.csv");
  fs.writeFileSync(csvPath, csvContent, "utf8");
  console.log(`    [SAVED] CSV Matrix: ${csvPath}`);

  const jsonPath = path.join(ARTIFACTS_DIR, "ALL_FAMILY_VERIFICATION_MATRIX.json");
  fs.writeFileSync(jsonPath, JSON.stringify(results, null, 2), "utf8");
  console.log(`    [SAVED] JSON Matrix: ${jsonPath}`);

  // Summary Table
  const passCount = results.filter(r => r.status === "PASS").length;
  const failCount = results.length - passCount;
  console.log(`\n=============================================================`);
  console.log(` 30-Family Verification Complete`);
  console.log(` Total: ${results.length} | Passed: ${passCount} | Failed: ${failCount}`);
  console.log(` Success Rate: ${((passCount / results.length) * 100).toFixed(1)}%`);
  console.log(`=============================================================\n`);

  assert.equal(failCount, 0, `Expected 0 failures across all 30 families, encountered ${failCount}.`);
  console.log("ALL 30 INSTRUMENT FAMILIES REGRESSION VERIFICATION: PROVEN PASS.");
}

main().catch((err) => {
  console.error("FATAL SUITE ERROR:", err);
  process.exit(1);
});
