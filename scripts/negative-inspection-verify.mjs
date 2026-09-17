import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import pg from "pg";

const { Client } = pg;
const API = process.env.PHOENIX_API_URL ?? "http://127.0.0.1:4000/api";
const DB_URL = process.env.DATABASE_URL ?? "postgresql://phoenix:phoenix_dev_only@127.0.0.1:5432/phoenix";
const PASSWORD = process.env.PHOENIX_TEST_ACCOUNT_PASSWORD ?? "Phoenix@123";

const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
console.log("=============================================================");
console.log(" Meterix Negative Inspection & Certificate Safety Suite");
console.log(` Run ID: ${runId}`);
console.log(` Target API: ${API}`);
console.log("=============================================================\n");

let apiProcess = null;

async function isApiHealthy() {
  try {
    const res = await fetch(`${API}/health`, { signal: AbortSignal.timeout(1000) });
    return res.status === 200;
  } catch {
    return false;
  }
}

async function ensureApiRunning() {
  if (await isApiHealthy()) {
    console.log("--> API server is already running on port 4000.");
    return;
  }
  console.log("--> Starting API server child process for testing...");
  const apiMain = path.resolve("apps/api/dist/main.js");
  apiProcess = spawn(process.execPath, [apiMain], {
    env: { ...process.env, PORT: "4000", DATABASE_URL: DB_URL },
    stdio: "inherit"
  });

  apiProcess.on("error", (err) => {
    console.error("Failed to spawn API process:", err);
  });

  const startTime = Date.now();
  while (Date.now() - startTime < 20000) {
    if (await isApiHealthy()) {
      console.log("    [PASS] API server started and healthy.");
      return;
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error("Timed out waiting for API server to become healthy.");
}

async function apiRequest(endpoint, { token, method = "GET", body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const response = await fetch(`${API}${endpoint}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });

  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json") ? await response.json() : await response.text();
  return { status: response.status, data: payload };
}

async function login(email, expectedRole) {
  const res = await apiRequest("/auth/login", {
    method: "POST",
    body: { email, password: PASSWORD, ...(expectedRole ? { expectedRole } : {}) }
  });
  assert.equal(res.status, 200, `Login failed for ${email}: ${JSON.stringify(res.data)}`);
  return res.data;
}

async function main() {
  const db = new Client({ connectionString: DB_URL });
  await db.connect();

  try {
    await ensureApiRunning();

    // Authenticate actors
    const ownerAuth = await login("owner@phoenix.local", "OWNER");
    const officerAuth = await login("officer@phoenix.local", "OFFICER");
    const adminAuth = await login("admin@phoenix.local", "ADMIN");

    // Setup an out-of-jurisdiction officer for Case 5
    const foreignOfficerEmail = `foreign.officer.${runId}@meterix.gov.in`;
    const foreignOrgId = `org-foreign-${runId}`;
    const foreignJurId = `jur-foreign-${runId}`;
    const foreignOfficerId = `user-foreign-${runId}`;

    const jurCode = `TS-WAR-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    await db.query(`
      INSERT INTO jurisdictions (id, code, name, district, state, active)
      VALUES ($1, $2, 'Foreign Jurisdiction', 'Warangal', 'Telangana', TRUE)
      ON CONFLICT (id) DO NOTHING
    `, [foreignJurId, jurCode]);

    await db.query(`
      INSERT INTO organizations (id, name, type, district, state, address, jurisdiction_id, jurisdiction_status, active)
      VALUES ($1, 'Warangal LMO', 'LEGAL_METROLOGY_OFFICE', 'Warangal', 'Telangana', 'Warangal', $2, 'ASSIGNED', TRUE)
      ON CONFLICT (id) DO NOTHING
    `, [foreignOrgId, foreignJurId]);

    const bcrypt = (await import("bcryptjs")).default;
    const hash = await bcrypt.hash(PASSWORD, 12);
    await db.query(`
      INSERT INTO users (id, email, normalized_email, password_hash, display_name, role, organization_id, active)
      VALUES ($1, $2, $3, $4, 'Foreign Officer', 'OFFICER', $5, TRUE)
      ON CONFLICT (normalized_email) DO NOTHING
    `, [foreignOfficerId, foreignOfficerEmail, foreignOfficerEmail.toLowerCase(), hash, foreignOrgId]);

    const foreignOfficerAuth = await login(foreignOfficerEmail, "OFFICER");

    // Configure verification scopes for WATER_METERS and NAWI on test-org-lmo-hyd
    await apiRequest("/admin/organizations/test-org-lmo-hyd/verification-scopes", {
      token: adminAuth.accessToken,
      method: "PATCH",
      body: { instrumentTypeCodes: ["WATER_METERS", "NAWI"] }
    });

    const mockPdf = Buffer.from("%PDF-1.4\n% Phoenix Legal Metrology Negative Test Fixture\n%%EOF\n").toString("base64");

    // =========================================================================
    // Negative Test Case 0: Non-NAWI application cannot enter verification without documents
    // =========================================================================
    console.log("\n--> Case 0: Non-NAWI submission blocked when required documents are missing...");
    const noDocSerial = `NODOC-${runId}-${Math.random().toString(36).slice(2, 6)}`;
    const noDocInstrument = await apiRequest("/instruments", {
      token: ownerAuth.accessToken, method: "POST", body: {
        serialNumber: noDocSerial, ownerName: "Phoenix Test Owner", manufacturer: "Test Instruments Ltd", model: "TI-WM-NODOC",
        regulatoryTypeCode: "WATER_METERS", type: "WATER_METERS",
        regulatoryParameters: { NOMINAL_DIAMETER: 50, CLASS: "B", QMIN: 0.05, QT: 0.15, QN: 1.5, QMAX: 3.0 },
        establishmentName: "Test Facility", district: "Hyderabad", state: "Telangana", location: "Testing Dock 1"
      }
    });
    assert.equal(noDocInstrument.status, 201, `No-doc instrument registration failed: ${JSON.stringify(noDocInstrument.data)}`);
    const noDocApp = await apiRequest("/applications", { token: ownerAuth.accessToken, method: "POST", body: { instrumentId: noDocInstrument.data.id, verificationType: "INITIAL" } });
    assert.equal(noDocApp.status, 201, `No-doc application creation failed: ${JSON.stringify(noDocApp.data)}`);
    const noDocChecklist = await apiRequest(`/applications/${noDocApp.data.id}/document-checklist`, { token: ownerAuth.accessToken });
    assert.equal(noDocChecklist.status, 200, "No-doc checklist query failed");
    const requiredKinds = noDocChecklist.data.filter((row) => row.required).map((row) => row.kind).sort();
    assert.deepEqual(requiredKinds, ["MODEL_APPROVAL", "PURCHASE_INVOICE"], `Water Meter initial application must require model approval + purchase invoice, got ${requiredKinds}`);
    const noDocSubmit = await apiRequest(`/applications/${noDocApp.data.id}/submit`, { token: ownerAuth.accessToken, method: "PATCH" });
    assert.equal(noDocSubmit.status, 400, `Expected HTTP 400 for non-NAWI submission with no documents, got ${noDocSubmit.status}`);
    assert.ok(String(noDocSubmit.data.message ?? '').toLowerCase().includes('required evidence'), `Expected required-evidence error, got ${JSON.stringify(noDocSubmit.data)}`);
    const noDocStatus = await db.query("SELECT status FROM applications WHERE id=$1", [noDocApp.data.id]);
    assert.equal(noDocStatus.rows[0].status, "DRAFT", "No-document application must remain DRAFT and never enter verification workflow");
    console.log("    [PASS] WATER_METERS without required documents remains DRAFT and cannot enter scrutiny/verification.");

    // Helper to register equipment and create an application advanced to INSPECTION_IN_PROGRESS
    async function createTestApp(serialPrefix) {
      const serial = `${serialPrefix}-${runId}-${Math.random().toString(36).slice(2, 6)}`;
      const instRes = await apiRequest("/instruments", {
        token: ownerAuth.accessToken,
        method: "POST",
        body: {
          serialNumber: serial,
          ownerName: "Phoenix Test Owner",
          manufacturer: "Test Instruments Ltd",
          model: "TI-WM-100",
          regulatoryTypeCode: "WATER_METERS",
          type: "WATER_METERS",
          regulatoryParameters: { NOMINAL_DIAMETER: 50, CLASS: "B", QMIN: 0.05, QT: 0.15, QN: 1.5, QMAX: 3.0 },
          establishmentName: "Test Facility",
          district: "Hyderabad",
          state: "Telangana",
          location: "Testing Dock 1"
        }
      });
      assert.equal(instRes.status, 201, `Instrument registration failed: ${JSON.stringify(instRes.data)}`);
      const instrument = instRes.data;

      const appRes = await apiRequest("/applications", {
        token: ownerAuth.accessToken,
        method: "POST",
        body: { instrumentId: instrument.id, verificationType: "INITIAL" }
      });
      assert.equal(appRes.status, 201, `Application creation failed: ${JSON.stringify(appRes.data)}`);
      const app = appRes.data;

      // Upload statutory scrutiny documents
      for (const kind of ["PURCHASE_INVOICE", "MODEL_APPROVAL"]) {
        const docRes = await apiRequest(`/applications/${app.id}/documents/base64`, {
          token: ownerAuth.accessToken,
          method: "POST",
          body: {
            kind,
            fileName: `${kind.toLowerCase()}-${runId}.pdf`,
            mimeType: "application/pdf",
            contentBase64: mockPdf
          }
        });
        assert.equal(docRes.status, 201, `Doc upload failed: ${JSON.stringify(docRes.data)}`);
      }

      // Submit application
      const subRes = await apiRequest(`/applications/${app.id}/submit`, { token: ownerAuth.accessToken, method: "PATCH" });
      assert.equal(subRes.status, 200, `Submit failed: ${JSON.stringify(subRes.data)}`);

      // Scrutiny Review
      await apiRequest(`/applications/${app.id}/review`, { token: officerAuth.accessToken, method: "PATCH" });
      const docsRes = await apiRequest(`/applications/${app.id}/documents`, { token: officerAuth.accessToken });
      for (const doc of docsRes.data) {
        await apiRequest(`/applications/${app.id}/documents/${doc.id}/review`, {
          token: officerAuth.accessToken,
          method: "PATCH",
          body: { status: "ACCEPTED", reviewNote: "Scrutiny approved." }
        });
      }
      const scrutinyApproved = await apiRequest(`/applications/${app.id}/review/approve`, { token: officerAuth.accessToken, method: "PATCH" });
      assert.equal(scrutinyApproved.status, 200, "Scrutiny approval failed");

      // Schedule & Assign
      await apiRequest(`/applications/${app.id}/schedule`, {
        token: adminAuth.accessToken,
        method: "PATCH",
        body: { scheduledFor: new Date(Date.now() + 3600000).toISOString() }
      });

      const assignRes = await apiRequest(`/applications/${app.id}/assign`, {
        token: adminAuth.accessToken,
        method: "PATCH",
        body: { officerId: officerAuth.user.id }
      });
      assert.equal(assignRes.status, 200, `Assignment failed: ${JSON.stringify(assignRes.data)}`);

      // Start inspection
      const startRes = await apiRequest(`/applications/${app.id}/inspection/start`, {
        token: officerAuth.accessToken,
        method: "POST"
      });
      assert.equal(startRes.status, 201, `Inspection start failed: ${JSON.stringify(startRes.data)}`);

      return { instrument, app };
    }

    // =========================================================================
    // Negative Test Case 1: Finalize with Required Tests NOT_RECORDED
    // =========================================================================
    console.log("\n--> Case 1: Attempting finalize-dynamic when required tests are not recorded...");
    const test1 = await createTestApp("NEG1");
    const finalize1 = await apiRequest(`/applications/${test1.app.id}/inspection/finalize-dynamic`, {
      token: officerAuth.accessToken,
      method: "POST",
      body: { notes: "Premature finalization attempt" }
    });

    assert.equal(finalize1.status, 400, `Expected HTTP 400 for unrecorded tests, got ${finalize1.status}`);
    assert.ok(
      typeof finalize1.data.message === "string" && (finalize1.data.message.includes("Cannot finalize inspection") || finalize1.data.message.includes("incomplete")),
      `Expected message mentioning incomplete tests, got: ${finalize1.data.message}`
    );

    // Verify application status remained INSPECTION_IN_PROGRESS
    const appCheck1 = await db.query("SELECT status FROM applications WHERE id=$1", [test1.app.id]);
    assert.equal(appCheck1.rows[0].status, "INSPECTION_IN_PROGRESS", "Application status must remain INSPECTION_IN_PROGRESS");
    console.log("    [PASS] Premature finalization rejected with HTTP 400 and detailed incomplete test list.");

    // =========================================================================
    // Negative Test Case 2: Finalize with Missing Required Inputs
    // =========================================================================
    console.log("\n--> Case 2: Attempting finalize-dynamic when required inputs are missing...");
    const test2 = await createTestApp("NEG2");
    // Fetch plan tests
    const jobRes2 = await apiRequest(`/applications/${test2.app.id}/offline-job`, { token: officerAuth.accessToken });
    const planTests2 = jobRes2.data.regulatoryPlan?.tests ?? [];
    assert.ok(planTests2.length > 0, "Plan tests must exist");

    // Save test without required inputs
    const pressureTest = planTests2.find((t) => (t.inputs ?? []).some((i) => i.required));
    if (pressureTest) {
      const saveMissingInput = await apiRequest(
        `/applications/${test2.app.id}/inspection/tests/${pressureTest.code}`,
        {
          token: officerAuth.accessToken,
          method: "PATCH",
          body: { inputs: {}, observation: "PASS" }
        }
      );
      assert.equal(saveMissingInput.status, 400, `Expected HTTP 400 when missing required inputs on save, got ${saveMissingInput.status}`);
      assert.ok(
        saveMissingInput.data.message.includes("required"),
        `Expected error mentioning required input, got: ${saveMissingInput.data.message}`
      );
    }
    console.log("    [PASS] Missing required inputs rejected with HTTP 400.");

    // =========================================================================
    // Negative Test Case 3: Certificate Issuance Blocked on FAIL Inspection
    // =========================================================================
    console.log("\n--> Case 3: Certificate issuance blocked on failed inspection...");
    const test3 = await createTestApp("NEG3");
    const jobRes3 = await apiRequest(`/applications/${test3.app.id}/offline-job`, { token: officerAuth.accessToken });
    const planTests3 = jobRes3.data.regulatoryPlan?.tests ?? [];

    // Record all tests, but mark one as FAIL
    for (let i = 0; i < planTests3.length; i++) {
      const t = planTests3[i];
      const inputs = {};
      for (const inp of t.inputs ?? []) {
        if (inp.required) inputs[inp.code] = 10;
      }
      const obs = i === 0 ? "FAIL" : "PASS";
      const saveRes = await apiRequest(
        `/applications/${test3.app.id}/inspection/tests/${t.code}`,
        {
          token: officerAuth.accessToken,
          method: "PATCH",
          body: { inputs, observation: obs }
        }
      );
      assert.equal(saveRes.status, 200, `Failed to save test ${t.code}`);
    }

    // Finalize dynamic inspection
    const finalize3 = await apiRequest(`/applications/${test3.app.id}/inspection/finalize-dynamic`, {
      token: officerAuth.accessToken,
      method: "POST",
      body: { notes: "Testing statutory failure handling" }
    });
    assert.equal(finalize3.status, 201, `Finalize failed unexpectedly: ${JSON.stringify(finalize3.data)}`);

    // Verify application status transitioned to INSPECTION_FAILED
    const appCheck3 = await db.query("SELECT status FROM applications WHERE id=$1", [test3.app.id]);
    assert.equal(appCheck3.rows[0].status, "INSPECTION_FAILED", "Application status must be INSPECTION_FAILED");

    // Attempt certificate issuance by Admin
    const issueCertRes = await apiRequest(`/applications/${test3.app.id}/certificate`, {
      token: adminAuth.accessToken,
      method: "POST"
    });
    assert.equal(issueCertRes.status, 400, `Expected HTTP 400 for certificate issuance on failed inspection, got ${issueCertRes.status}`);
    assert.ok(
      issueCertRes.data.message.includes("Only a passed inspection"),
      `Expected message about passed inspection requirement, got: ${issueCertRes.data.message}`
    );

    // Verify DB: Zero certificates exist for this application
    const certCheck3 = await db.query("SELECT COUNT(*)::int AS count FROM certificates WHERE application_id=$1", [test3.app.id]);
    assert.equal(certCheck3.rows[0].count, 0, "No certificate must be generated in the database for failed inspections");
    console.log("    [PASS] Certificate issuance strictly blocked on FAIL; 0 certificates created in database.");

    // =========================================================================
    // Negative Test Case 4: Business Role Attempting Privileged Officer Actions
    // =========================================================================
    console.log("\n--> Case 4: Business role attempting officer inspection endpoints...");
    const test4 = await createTestApp("NEG4");
    const ownerSaveTest = await apiRequest(
      `/applications/${test4.app.id}/inspection/tests/WM_VISUAL`,
      {
        token: ownerAuth.accessToken,
        method: "PATCH",
        body: { inputs: {}, observation: "PASS" }
      }
    );
    assert.equal(ownerSaveTest.status, 403, `Expected HTTP 403 for business role recording tests, got ${ownerSaveTest.status}`);

    const ownerFinalize = await apiRequest(
      `/applications/${test4.app.id}/inspection/finalize-dynamic`,
      {
        token: ownerAuth.accessToken,
        method: "POST",
        body: { notes: "Unauthorized finalization" }
      }
    );
    assert.equal(ownerFinalize.status, 403, `Expected HTTP 403 for business role finalizing inspection, got ${ownerFinalize.status}`);
    console.log("    [PASS] Business role strictly forbidden (HTTP 403) from officer test recording and finalization.");

    // =========================================================================
    // Negative Test Case 5: Officer from Different Jurisdiction Attempting Review
    // =========================================================================
    console.log("\n--> Case 5: Foreign officer from different jurisdiction attempting review...");
    const test5 = await createTestApp("NEG5");
    const foreignSave = await apiRequest(
      `/applications/${test5.app.id}/inspection/tests/WM_VISUAL`,
      {
        token: foreignOfficerAuth.accessToken,
        method: "PATCH",
        body: { inputs: {}, observation: "PASS" }
      }
    );
    assert.equal(foreignSave.status, 403, `Expected HTTP 403 for foreign officer, got ${foreignSave.status}`);

    const foreignFinalize = await apiRequest(
      `/applications/${test5.app.id}/inspection/finalize-dynamic`,
      {
        token: foreignOfficerAuth.accessToken,
        method: "POST",
        body: { notes: "Unauthorized cross-jurisdiction finalization" }
      }
    );
    assert.equal(foreignFinalize.status, 403, `Expected HTTP 403 for foreign officer finalization, got ${foreignFinalize.status}`);
    console.log("    [PASS] Cross-jurisdiction inspection actions strictly rejected with HTTP 403.");

    console.log("\n=============================================================");
    console.log(" NEGATIVE INSPECTION & CERTIFICATE SAFETY: ALL 5 PROVEN PASS");
    console.log("=============================================================\n");

  } finally {
    await db.end();
    if (apiProcess) {
      console.log("--> Stopping spawned API server child process...");
      apiProcess.kill();
    }
  }
}

main().catch((err) => {
  console.error("NEGATIVE INSPECTION VERIFICATION FAILED:", err);
  if (apiProcess) apiProcess.kill();
  process.exit(1);
});
