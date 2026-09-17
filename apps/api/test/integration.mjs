import assert from "node:assert/strict";

const API = process.env.PHOENIX_TEST_API ?? "http://127.0.0.1:4000/api";
const password = process.env.PHOENIX_TEST_ACCOUNT_PASSWORD ?? "Phoenix@123";
const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

async function request(path, { token, method = "GET", body, expected = 200 } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json") ? await response.json() : await response.arrayBuffer();
  assert.equal(response.status, expected, `${method} ${path}: expected ${expected}, got ${response.status}: ${JSON.stringify(payload)}`);
  return payload;
}

async function login(email, expectedRole) {
  return request("/auth/login", { method: "POST", body: { email, password, ...(expectedRole ? { expectedRole } : {}) } });
}

const health = await request("/health");
assert.equal(health.version, "1.0.2");
const readiness = await request("/health/readiness");
assert.equal(readiness.ok, true);
assert.equal(readiness.database, "ready");
assert.equal(readiness.regulatory, "ready");

const [ownerLogin, officerLogin, adminLogin] = await Promise.all([
  login("owner@phoenix.local", "OWNER"),
  login("officer@phoenix.local", "OFFICER"),
  login("admin@phoenix.local", "ADMIN")
]);
assert.equal(ownerLogin.user.role, "OWNER");
assert.equal(officerLogin.user.role, "OFFICER");
assert.equal(adminLogin.user.role, "ADMIN");
await request("/auth/login", {
  method: "POST",
  expected: 403,
  body: { email: "officer@phoenix.local", password, expectedRole: "ADMIN" }
});

const owner = ownerLogin.accessToken;
const officer = officerLogin.accessToken;
const admin = adminLogin.accessToken;

const me = await request("/auth/me", { token: owner });
assert.equal(me.role, "OWNER");
await request("/applications", { expected: 401 });
await request("/admin/users", { token: owner, expected: 403 });
await request("/admin/officer-invites", { token: owner, method: "POST", expected: 403, body: { organizationId: "test-org-lmo-hyd" } });
await request("/admin/users", {
  token: admin,
  method: "POST",
  expected: 400,
  body: {
    displayName: "Bypass Officer",
    employeeId: `BYPASS-${suffix}`.replace(/[^A-Za-z0-9._/-]/g, "-").slice(0, 80),
    email: `bypass-officer-${suffix}@phoenix.local`,
    phoneNumber: "+919900001003",
    designation: "Legal Metrology Officer",
    department: "Legal Metrology Department",
    role: "OFFICER",
    organizationId: "test-org-lmo-hyd",
    password
  }
});

// Privileged self-registration regression: an existing ADMIN closes public admin bootstrap,
// while an ADMIN may issue a single-use Officer code for an authorized organization.
await request("/auth/register-admin", {
  method: "POST",
  expected: 409,
  body: {
    setupCode: "not-used-after-bootstrap",
    jurisdictionCode: "TS-HYD",
    jurisdictionName: "Hyderabad",
    district: "Hyderabad",
    state: "Telangana",
    officeName: "Hyderabad Legal Metrology Office",
    officeAddress: "Hyderabad",
    displayName: "Second Admin",
    email: `second-admin-${suffix}@phoenix.local`,
    password,
    employeeId: `ADM-${suffix}`.replace(/[^A-Za-z0-9._/-]/g, "-").slice(0, 80),
    phoneNumber: "+919900001001",
    designation: "Deputy Controller of Legal Metrology",
    department: "Legal Metrology Department"
  }
});
const adminOrganizations = await request("/admin/organizations", { token: admin });
const inviteOrganization = adminOrganizations.find((item) => item.type === "LEGAL_METROLOGY_OFFICE");
assert.ok(inviteOrganization, "A seeded Legal Metrology Office is required for the Officer invite test.");
const invitedOfficerEmail = `invited-officer-${suffix}@phoenix.local`;
const invite = await request("/admin/officer-invites", {
  token: admin,
  method: "POST",
  expected: 201,
  body: {
    organizationId: inviteOrganization.id,
    email: invitedOfficerEmail,
    displayName: "Invited Officer",
    employeeId: `OFF-${suffix}`.replace(/[^A-Za-z0-9._/-]/g, "-").slice(0, 80),
    phoneNumber: "+919900001002",
    designation: "Legal Metrology Officer",
    department: "Legal Metrology Department",
    expiresInHours: 24
  }
});
assert.match(invite.referenceCode, /^OFF-[A-Z2-9]{4}(?:-[A-Z2-9]{4}){3}$/);
const invitedOfficerIdentity = {
  displayName: "Invited Officer",
  email: invitedOfficerEmail,
  employeeId: invite.intendedEmployeeId,
  phoneNumber: "+919900001002",
  designation: "Legal Metrology Officer",
  department: "Legal Metrology Department"
};
const invitedOfficer = await request("/auth/register-officer", {
  method: "POST",
  expected: 201,
  body: { referenceCode: invite.referenceCode, password, ...invitedOfficerIdentity }
});
assert.equal(invitedOfficer.user.role, "OFFICER");
assert.equal(invitedOfficer.user.organizationId, inviteOrganization.id);
await request("/auth/register-officer", {
  method: "POST",
  expected: 401,
  body: { referenceCode: invite.referenceCode, password, ...invitedOfficerIdentity }
});
const inviteRows = await request("/admin/officer-invites", { token: admin });
assert.equal(inviteRows.find((row) => row.id === invite.id)?.status, "USED");

const instrument = await request("/instruments", {
  token: owner,
  method: "POST",
  expected: 201,
  body: {
    ownerName: "Business Owner",
    establishmentName: `Phoenix Backend E2E ${suffix}`,
    type: "NON_AUTOMATIC_WEIGHING_INSTRUMENT",
    regulatoryTypeCode: "NAWI",
    manufacturer: "Phoenix Test Manufacturer",
    model: "PX-30",
    serialNumber: `PX-E2E-${suffix}`,
    maxCapacity: "30 kg",
    capacityValue: 30,
    capacityUnit: "kg",
    minimumCapacityValue: 0.2,
    verificationScaleInterval: 0.01,
    scaleInterval: 0.01,
    accuracyClass: "III",
    modelApprovalReference: "E2E-NAWI-MODEL",
    location: "Hyderabad",
    installationAddress: "Hyderabad, Telangana",
    district: "Hyderabad",
    state: "Telangana"
  }
});
assert.equal(instrument.regulatoryTypeCode, "NAWI");

await request("/instruments", {
  token: owner,
  method: "POST",
  expected: 409,
  body: {
    ownerName: "Business Owner",
    establishmentName: `Phoenix Backend E2E duplicate ${suffix}`,
    type: "NON_AUTOMATIC_WEIGHING_INSTRUMENT",
    regulatoryTypeCode: "NAWI",
    manufacturer: "Phoenix Test Manufacturer",
    model: "PX-30",
    serialNumber: instrument.serialNumber,
    maxCapacity: "30 kg",
    capacityValue: 30, capacityUnit: "kg", minimumCapacityValue: 0.2,
    verificationScaleInterval: 0.01, scaleInterval: 0.01, accuracyClass: "III",
    location: "Hyderabad", installationAddress: "Hyderabad, Telangana", district: "Hyderabad", state: "Telangana"
  }
});

const application = await request("/applications", {
  token: owner,
  method: "POST",
  expected: 201,
  body: { instrumentId: instrument.id, verificationType: "INITIAL" }
});
assert.equal(application.status, "DRAFT");

const tinyPdf = Buffer.from("%PDF-1.4\n% Phoenix E2E fixture\n%%EOF\n").toString("base64");
for (const kind of ["PURCHASE_INVOICE", "MODEL_APPROVAL"]) {
  await request(`/applications/${application.id}/documents/base64`, {
    token: owner,
    method: "POST",
    expected: 201,
    body: {
      kind,
      fileName: `${kind.toLowerCase()}-${suffix}.pdf`,
      mimeType: "application/pdf",
      contentBase64: tinyPdf
    }
  });
}

const submitted = await request(`/applications/${application.id}/submit`, { token: owner, method: "PATCH" });
assert.equal(submitted.status, "SUBMITTED");

const reviewing = await request(`/applications/${application.id}/review`, { token: officer, method: "PATCH" });
assert.equal(reviewing.status, "UNDER_REVIEW");
const documents = await request(`/applications/${application.id}/documents`, { token: officer });
assert.equal(documents.length, 2);
for (const document of documents) {
  const reviewed = await request(`/applications/${application.id}/documents/${document.id}/review`, {
    token: officer,
    method: "PATCH",
    body: { status: "ACCEPTED", reviewNote: "E2E accepted" }
  });
  assert.equal(reviewed.status, "ACCEPTED");
}

const ready = await request(`/applications/${application.id}/review/approve`, { token: officer, method: "PATCH" });
assert.equal(ready.status, "READY_TO_SCHEDULE");

const scheduled = await request(`/applications/${application.id}/schedule`, {
  token: admin,
  method: "PATCH",
  body: { scheduledFor: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString() }
});
assert.equal(scheduled.status, "SCHEDULED");
assert.equal(scheduled.ruleProfileCode, "LMGR2011_NAWI");

const eligibleOfficers = await request(`/officers?applicationId=${encodeURIComponent(application.id)}`, { token: admin });
const selectedOfficer = eligibleOfficers.find((item) => item.email === "officer@phoenix.local");
assert.ok(selectedOfficer, "Seeded officer must be eligible for the NAWI fixture jurisdiction/scope.");

const assigned = await request(`/applications/${application.id}/assign`, {
  token: admin,
  method: "PATCH",
  body: { officerId: selectedOfficer.id }
});
assert.equal(assigned.status, "ASSIGNED");

const offlineJob = await request(`/applications/${application.id}/offline-job`, { token: officer });
assert.equal(offlineJob.application.status, "ASSIGNED");
assert.ok(Array.isArray(offlineJob.ruleProfile.points) && offlineJob.ruleProfile.points.length > 0);
assert.ok(offlineJob.regulatoryPlan);

const started = await request(`/applications/${application.id}/inspection/start`, { token: officer, method: "POST", expected: 201 });
assert.ok(started.id);
const frozenPlan = await request(`/applications/${application.id}/inspection/plan`, { token: officer });
assert.equal(frozenPlan.frozen, true);
assert.ok(frozenPlan.planHash);

const completed = await request(`/applications/${application.id}/inspection/complete`, {
  token: officer,
  method: "POST",
  expected: 201,
  body: {
    serialMatched: true,
    sealChecked: true,
    visualInspectionPassed: true,
    repeatabilityPassed: true,
    eccentricLoadingPassed: true,
    discriminationPassed: true,
    notes: "Phoenix full backend E2E passing inspection",
    measurements: offlineJob.ruleProfile.points.map((point) => ({
      nominalValueKg: point.nominalValueKg,
      observedValueKg: point.nominalValueKg
    }))
  }
});
assert.equal(completed.overallResult, "PASS");

const passedApplication = await request(`/applications/${application.id}`, { token: admin });
assert.equal(passedApplication.status, "PASSED");

const adminReview = await request(`/applications/${application.id}/inspection/admin-verify`, {
  token: admin,
  method: "POST",
  expected: 201,
  body: { verificationNote: "Officer evidence and NAWI calculation results reviewed in integration test." }
});
assert.ok(adminReview.adminVerifiedAt);

const certificate = await request(`/applications/${application.id}/certificate`, {
  token: admin,
  method: "POST",
  expected: 201
});
assert.equal(certificate.status, "VALID");
assert.ok(certificate.certificateNumber.startsWith("PHX-VC-"));

const publicVerification = await request(`/certificates/${encodeURIComponent(certificate.certificateNumber)}/verify`);
assert.equal(publicVerification.status, "VALID");
const validPdf = Buffer.from(await request(`/certificates/${encodeURIComponent(certificate.certificateNumber)}/pdf`));
assert.ok(validPdf.length > 100, "Valid certificate PDF should contain data.");

const ownerNotifications = await request("/notifications", { token: owner });
assert.ok(Array.isArray(ownerNotifications));
await request("/notifications/read-all", { token: owner, method: "PATCH" });

const revoked = await request(`/certificates/${encodeURIComponent(certificate.certificateNumber)}/revoke`, {
  token: admin,
  method: "PATCH",
  body: { reason: "Phoenix backend E2E revocation test" }
});
assert.equal(revoked.status, "REVOKED");
const revokedVerification = await request(`/certificates/${encodeURIComponent(certificate.certificateNumber)}/verify`);
assert.equal(revokedVerification.status, "REVOKED");
const revokedPdf = Buffer.from(await request(`/certificates/${encodeURIComponent(certificate.certificateNumber)}/pdf`));
assert.ok(revokedPdf.length > 100, "Revoked certificate PDF should contain data.");
assert.notDeepEqual(revokedPdf, validPdf, "Revoked certificate PDF must not reuse the stale VALID issuance PDF.");

const auditIntegrity = await request("/audit/integrity", { token: admin });
assert.equal(auditIntegrity.valid, true);
assert.equal(auditIntegrity.noForks, true);

console.log(`Phoenix backend 1.0 golden-path E2E passed for ${application.id} / ${certificate.certificateNumber}.`);
