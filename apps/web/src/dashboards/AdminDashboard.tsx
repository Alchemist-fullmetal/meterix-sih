import { useEffect, useMemo, useState } from 'react';
import { WorkspaceProvider, useWorkspace } from './WorkspaceContext';
import { WorkspaceShell, type NavGroup } from './WorkspaceShell';
import { EmptyState, InstrumentTable, Page, StatusBadge } from './common';
import { Modal } from '../components/Modal';
import { fmtDate, fmtDateTime, titleCase } from '../lib/format';
import { useToast } from '../components/ToastProvider';
import { openAuthenticatedResource } from '../lib/api';
import type { Organization, PublicConfig, User } from '../types/domain';

const nav: NavGroup[] = [
  { group: 'Operations', items: [['command', 'Command Center'], ['applications', 'Applications'], ['inspections', 'Inspections'], ['instruments', 'Instruments'], ['certificates', 'Certificates']] },
  { group: 'Resources', items: [['officers', 'Officers'], ['organizations', 'LM Offices'], ['jurisdictions', 'Jurisdictions']] },
  { group: 'Regulation', items: [['regulatory', 'Regulatory Library']] },
  { group: 'System', items: [['audit', 'Audit & Security']] },
];

type ModalState =
  | { type: 'documents'; applicationId: string }
  | { type: 'verification'; applicationId: string }
  | { type: 'return'; applicationId: string }
  | { type: 'schedule'; applicationId: string }
  | { type: 'assign'; applicationId: string }
  | { type: 'revoke'; certificateNumber: string }
  | { type: 'organization' }
  | { type: 'user' }
  | { type: 'invite' }
  | { type: 'scopes'; organization: Organization }
  | null;

function DocumentsReviewModal({ applicationId, onClose }: { applicationId: string; onClose: () => void }) {
  const { request, refresh } = useWorkspace();
  const { toast } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [rejectingDocumentId, setRejectingDocumentId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const load = () => request<any[]>(`/api/applications/${encodeURIComponent(applicationId)}/document-checklist`).then(setRows);
  useEffect(() => { load().catch((e) => toast(e instanceof Error ? e.message : 'Unable to load documents.', 'error')); }, [applicationId]);

  async function review(documentId: string, status: 'ACCEPTED' | 'REJECTED', reviewNote?: string) {
    const note = reviewNote?.trim();
    if (status === 'REJECTED' && !note) {
      setRejectingDocumentId(documentId);
      setRejectReason('');
      return;
    }
    setBusy(true);
    try {
      await request(`/api/applications/${encodeURIComponent(applicationId)}/documents/${encodeURIComponent(documentId)}/review`, { method: 'PATCH', body: { status, ...(note ? { reviewNote: note } : {}) } });
      setRejectingDocumentId(null);
      setRejectReason('');
      await load();
      toast(`Document ${status === 'ACCEPTED' ? 'accepted' : 'rejected'}.`, status === 'ACCEPTED' ? 'success' : 'error');
      await refresh();
    } catch (error) { toast(error instanceof Error ? error.message : 'Document review failed.', 'error'); }
    finally { setBusy(false); }
  }

  async function approve() {
    setBusy(true);
    try {
      await request(`/api/applications/${encodeURIComponent(applicationId)}/review/approve`, { method: 'PATCH' });
      toast('Scrutiny approved. Application is ready to schedule.', 'success');
      await refresh(); onClose();
    } catch (error) { toast(error instanceof Error ? error.message : 'Application cannot be approved yet.', 'error'); }
    finally { setBusy(false); }
  }

  return <Modal title="Application scrutiny" subtitle={applicationId} className="wide" onClose={onClose}>
    <div className="notice">Required documents must be accepted before scrutiny can be approved. Rejected or missing documents keep the application in review.</div>
    <div className="table-wrap" style={{ marginTop: 16 }}><table className="table"><thead><tr><th>Requirement</th><th>Required</th><th>Status</th><th>File</th><th>Review</th></tr></thead><tbody>{rows.map((row) => <tr key={row.kind}>
      <td><strong>{titleCase(row.kind)}</strong></td><td>{row.required ? 'Yes' : 'No'}</td><td><StatusBadge status={row.status} /></td>
      <td>{row.document ? <button className="btn btn-soft btn-sm" type="button" onClick={() => void openAuthenticatedResource(`/api/applications/${encodeURIComponent(applicationId)}/documents/${encodeURIComponent(row.document.id)}/content`)}>Open</button> : '—'}</td>
      <td>{row.document ? <div className="row-actions"><button className="btn btn-soft btn-sm" disabled={busy || row.status === 'ACCEPTED'} onClick={() => void review(row.document.id, 'ACCEPTED')}>Accept</button><button className="btn btn-danger btn-sm" disabled={busy || row.status === 'REJECTED'} onClick={() => void review(row.document.id, 'REJECTED')}>Reject</button></div> : 'Awaiting upload'}</td>
    </tr>)}</tbody></table></div>
    {rejectingDocumentId ? <form className="panel" style={{ marginTop: 14 }} onSubmit={(event) => { event.preventDefault(); void review(rejectingDocumentId, 'REJECTED', rejectReason); }}><div className="field"><label>Reason for rejecting this document</label><textarea autoFocus value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} required placeholder="State what must be corrected or replaced." /></div><div className="form-actions"><button className="btn btn-soft" type="button" disabled={busy} onClick={() => { setRejectingDocumentId(null); setRejectReason(''); }}>Cancel</button><button className="btn btn-danger" type="submit" disabled={busy || !rejectReason.trim()}>Reject document</button></div></form> : null}
    <div className="form-actions"><button className="btn btn-primary" disabled={busy} onClick={() => void approve()}>{busy ? 'Working…' : 'Approve scrutiny'}</button></div>
  </Modal>;
}

function reviewValue(value: unknown): string {
  if (value == null || value === '') return '—';
  if (Array.isArray(value)) return value.map(reviewValue).join(', ');
  if (typeof value === 'object') return Object.entries(value as Record<string, unknown>).map(([key, item]) => `${titleCase(key)}: ${reviewValue(item)}`).join(' · ');
  return String(value);
}

function evaluationSummary(evaluation: Record<string, unknown> | undefined) {
  const raw = (evaluation as any)?.measurementSummary;
  const rows = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return rows.slice(0, 3).map((row: any) => {
    if (row?.spread != null) return `${row.label || row.metric || 'Spread'}: ${Number(row.spread).toFixed(6)}`;
    if (row?.difference != null) return `${row.label || row.metric || 'Difference'}: ${Number(row.difference).toFixed(6)}${row.percentError == null ? '' : ` · ${Number(row.percentError).toFixed(4)}%`}`;
    return reviewValue(row);
  });
}

function VerificationReviewModal({ applicationId, onClose }: { applicationId: string; onClose: () => void }) {
  const { request, refresh } = useWorkspace();
  const { toast } = useToast();
  const [review, setReview] = useState<any | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => setReview(await request<any>(`/api/applications/${encodeURIComponent(applicationId)}/inspection/admin-review`));
  useEffect(() => { load().catch((error) => toast(error instanceof Error ? error.message : 'Unable to load verification review.', 'error')); }, [applicationId]);

  async function confirmReview() {
    if (!note.trim()) return toast('Enter an administrative verification note before confirming.', 'error');
    setBusy(true);
    try {
      await request(`/api/applications/${encodeURIComponent(applicationId)}/inspection/admin-verify`, { method: 'POST', body: { verificationNote: note.trim() } });
      toast('Administrative verification confirmed.', 'success');
      await load(); await refresh();
    } catch (error) { toast(error instanceof Error ? error.message : 'Administrative verification failed.', 'error'); }
    finally { setBusy(false); }
  }

  async function issue() {
    setBusy(true);
    try {
      await request(`/api/applications/${encodeURIComponent(applicationId)}/certificate`, { method: 'POST' });
      toast('Certificate issued from the administratively verified record.', 'success');
      await refresh(); onClose();
    } catch (error) { toast(error instanceof Error ? error.message : 'Certificate issuance failed.', 'error'); }
    finally { setBusy(false); }
  }

  if (!review) return <Modal title="Administrative verification review" subtitle={applicationId} className="wide" onClose={onClose}><div className="notice">Loading Officer evidence, test calculations and regulatory results…</div></Modal>;
  const inspection = review.inspection || {};
  const tests = Array.isArray(inspection.dynamicTestResults) ? inspection.dynamicTestResults : [];
  const nawiMeasurements = Array.isArray(inspection.measurements) ? inspection.measurements : [];
  const evidence = Array.isArray(inspection.evidence) ? inspection.evidence : [];
  const planTests = Array.isArray(review.regulatoryPlan?.tests) ? review.regulatoryPlan.tests : [];
  const criteriaFor = (code: string) => planTests.find((test: any) => test.code === code)?.criteria || [];
  const documentsReady = Boolean(review.documentsReady);
  const verified = Boolean(inspection.adminVerifiedAt);

  return <Modal title="Administrative verification review" subtitle={applicationId} className="wide" onClose={onClose}>
    <div className={`notice ${documentsReady ? 'success' : 'error'}`}><strong>{documentsReady ? 'Application evidence accepted' : 'Required documents are not ready'}</strong><div>Officer result: {inspection.overallResult || '—'} · Officer: {inspection.officerName || inspection.officerId || '—'} · Decision: {inspection.decisionMode || 'Automatic evaluator'}</div></div>
    <div className="review-list" style={{ marginTop: 14 }}>
      <div className="review-item"><span>Inspection completed</span><strong>{fmtDateTime(inspection.completedAt)}</strong></div>
      <div className="review-item"><span>Officer decision basis</span><strong>{inspection.decisionReason || 'Server-evaluated NAWI result'}</strong></div>
      <div className="review-item"><span>Inspection evidence files</span><strong>{evidence.length}</strong></div>
      <div className="review-item"><span>Administrative verification</span><strong>{verified ? `${inspection.adminVerifierName || 'Administrator'} · ${fmtDateTime(inspection.adminVerifiedAt)}` : 'Pending'}</strong></div>
    </div>

    <section className="panel" style={{ marginTop: 16 }}><div className="panel-head"><div><h3>Test cases & calculations</h3><p>Review the Officer's captured inputs, calculated evidence and source-linked criteria before confirming the verification.</p></div></div>
      {tests.length ? <div className="table-wrap"><table className="table"><thead><tr><th>Test</th><th>Result</th><th>Captured inputs</th><th>Calculated evidence</th><th>Criteria/source</th></tr></thead><tbody>{tests.map((test: any) => {
        const calculations = evaluationSummary(test.evaluation);
        const criteria = criteriaFor(test.testCode);
        return <tr key={test.id || test.testCode}><td><strong>{test.testName}</strong><br/><span className="small mono">{test.testCode}</span></td><td><StatusBadge status={test.resultStatus} /></td><td><div className="small">{Object.entries(test.inputs || {}).map(([key, value]) => <div key={key}><strong>{titleCase(key)}:</strong> {reviewValue(value)}</div>)}</div></td><td>{calculations.length ? calculations.map((line) => <div className="small" key={line}>{line}</div>) : <span className="small muted">No derived numeric summary</span>}</td><td>{criteria.length ? criteria.slice(0, 3).map((criterion: any) => <div className="small" key={`${test.testCode}-${criterion.code}`}><strong>{criterion.criterion || titleCase(criterion.code)}</strong>{criterion.limit && Object.keys(criterion.limit).length ? ` · ${reviewValue(criterion.limit)}` : ''}{criterion.sourceLocator ? <><br/><span className="muted">{criterion.sourceLocator}</span></> : null}</div>) : <span className="small muted">{test.sourceLocator || 'Officer-observed requirement'}</span>}</td></tr>;
      })}</tbody></table></div> : nawiMeasurements.length ? <div className="table-wrap"><table className="table"><thead><tr><th>Load</th><th>Observed</th><th>Error</th><th>Permitted</th><th>Result</th></tr></thead><tbody>{nawiMeasurements.map((row: any) => <tr key={row.id}><td>{row.nominalValueKg} kg</td><td>{row.observedValueKg} kg</td><td>{row.errorGrams} g</td><td>±{row.allowedErrorGrams} g</td><td><StatusBadge status={row.passed ? 'PASS' : 'FAIL'} /></td></tr>)}</tbody></table></div> : <EmptyState title="No test calculations" copy="No quantitative results were returned for this inspection." />}
    </section>

    <section className="panel" style={{ marginTop: 16 }}><div className="panel-head"><div><h3>Officer evidence</h3><p>Open the captured field evidence before administrative confirmation.</p></div></div>{evidence.length ? <div className="table-wrap"><table className="table"><thead><tr><th>Kind</th><th>File</th><th>Captured</th><th>Integrity</th><th>Open</th></tr></thead><tbody>{evidence.map((item: any) => <tr key={item.id}><td>{titleCase(item.kind)}</td><td>{item.originalFilename}</td><td>{fmtDateTime(item.capturedAt || item.uploadedAt)}</td><td className="mono small">{item.sha256 ? `${item.sha256.slice(0, 14)}…` : '—'}</td><td><button className="btn btn-soft btn-sm" onClick={() => void openAuthenticatedResource(`/api/applications/${encodeURIComponent(applicationId)}/inspection/evidence/${encodeURIComponent(item.id)}/content`)}>Open</button></td></tr>)}</tbody></table></div> : <div className="notice">No field evidence files were uploaded for this inspection.</div>}</section>

    {verified ? <div className="notice success" style={{ marginTop: 16 }}><strong>Administrative verification complete</strong><div>{inspection.adminVerificationNote || 'Verified against Officer evidence and calculations.'}</div></div> : <div className="field" style={{ marginTop: 16 }}><label>Administrative verification note</label><textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Confirm that documents, Officer evidence, calculations and the final PASS basis were reviewed." /></div>}
    <div className="form-actions">{!verified ? <button className="btn btn-primary" disabled={busy || !documentsReady || !note.trim()} onClick={() => void confirmReview()}>{busy ? 'Working…' : 'Confirm administrative verification'}</button> : <button className="btn btn-primary" disabled={busy} onClick={() => void issue()}>{busy ? 'Issuing…' : 'Issue certificate'}</button>}</div>
  </Modal>;
}

function ApplicationActionModal({ state, onClose }: { state: Exclude<ModalState, null | { type: 'documents' } | { type: 'verification' } | { type: 'organization' } | { type: 'user' } | { type: 'invite' } | { type: 'scopes' }>; onClose: () => void }) {
  const { request, refresh } = useWorkspace();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [officers, setOfficers] = useState<any[]>([]);
  useEffect(() => {
    if (state.type === 'assign') request<any[]>(`/api/officers?applicationId=${encodeURIComponent(state.applicationId)}`).then(setOfficers).catch((e) => toast(e instanceof Error ? e.message : 'Unable to load eligible officers.', 'error'));
  }, [state.type]);

  const title = state.type === 'return' ? 'Return for correction' : state.type === 'schedule' ? 'Schedule inspection' : state.type === 'assign' ? 'Assign verification officer' : 'Revoke certificate';
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      if (state.type === 'return') await request(`/api/applications/${encodeURIComponent(state.applicationId)}/review/return`, { method: 'PATCH', body: { reason: String(form.get('reason') || '') } });
      if (state.type === 'schedule') await request(`/api/applications/${encodeURIComponent(state.applicationId)}/schedule`, { method: 'PATCH', body: { scheduledFor: new Date(String(form.get('scheduledFor'))).toISOString() } });
      if (state.type === 'assign') await request(`/api/applications/${encodeURIComponent(state.applicationId)}/assign`, { method: 'PATCH', body: { officerId: String(form.get('officerId') || '') } });
      if (state.type === 'revoke') await request(`/api/certificates/${encodeURIComponent(state.certificateNumber)}/revoke`, { method: 'PATCH', body: { reason: String(form.get('reason') || '') } });
      toast('Saved.', 'success'); await refresh(); onClose();
    } catch (error) { toast(error instanceof Error ? error.message : 'Action failed.', 'error'); }
    finally { setBusy(false); }
  }
  return <Modal title={title} onClose={onClose}><form className="form" onSubmit={submit}>
    {state.type === 'return' || state.type === 'revoke' ? <div className="field"><label>Reason</label><textarea name="reason" required /></div> : null}
    {state.type === 'schedule' ? <div className="field"><label>Inspection date & time</label><input type="datetime-local" name="scheduledFor" required /></div> : null}
    {state.type === 'assign' ? <div className="field"><label>Eligible verification professional</label><select name="officerId" required><option value="">Select officer</option>{officers.map((officer) => <option key={officer.id} value={officer.id}>{officer.displayName} · {officer.organizationName}</option>)}</select><small>Only officers whose organization has an active verification scope for this instrument are listed.</small></div> : null}
    <div className="form-actions"><button className="btn btn-primary" disabled={busy || (state.type === 'assign' && !officers.length)}>{busy ? 'Saving…' : 'Confirm'}</button></div>
  </form></Modal>;
}

function CreateOrganizationModal({ onClose }: { onClose: () => void }) {
  const { request, refresh, organization } = useWorkspace();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true);
    const f = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await request('/api/admin/organizations', { method: 'POST', body: { name: f.name, address: f.address, district: f.district, state: f.state } });
      toast('Managed organization created.', 'success'); await refresh(); onClose();
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to create organization.', 'error'); }
    finally { setBusy(false); }
  }
  return <Modal title="Add Legal Metrology Office" onClose={onClose}><form className="form" onSubmit={submit}><div className="form-grid">
    <div className="field full"><label>Name</label><input name="name" required /></div>
    <div className="field"><label>District</label><input name="district" defaultValue={organization?.district || ''} required /></div>
    <div className="field"><label>State</label><input name="state" defaultValue={organization?.state || ''} required /></div>
    <div className="field full"><label>Address</label><textarea name="address" required /></div>
  </div><div className="form-actions"><button className="btn btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create organization'}</button></div></form></Modal>;
}

function CreateUserModal({ onClose }: { onClose: () => void }) {
  const { data, request, refresh } = useWorkspace();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const eligibleOrganizations = data.organizations.filter((org) => org.active !== false && org.jurisdictionStatus === 'ASSIGNED' && org.type === 'LEGAL_METROLOGY_OFFICE');
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = Object.fromEntries(new FormData(event.currentTarget));
    if (String(f.password || '') !== String(f.confirmPassword || '')) {
      toast('Temporary password and confirmation do not match.', 'error');
      return;
    }
    setBusy(true);
    try {
      await request('/api/admin/users', {
        method: 'POST',
        body: {
          email: f.email,
          displayName: f.displayName,
          password: f.password,
          organizationId: f.organizationId,
          employeeId: f.employeeId,
          phoneNumber: f.phoneNumber,
          designation: f.designation,
          department: f.department,
        },
      });
      toast('Administrator account created with verified official identity.', 'success'); await refresh(); onClose();
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to create account.', 'error'); }
    finally { setBusy(false); }
  }
  return <Modal title="Create additional administrator" subtitle="Officer accounts must use an identity-bound registration code." onClose={onClose}><form className="form" onSubmit={submit}><div className="form-grid">
    <div className="field"><label>Full legal name</label><input name="displayName" minLength={2} maxLength={120} required /></div>
    <div className="field"><label>Employee / Service ID</label><input name="employeeId" minLength={3} maxLength={80} pattern="[A-Za-z0-9][A-Za-z0-9._/-]{2,79}" required /></div>
    <div className="field"><label>Official email</label><input name="email" type="email" required /></div>
    <div className="field"><label>Official phone number</label><input name="phoneNumber" type="tel" maxLength={25} pattern="\+?[0-9 ()-]{7,25}" placeholder="+919000000001" required /></div>
    <div className="field"><label>Designation</label><input name="designation" minLength={2} maxLength={120} placeholder="Deputy Controller of Legal Metrology" required /></div>
    <div className="field"><label>Department</label><input name="department" minLength={2} maxLength={160} defaultValue="Legal Metrology Department" required /></div>
    <div className="field full"><label>Legal Metrology Office</label><select name="organizationId" required><option value="">Select</option>{eligibleOrganizations.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}</select><small>Additional administrators must belong to an assigned Legal Metrology Office.</small></div>
    <div className="field"><label>Temporary password</label><input name="password" type="password" minLength={10} maxLength={128} required /></div>
    <div className="field"><label>Confirm temporary password</label><input name="confirmPassword" type="password" minLength={10} maxLength={128} required /></div>
    <div className="field full"><small>At least 10 characters with upper-case, lower-case and a number.</small></div>
  </div><div className="form-actions"><button className="btn btn-primary" disabled={busy || !eligibleOrganizations.length}>{busy ? 'Creating…' : 'Create administrator'}</button></div></form></Modal>;
}

function OfficerInviteModal({ onClose }: { onClose: () => void }) {
  const { data, request } = useWorkspace();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<any | null>(null);
  const [invites, setInvites] = useState<any[]>([]);
  const eligibleOrganizations = data.organizations.filter((org) => org.type === 'LEGAL_METROLOGY_OFFICE' && org.active !== false && org.jurisdictionStatus === 'ASSIGNED');

  async function loadInvites() {
    try { setInvites(await request<any[]>('/api/admin/officer-invites')); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to load officer registration codes.', 'error'); }
  }
  useEffect(() => { void loadInvites(); }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const f = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const result = await request<any>('/api/admin/officer-invites', {
        method: 'POST',
        body: {
          organizationId: f.organizationId,
          email: String(f.email || '').trim(),
          displayName: f.displayName,
          employeeId: f.employeeId,
          phoneNumber: f.phoneNumber,
          designation: f.designation,
          department: f.department,
          expiresInHours: Number(f.expiresInHours || 72),
        },
      });
      setCreated(result);
      toast('Identity-bound, single-use officer registration code created.', 'success');
      await loadInvites();
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to create officer registration code.', 'error'); }
    finally { setBusy(false); }
  }

  async function revoke(id: string) {
    setBusy(true);
    try {
      await request(`/api/admin/officer-invites/${encodeURIComponent(id)}/revoke`, { method: 'PATCH' });
      toast('Officer registration code revoked.', 'success');
      await loadInvites();
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to revoke registration code.', 'error'); }
    finally { setBusy(false); }
  }

  async function copyCode() {
    if (!created?.referenceCode) return;
    try { await navigator.clipboard.writeText(created.referenceCode); toast('Registration code copied.', 'success'); }
    catch { toast('Copy failed. Select the code and copy it manually.', 'error'); }
  }

  return <Modal title="Officer registration code" subtitle="Bind one official identity to one authorized verification organization." className="wide" onClose={onClose}>
    <div className="notice">The plaintext code is shown only once. The server stores its hash. It expires, is single-use, and the registering officer must exactly match the official identity entered below.</div>
    <form className="form" onSubmit={submit} style={{ marginTop: 16 }}>
      <div className="form-grid">
        <div className="field full"><label>Legal Metrology Office</label><select name="organizationId" required><option value="">Select organization</option>{eligibleOrganizations.map((org) => <option key={org.id} value={org.id}>{org.name} · {titleCase(org.type)}</option>)}</select></div>
        <div className="field"><label>Officer full legal name</label><input name="displayName" minLength={2} maxLength={120} required /></div>
        <div className="field"><label>Employee / Service ID</label><input name="employeeId" minLength={3} maxLength={80} pattern="[A-Za-z0-9][A-Za-z0-9._/-]{2,79}" required /></div>
        <div className="field"><label>Official email</label><input name="email" type="email" required /></div>
        <div className="field"><label>Official phone number</label><input name="phoneNumber" type="tel" maxLength={25} pattern="\+?[0-9 ()-]{7,25}" placeholder="+919000000001" required /></div>
        <div className="field"><label>Designation</label><input name="designation" minLength={2} maxLength={120} placeholder="Legal Metrology Officer" required /></div>
        <div className="field"><label>Department</label><input name="department" minLength={2} maxLength={160} defaultValue="Legal Metrology Department" required /></div>
        <div className="field"><label>Expires in</label><select name="expiresInHours" defaultValue="72"><option value="24">24 hours</option><option value="72">72 hours</option><option value="168">7 days</option></select></div>
      </div>
      <div className="form-actions"><button className="btn btn-primary" disabled={busy || !eligibleOrganizations.length}>{busy ? 'Creating…' : 'Generate identity-bound code'}</button></div>
    </form>
    {!eligibleOrganizations.length ? <div className="notice error" style={{ marginTop: 12 }}>Create an assigned Legal Metrology Office before generating an officer code.</div> : null}
    {created ? <section className="panel" style={{ marginTop: 18 }}>
      <div className="panel-head"><div><h3>Share this code with the authorized officer</h3><p>{created.intendedDisplayName} · {created.intendedEmployeeId} · {created.organizationName} · {created.intendedEmail}</p></div></div>
      <div className="invite-code-row"><code className="invite-code">{created.referenceCode}</code><button className="btn btn-soft btn-sm" type="button" onClick={() => void copyCode()}>Copy</button></div>
      <p className="small muted">Expires {fmtDateTime(created.expiresAt)}. The full code cannot be recovered from the server after this response.</p>
    </section> : null}
    <section className="panel" style={{ marginTop: 18 }}>
      <div className="panel-head"><div><h3>Recent registration codes</h3><p>Only identity metadata and code status are retained; plaintext codes are not.</p></div></div>
      {invites.length ? <div className="table-wrap"><table className="table"><thead><tr><th>Officer</th><th>Organization</th><th>Identity</th><th>Status</th><th>Expires</th><th>Action</th></tr></thead><tbody>{invites.map((invite) => <tr key={invite.id}><td><strong>{invite.intendedDisplayName || '—'}</strong><br/><span className="small">{invite.intendedEmail || '—'}</span></td><td>{invite.organizationName}</td><td><span className="mono small">{invite.intendedEmployeeId || '—'}</span><br/><span className="small">{invite.intendedDesignation || '—'}</span></td><td><StatusBadge status={invite.status} /></td><td>{fmtDateTime(invite.expiresAt)}</td><td>{invite.status === 'ACTIVE' ? <button className="btn btn-danger btn-sm" type="button" disabled={busy} onClick={() => void revoke(invite.id)}>Revoke</button> : '—'}</td></tr>)}</tbody></table></div> : <EmptyState title="No registration codes" copy="Generate a code when an authorized officer needs to create an account." />}
    </section>
  </Modal>;
}

function VerificationScopeModal({ organization, onClose }: { organization: Organization; onClose: () => void }) {
  const { config, request, refresh } = useWorkspace();
  const { toast } = useToast();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    request<any[]>(`/api/admin/organizations/${encodeURIComponent(organization.id)}/verification-scopes`).then((rows) => setSelected(new Set(rows.filter((r) => r.canVerify).map((r) => r.instrumentType)))).catch((e) => toast(e instanceof Error ? e.message : 'Unable to load verification scopes.', 'error')).finally(() => setBusy(false));
  }, [organization.id]);
  function toggle(code: string) { setSelected((current) => { const next = new Set(current); next.has(code) ? next.delete(code) : next.add(code); return next; }); }
  async function save() {
    setBusy(true);
    try {
      await request(`/api/admin/organizations/${encodeURIComponent(organization.id)}/verification-scopes`, { method: 'PATCH', body: { instrumentTypeCodes: [...selected] } });
      toast('Verification scopes updated.', 'success'); await refresh(); onClose();
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to update verification scopes.', 'error'); }
    finally { setBusy(false); }
  }
  return <Modal title="Verification scope" subtitle={`${organization.name} · ${organization.district}, ${organization.state}`} className="wide" onClose={onClose}>
    <div className="notice">These scopes control which instrument families officers in this organization may review and inspect. No scope means the organization cannot be assigned verification work.</div>
    <div className="scope-grid" style={{ marginTop: 16 }}>{config.instrumentSchemas.map((schema) => <label className="checkline scope-option" key={schema.code}><input type="checkbox" checked={selected.has(schema.code)} onChange={() => toggle(schema.code)} /><span><strong>{schema.name}</strong><small className="muted">{schema.code}{schema.rulePack ? ` · ${schema.rulePack.status}` : ''}</small></span></label>)}</div>
    <div className="form-actions"><button className="btn btn-primary" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : `Save ${selected.size} scope${selected.size === 1 ? '' : 's'}`}</button></div>
  </Modal>;
}

function AdminWorkspace({ onLogout }: { onLogout: () => void }) {
  const [tab, setTab] = useState('command');
  const [modal, setModal] = useState<ModalState>(null);
  const { data, user, instrumentById, request, refresh } = useWorkspace();
  const { toast } = useToast();

  const counts = useMemo(() => ({
    submitted: data.applications.filter((a) => a.status === 'SUBMITTED').length,
    review: data.applications.filter((a) => a.status === 'UNDER_REVIEW').length,
    scheduled: data.applications.filter((a) => ['READY_TO_SCHEDULE', 'SCHEDULED'].includes(a.status)).length,
    field: data.applications.filter((a) => ['ASSIGNED', 'INSPECTION_IN_PROGRESS', 'INSPECTION_COMPLETED'].includes(a.status)).length,
    certified: data.applications.filter((a) => a.status === 'CERTIFIED').length,
  }), [data.applications]);

  async function beginReview(id: string) { try { await request(`/api/applications/${encodeURIComponent(id)}/review`, { method: 'PATCH' }); toast('Scrutiny started.', 'success'); await refresh(); } catch (e) { toast(e instanceof Error ? e.message : 'Unable to start review.', 'error'); } }
  async function assignPendingOrganization(org: Organization) {
    if (!user.jurisdictionId) return toast('Your administrator account has no jurisdiction.', 'error');
    try { await request(`/api/admin/organizations/${encodeURIComponent(org.id)}/jurisdiction`, { method: 'PATCH', body: { jurisdictionId: user.jurisdictionId } }); toast('Jurisdiction assigned.', 'success'); await refresh(); } catch (e) { toast(e instanceof Error ? e.message : 'Jurisdiction assignment failed.', 'error'); }
  }

  function applicationActions(a: any) {
    return <div className="row-actions">
      {a.status === 'SUBMITTED' ? <button className="btn btn-primary btn-sm" onClick={() => void beginReview(a.id)}>Start scrutiny</button> : null}
      {a.status === 'UNDER_REVIEW' ? <><button className="btn btn-primary btn-sm" onClick={() => setModal({ type: 'documents', applicationId: a.id })}>Review documents</button><button className="btn btn-danger btn-sm" onClick={() => setModal({ type: 'return', applicationId: a.id })}>Return</button></> : null}
      {a.status === 'READY_TO_SCHEDULE' ? <button className="btn btn-primary btn-sm" onClick={() => setModal({ type: 'schedule', applicationId: a.id })}>Schedule</button> : null}
      {a.status === 'SCHEDULED' ? <button className="btn btn-primary btn-sm" onClick={() => setModal({ type: 'assign', applicationId: a.id })}>Assign officer</button> : null}
      {a.status === 'PASSED' ? <button className="btn btn-primary btn-sm" onClick={() => setModal({ type: 'verification', applicationId: a.id })}>Review verification</button> : null}
      {!['SUBMITTED','UNDER_REVIEW','READY_TO_SCHEDULE','SCHEDULED','PASSED'].includes(a.status) ? <span className="small muted">No admin action</span> : null}
    </div>;
  }

  let content: React.ReactNode;
  if (tab === 'applications') content = <Page title="Applications" subtitle="Scrutiny, scheduling and assignment are server-controlled.">{data.applications.length ? <div className="table-wrap"><table className="table"><thead><tr><th>Application</th><th>Instrument</th><th>Type</th><th>Status</th><th>Schedule</th><th>Verifier</th><th>Actions</th></tr></thead><tbody>{data.applications.map((a) => <tr key={a.id}><td><strong>{a.id}</strong><br /><span className="small muted">v{a.version || 1}</span></td><td>{instrumentById(a.instrumentId)?.serialNumber || a.instrumentSerial || a.instrumentId}</td><td>{titleCase(a.verificationType)}</td><td><StatusBadge status={a.status} /></td><td>{fmtDateTime(a.scheduledFor)}</td><td>{a.assignedOfficerName || '—'}</td><td>{applicationActions(a)}</td></tr>)}</tbody></table></div> : <EmptyState title="No applications" copy="Submitted verification applications in your jurisdiction will appear here." />}</Page>;
  else if (tab === 'inspections') content = <Page title="Inspections" subtitle="Field inspection records in this jurisdiction.">{data.inspections.length ? <div className="table-wrap"><table className="table"><thead><tr><th>Inspection</th><th>Application</th><th>Officer</th><th>Started</th><th>Completed</th><th>Result</th><th>Rule pack</th></tr></thead><tbody>{data.inspections.map((i) => <tr key={i.id}><td><strong>{i.id}</strong></td><td>{i.applicationId}</td><td>{i.officerName || i.officerId}</td><td>{fmtDateTime(i.startedAt)}</td><td>{fmtDateTime(i.completedAt)}</td><td><StatusBadge status={i.overallResult || (i.completedAt ? 'INSPECTION_COMPLETED' : 'INSPECTION_IN_PROGRESS')} /></td><td>{i.ruleProfileCode || '—'}{i.ruleProfileVersion ? ` · ${i.ruleProfileVersion}` : ''}</td></tr>)}</tbody></table></div> : <EmptyState title="No inspection records" copy="Assigned inspections appear once an officer starts field work." />}</Page>;
  else if (tab === 'instruments') content = <Page title="Instruments" subtitle="Registered instruments in the administrative jurisdiction.">{data.instruments.length ? <InstrumentTable rows={data.instruments} actions={false} schemaFor={(code) => ({ name: code })} /> : <EmptyState title="No instruments" copy="No instruments are registered in this jurisdiction." />}</Page>;
  else if (tab === 'certificates') content = <Page title="Certificates" subtitle="Issued verification certificates and revocation controls.">{data.certificates.length ? <div className="table-wrap"><table className="table"><thead><tr><th>Certificate</th><th>Instrument</th><th>Issued</th><th>Valid until</th><th>Status</th><th>Actions</th></tr></thead><tbody>{data.certificates.map((c) => <tr key={c.id}><td><strong>{c.certificateNumber}</strong></td><td>{c.instrumentSerial || c.instrumentId}</td><td>{fmtDate(c.issuedAt)}</td><td>{fmtDate(c.validUntil)}</td><td><StatusBadge status={c.status} /></td><td><div className="row-actions"><a className="btn btn-soft btn-sm" href={`/verify/${encodeURIComponent(c.certificateNumber)}`} target="_blank" rel="noreferrer">Verify</a>{c.status !== 'REVOKED' ? <button className="btn btn-danger btn-sm" onClick={() => setModal({ type: 'revoke', certificateNumber: c.certificateNumber })}>Revoke</button> : null}</div></td></tr>)}</tbody></table></div> : <EmptyState title="No certificates" copy="Certificates appear after an authorized PASS and administrative issuance." />}</Page>;
  else if (tab === 'officers') content = <Page title="Officers & Administrators" subtitle="Officer accounts use identity-bound registration codes; additional administrators are provisioned by an existing administrator." actions={<div className="row-actions"><button className="btn btn-primary" onClick={() => setModal({ type: 'invite' })}>+ Officer registration code</button><button className="btn btn-soft" onClick={() => setModal({ type: 'user' })}>+ Administrator</button></div>}>{data.users.length ? <div className="table-wrap"><table className="table"><thead><tr><th>Name</th><th>Role</th><th>Organization</th><th>Email</th><th>Status</th></tr></thead><tbody>{data.users.map((u) => <tr key={u.id}><td><strong>{u.displayName}</strong></td><td>{titleCase(u.role)}</td><td>{u.organizationName}</td><td>{u.email}</td><td><StatusBadge status={u.active === false ? 'DISABLED' : 'ACTIVE'} /></td></tr>)}</tbody></table></div> : <EmptyState title="No privileged users" copy="Generate an officer registration code or provision an additional administrator after the target Legal Metrology Office exists." />}</Page>;
  else if (tab === 'organizations') content = <Page title="Legal Metrology Offices" subtitle="Managed Legal Metrology Offices and their instrument authorization scopes." actions={<button className="btn btn-primary" onClick={() => setModal({ type: 'organization' })}>+ Add organization</button>}><div className="table-wrap"><table className="table"><thead><tr><th>Organization</th><th>Type</th><th>Location</th><th>Jurisdiction</th><th>Verification scope</th></tr></thead><tbody>{data.organizations.filter((o) => o.type !== 'BUSINESS').map((o) => <tr key={o.id}><td><strong>{o.name}</strong></td><td>{titleCase(o.type)}</td><td>{o.district}, {o.state}</td><td><StatusBadge status={o.jurisdictionStatus || 'PENDING_ASSIGNMENT'} /></td><td><button className="btn btn-soft btn-sm" onClick={() => setModal({ type: 'scopes', organization: o })}>Configure instrument scope</button></td></tr>)}</tbody></table></div>{!data.organizations.some((o) => o.type !== 'BUSINESS') ? <EmptyState title="No managed organizations" copy="Create a Legal Metrology Office before provisioning officers." /> : null}</Page>;
  else if (tab === 'jurisdictions') content = <Page title="Jurisdictions" subtitle="Server-controlled administrative scope.">{data.pendingOrganizations.length ? <section className="panel"><div className="panel-head"><div><h2>Pending business assignments</h2><p>Businesses in your state that still require jurisdiction assignment.</p></div></div><div className="table-wrap"><table className="table"><thead><tr><th>Business</th><th>District</th><th>State</th><th>Action</th></tr></thead><tbody>{data.pendingOrganizations.map((o) => <tr key={o.id}><td><strong>{o.name}</strong></td><td>{o.district}</td><td>{o.state}</td><td><button className="btn btn-primary btn-sm" onClick={() => void assignPendingOrganization(o)} disabled={!user.jurisdictionId || o.district.toLowerCase() !== (data.jurisdictions.find((j) => j.id === user.jurisdictionId)?.district || '').toLowerCase()}>Assign my jurisdiction</button></td></tr>)}</tbody></table></div></section> : null}<section className="panel"><div className="table-wrap"><table className="table"><thead><tr><th>Code</th><th>Name</th><th>District</th><th>State</th><th>Status</th></tr></thead><tbody>{data.jurisdictions.map((j) => <tr key={j.id}><td className="mono">{j.code}</td><td><strong>{j.name}</strong></td><td>{j.district}</td><td>{j.state}</td><td><StatusBadge status={j.active ? 'ACTIVE' : 'DISABLED'} /></td></tr>)}</tbody></table></div></section></Page>;
  else if (tab === 'regulatory') {
    const operationalPacks = data.regulatoryCoverage.filter((r) => r.rulePackCode && r.rulePackStatus === 'ACTIVE');
    const autoPacks = operationalPacks.filter((r) => r.code === 'NAWI' || r.serverEvaluatorReady);
    const humanPacks = operationalPacks.filter((r) => r.code !== 'NAWI' && !r.serverEvaluatorReady);
    const directFamilies = data.regulatoryCoverage.filter((r) => ['MEASURE', 'WEIGHING_INSTRUMENT', 'MEASURING_INSTRUMENT'].includes(r.itemKind));
    const baseCatalogue = data.regulatoryCoverage.filter((r) => !['RADAR_SPEED', 'GAS_METERS', 'MOISTURE_METERS', 'EVIDENTIAL_BREATH_ANALYSER', 'CONTINUOUS_ELECTRICAL_THERMOMETER'].includes(r.code));

    content = <Page title="Regulatory Library" subtitle="Structured Legal Metrology coverage and rule pack execution status.">
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Operational Regulatory Metrics</h2>
            <p>Verification engine execution readiness across Indian Legal Metrology families.</p>
          </div>
        </div>
        <div className="kpis">
          <div className="kpi"><span>Operational inspection packs</span><strong>{operationalPacks.length}</strong><span className="small muted">SQL status ACTIVE</span></div>
          <div className="kpi"><span>Automatic evaluation</span><strong>{autoPacks.length}</strong><span className="small muted">Algorithmic (NAWI)</span></div>
          <div className="kpi"><span>Authorized human review</span><strong>{humanPacks.length}</strong><span className="small muted">Officer observation</span></div>
          <div className="kpi"><span>Direct instrument families</span><strong>{directFamilies.length}</strong><span className="small muted">Schedules VI–VIII</span></div>
          <div className="kpi"><span>Catalogue entries</span><strong>{baseCatalogue.length}</strong><span className="small muted">42 base ({data.regulatoryCoverage.length} total)</span></div>
        </div>
      </section>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Source audit</h2>
            <p>Current Legal Metrology (General) Rules source-family index.</p>
          </div>
        </div>
        {data.regulatorySourceAudit ? <div className="kpis">
          <div className="kpi"><span>Indexed sources</span><strong>{data.regulatorySourceAudit.indexedSources ?? data.regulatorySourceAudit.totalSources ?? '—'}</strong></div>
          <div className="kpi"><span>Expected sources</span><strong>{data.regulatorySourceAudit.expectedSources ?? '—'}</strong></div>
          <div className="kpi"><span>Missing</span><strong>{data.regulatorySourceAudit.missing?.length ?? data.regulatorySourceAudit.missingCount ?? 0}</strong></div>
          <div className="kpi"><span>Checked</span><strong>{fmtDate(data.regulatorySourceAudit.auditedAt || data.regulatorySourceAudit.checkedAt)}</strong></div>
        </div> : <EmptyState title="Source audit unavailable" copy="The regulatory database did not return an audit summary." />}
      </section>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Instrument rule coverage</h2>
            <p>Structured coverage is not the same as an approved automatic evaluator.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Instrument</th>
                <th>Schedule</th>
                <th>Pack</th>
                <th>Status</th>
                <th>Coverage</th>
                <th>Officer plan</th>
                <th>Auto evaluator</th>
              </tr>
            </thead>
            <tbody>
              {data.regulatoryCoverage.map((r) => <tr key={`${r.code}-${r.rulePackCode || ''}`}>
                <td><strong>{r.name}</strong><br /><span className="small mono">{r.code}</span></td>
                <td>{r.schedule || '—'}</td>
                <td>{r.rulePackCode || '—'}{r.rulePackVersion ? ` · ${r.rulePackVersion}` : ''}</td>
                <td><StatusBadge status={r.rulePackStatus || r.regulatoryStatus || 'INDEXED'} /></td>
                <td>{titleCase(r.coverageLevel || r.coverageStatus || 'CATALOGUED')}</td>
                <td>{r.officerPlanReady ? 'Yes' : 'No'}</td>
                <td>{r.serverEvaluatorReady ? 'Yes' : 'No'}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Current verification policy</h2>
            <p>Rule 27 / lifecycle policy stored in machine-readable form.</p>
          </div>
        </div>
        <div className="timeline">
          {data.verificationPolicy.map((r) => <div className="timeline-item" key={r.code}>
            <span className="timeline-dot"/>
            <div>
              <strong>{r.title || r.code}</strong>
              <p>{titleCase(r.kind)} · {r.sourceLocator || r.sourceDocumentTitle || 'Source linked'}</p>
            </div>
          </div>)}
        </div>
      </section>
    </Page>;
  }
  else if (tab === 'audit') content = <Page title="Audit & Security" subtitle="Tamper-evident domain audit events and API request diagnostics."><div className="split"><section className="panel"><div className="panel-head"><div><h2>Audit events</h2><p>Recent jurisdiction-visible domain events.</p></div></div><div className="timeline">{data.audit.slice(0, 80).map((a) => <div className="timeline-item" key={a.id}><span className="timeline-dot"/><div><strong>{a.action}</strong><p>{a.actorName || a.actorUserId} · {a.entityType} {a.entityId} · {fmtDateTime(a.createdAt)}</p></div></div>)}</div>{!data.audit.length ? <EmptyState title="No audit events" copy="Audited workflow activity will appear here." /> : null}</section><section className="panel"><div className="panel-head"><div><h2>API requests</h2><p>Recent backend requests for diagnostics.</p></div></div><div className="timeline">{data.apiRequests.slice(0, 80).map((r) => <div className="timeline-item" key={r.requestId || r.id}><span className="timeline-dot"/><div><strong>{r.method} {r.path}</strong><p>{r.statusCode} · {r.durationMs} ms · {r.requestId}</p></div></div>)}</div>{!data.apiRequests.length ? <EmptyState title="No request logs" copy="Request telemetry appears after API activity." /> : null}</section></div></Page>;
  else content = <Page title="Department command center" subtitle="Real application state across scrutiny, scheduling, field verification and certification."><div className="kpis"><div className="kpi"><span>Submitted</span><strong>{counts.submitted}</strong></div><div className="kpi"><span>Under review</span><strong>{counts.review}</strong></div><div className="kpi"><span>Scheduling</span><strong>{counts.scheduled}</strong></div><div className="kpi"><span>Field work</span><strong>{counts.field}</strong></div></div><section className="panel"><div className="panel-head"><div><h2>Verification operations pipeline</h2><p>Counts are calculated from real application records only.</p></div></div><div className="pipeline"><div className="pipe-cell"><strong>{counts.submitted}</strong><span>Submitted</span></div><div className="pipe-cell"><strong>{counts.review}</strong><span>Review</span></div><div className="pipe-cell"><strong>{counts.scheduled}</strong><span>Schedule</span></div><div className="pipe-cell"><strong>{counts.field}</strong><span>Field</span></div><div className="pipe-cell"><strong>{data.applications.filter((a)=>a.status==='PASSED').length}</strong><span>Passed</span></div><div className="pipe-cell"><strong>{counts.certified}</strong><span>Certified</span></div></div></section><section className="panel"><div className="panel-head"><div><h2>Action queue</h2><p>Applications that currently require a department action.</p></div></div>{data.applications.filter((a)=>['SUBMITTED','UNDER_REVIEW','READY_TO_SCHEDULE','SCHEDULED','PASSED'].includes(a.status)).length ? <div className="table-wrap"><table className="table"><thead><tr><th>Application</th><th>Status</th><th>Instrument</th><th>Updated</th><th>Action</th></tr></thead><tbody>{data.applications.filter((a)=>['SUBMITTED','UNDER_REVIEW','READY_TO_SCHEDULE','SCHEDULED','PASSED'].includes(a.status)).slice(0,20).map((a)=><tr key={a.id}><td><strong>{a.id}</strong></td><td><StatusBadge status={a.status}/></td><td>{instrumentById(a.instrumentId)?.serialNumber || a.instrumentId}</td><td>{fmtDateTime(a.updatedAt)}</td><td>{applicationActions(a)}</td></tr>)}</tbody></table></div> : <EmptyState title="No department actions pending" copy="The current jurisdiction queue is clear." />}</section></Page>;

  return <><WorkspaceShell nav={nav} tab={tab} setTab={setTab} onLogout={onLogout}>{content}</WorkspaceShell>
    {modal?.type === 'documents' ? <DocumentsReviewModal applicationId={modal.applicationId} onClose={() => setModal(null)} /> : null}
    {modal?.type === 'verification' ? <VerificationReviewModal applicationId={modal.applicationId} onClose={() => setModal(null)} /> : null}
    {modal && ['return','schedule','assign','revoke'].includes(modal.type) ? <ApplicationActionModal state={modal as any} onClose={() => setModal(null)} /> : null}
    {modal?.type === 'organization' ? <CreateOrganizationModal onClose={() => setModal(null)} /> : null}
    {modal?.type === 'user' ? <CreateUserModal onClose={() => setModal(null)} /> : null}
    {modal?.type === 'invite' ? <OfficerInviteModal onClose={() => setModal(null)} /> : null}
    {modal?.type === 'scopes' ? <VerificationScopeModal organization={modal.organization} onClose={() => setModal(null)} /> : null}
  </>;
}

export function AdminDashboard({ user, config, organization, onLogout }: { user: User; config: PublicConfig; organization: Organization | null; onLogout: () => void }) {
  return <WorkspaceProvider config={config} user={user} initialOrganization={organization}><AdminWorkspace onLogout={onLogout} /></WorkspaceProvider>;
}
