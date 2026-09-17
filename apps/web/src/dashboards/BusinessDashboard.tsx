import { useEffect, useState } from 'react';
import { WorkspaceProvider, useWorkspace } from './WorkspaceContext';
import { WorkspaceShell, type NavGroup } from './WorkspaceShell';
import { ApplicationTable, EmptyState, InstrumentTable, Page, StatusBadge } from './common';
import { EquipmentWizard } from '../modals/EquipmentWizard';
import { Modal } from '../components/Modal';
import { apiUrl, uploadFile } from '../lib/api';
import { fmtDate, fmtDateTime, titleCase } from '../lib/format';
import { useToast } from '../components/ToastProvider';
import type { Organization, PublicConfig, User, VerificationType } from '../types/domain';

const nav: NavGroup[] = [
  { group: 'Workspace', items: [['overview', 'Overview'], ['instruments', 'Instruments'], ['applications', 'Applications'], ['certificates', 'Certificates']] },
  { group: 'Account', items: [['notifications', 'Notifications'], ['organization', 'Organization']] },
];

type ModalState = { type: 'wizard' } | { type: 'request'; instrumentId: string } | { type: 'documents'; applicationId: string } | null;

const requiredDocumentKinds = (verificationType: VerificationType) => verificationType === 'REVERIFICATION'
  ? ['PREVIOUS_CERTIFICATE']
  : ['PURCHASE_INVOICE', 'MODEL_APPROVAL'];

const requiredDocumentLabel = (kind: string) => ({
  PURCHASE_INVOICE: 'Purchase invoice',
  MODEL_APPROVAL: 'Model approval',
  PREVIOUS_CERTIFICATE: 'Previous verification certificate',
} as Record<string, string>)[kind] || titleCase(kind);

function ApplicationDocumentsModal({ applicationId, onClose }: { applicationId: string; onClose: () => void }) {
  const { request, refresh, appById } = useWorkspace();
  const { toast } = useToast();
  const [checklist, setChecklist] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const app = appById(applicationId);
  async function load() { setChecklist(await request<any[]>(`/api/applications/${encodeURIComponent(applicationId)}/document-checklist`)); }
  useEffect(() => { load().catch((e) => toast(e instanceof Error ? e.message : 'Unable to load documents.', 'error')); }, [applicationId]);
  async function upload(kind: string, file?: File) {
    if (!file) return;
    setBusy(true);
    try { await uploadFile(`/api/applications/${encodeURIComponent(applicationId)}/documents`, file, { kind }); await load(); await refresh(); toast('Document uploaded.', 'success'); }
    catch (e) { toast(e instanceof Error ? e.message : 'Upload failed.', 'error'); }
    finally { setBusy(false); }
  }
  async function submit() {
    setBusy(true);
    try { await request(`/api/applications/${encodeURIComponent(applicationId)}/submit`, { method: 'PATCH' }); toast('Application submitted for scrutiny.', 'success'); await refresh(); onClose(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Submission failed.', 'error'); }
    finally { setBusy(false); }
  }
  const blocked = checklist.filter((row) => row.required && ['MISSING', 'REJECTED'].includes(row.status));
  const rejected = blocked.filter((row) => row.status === 'REJECTED');
  return <Modal title={`Application documents · ${applicationId}`} className="wide" onClose={onClose}>
    {app?.returnedReason ? <div className="notice error" style={{ marginBottom: 14 }}><strong>Returned for correction</strong><div>{app.returnedReason}</div></div> : null}
    <div className="table-wrap"><table className="table"><thead><tr><th>Document</th><th>Required</th><th>Status</th><th>File</th><th>Upload / replace</th></tr></thead><tbody>{checklist.map((row) => <tr key={row.kind}><td>{titleCase(row.kind)}</td><td>{row.required ? 'Yes' : 'No'}</td><td><StatusBadge status={row.status} /></td><td>{row.document?.fileName || '—'}{row.document?.reviewNote ? <><br /><span className="small muted">{row.document.reviewNote}</span></> : null}</td><td><input type="file" accept="application/pdf,image/jpeg,image/png" disabled={busy || !['DRAFT','RETURNED_FOR_CORRECTION'].includes(app?.status)} onChange={(e) => { const f=e.target.files?.[0]; void upload(row.kind, f); e.currentTarget.value=''; }} /></td></tr>)}</tbody></table></div>
    {['DRAFT','RETURNED_FOR_CORRECTION'].includes(app?.status) ? <div className="form-actions"><span className="small muted">{rejected.length ? `${rejected.length} rejected required document(s) must be replaced.` : blocked.length ? `${blocked.length} required document(s) still missing.` : 'Required documents are present.'}</span><button className="btn btn-primary" disabled={busy || blocked.length > 0} onClick={() => void submit()}>{busy ? 'Working…' : 'Submit for scrutiny'}</button></div> : null}
  </Modal>;
}

function RequestVerificationModal({ instrumentId, onClose }: { instrumentId: string; onClose: () => void }) {
  const { instrumentById, schemaFor, request, refresh } = useWorkspace();
  const { toast } = useToast();
  const [type, setType] = useState<VerificationType>('INITIAL');
  const [documents, setDocuments] = useState<Array<{ kind: string; file: File }>>([]);
  const [busy, setBusy] = useState(false);
  const instrument = instrumentById(instrumentId);
  const schema = schemaFor(instrument?.regulatoryTypeCode || instrument?.type);
  const requiredKinds = requiredDocumentKinds(type);
  const selectedKinds = new Set(documents.map((doc) => doc.kind));
  const missingRequiredKinds = requiredKinds.filter((kind) => !selectedKinds.has(kind));
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (missingRequiredKinds.length) {
      toast(`Upload the required document(s) before requesting verification: ${missingRequiredKinds.map(requiredDocumentLabel).join(', ')}.`, 'error');
      return;
    }
    setBusy(true);
    let createdApplicationId: string | null = null;
    try {
      const app = await request<any>('/api/applications', { method: 'POST', body: { instrumentId, verificationType: type } });
      createdApplicationId = app.id;
      for (const doc of documents) await uploadFile(`/api/applications/${encodeURIComponent(app.id)}/documents`, doc.file, { kind: doc.kind });
      const checklist = await request<any[]>(`/api/applications/${encodeURIComponent(app.id)}/document-checklist`);
      const missing = checklist.filter((row) => row.required && row.status === 'MISSING');
      if (!missing.length) {
        await request(`/api/applications/${encodeURIComponent(app.id)}/submit`, { method: 'PATCH' });
        toast('Verification application submitted.', 'success');
      } else {
        toast(`Draft application created. Add required document(s): ${missing.map((row) => titleCase(row.kind)).join(', ')}.`, 'error');
      }
      await refresh(); onClose();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Application failed.';
      if (createdApplicationId) {
        toast(`Application ${createdApplicationId} was created, but a later step failed: ${message} Continue from Applications → Documents.`, 'error');
        await refresh().catch(() => undefined);
        onClose();
      } else {
        toast(message, 'error');
      }
    } finally { setBusy(false); }
  }
  return <Modal title="Request verification" className="wide" onClose={onClose}>
    <div className="rule-card"><div className="section-kicker">Backend regulatory match</div><h3>{schema?.name || instrument?.regulatoryTypeCode || instrument?.type}</h3><p className="muted">{schema?.rulePack ? `${schema.rulePack.code} · ${schema.rulePack.version} · ${titleCase(schema.rulePack.status)}` : 'The backend will resolve the applicable rule pack at scheduling.'}</p></div>
    <form className="form" style={{ marginTop: 16 }} onSubmit={submit}>
      <div className="field"><label>Verification type</label><select value={type} onChange={(e) => setType(e.target.value as VerificationType)}><option value="INITIAL">Initial verification</option><option value="REVERIFICATION">Re-verification</option></select></div>
      <div className="field"><label>Application documents *</label><div className={missingRequiredKinds.length ? 'notice error' : 'notice'} style={{ marginBottom: 10 }}><strong>{missingRequiredKinds.length ? 'Required before verification' : 'Required documents selected'}</strong><div className="small" style={{ marginTop: 4 }}>{requiredKinds.map((kind) => `${requiredDocumentLabel(kind)}${selectedKinds.has(kind) ? ' ✓' : ' — missing'}`).join(' · ')}</div></div><select id="request-doc-kind" defaultValue={type === 'REVERIFICATION' ? 'PREVIOUS_CERTIFICATE' : 'PURCHASE_INVOICE'} key={type}><option value="PURCHASE_INVOICE">Purchase invoice</option><option value="MODEL_APPROVAL">Model approval</option><option value="PREVIOUS_CERTIFICATE">Previous certificate</option><option value="DEALER_OR_REPAIRER_LICENCE">Dealer / repairer licence</option><option value="SEALING_PHOTOGRAPH">Sealing photograph</option><option value="OTHER">Other</option></select><input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => { const file=e.target.files?.[0]; const kind=(document.getElementById('request-doc-kind') as HTMLSelectElement)?.value; if(file&&kind){setDocuments((rows)=>[...rows.filter((r)=>r.kind!==kind),{kind,file}]);e.currentTarget.value='';} }} /><div className="file-list">{documents.map((doc) => <span className="file-chip" key={doc.kind}>{titleCase(doc.kind)} · {doc.file.name}<button type="button" onClick={() => setDocuments((rows)=>rows.filter((r)=>r.kind!==doc.kind))}>×</button></span>)}</div></div>
      <button className="btn btn-primary" disabled={busy || missingRequiredKinds.length > 0}>{busy ? 'Creating…' : 'Create & submit verification application'}</button>
    </form>
  </Modal>;
}

function BusinessWorkspace({ onLogout }: { onLogout: () => void }) {
  const [tab, setTab] = useState('overview');
  const [modal, setModal] = useState<ModalState>(null);
  const { data, organization, schemaFor, instrumentById, refresh, request } = useWorkspace();
  const { toast } = useToast();

  async function resubmit(id: string) {
    try { await request(`/api/applications/${encodeURIComponent(id)}/submit`, { method: 'PATCH' }); toast('Application submitted for scrutiny.', 'success'); await refresh(); }
    catch (error) { toast(error instanceof Error ? error.message : 'Submission failed.', 'error'); }
  }
  async function markRead(id: string) {
    try { await request(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' }); await refresh(); } catch { /* non-critical */ }
  }

  const content = (() => {
    if (tab === 'instruments') return <Page title="Instruments" subtitle="Permanent registry connected to the Legal Metrology regulatory dataset." actions={<button className="btn btn-primary" onClick={() => setModal({ type: 'wizard' })}>+ Register equipment</button>}>{data.instruments.length ? <InstrumentTable rows={data.instruments} actions schemaFor={schemaFor} onRequest={(id) => setModal({ type: 'request', instrumentId: id })} /> : <EmptyState title="No equipment registered" copy="Register your first weighing or measuring instrument." action={<button className="btn btn-primary" onClick={() => setModal({ type: 'wizard' })}>Register equipment</button>} />}</Page>;
    if (tab === 'applications') return <Page title="Applications" subtitle="Initial and re-verification applications with server-controlled workflow.">{data.applications.length ? <ApplicationTable rows={data.applications} actions instrumentById={instrumentById} onResubmit={resubmit} onDocuments={(id) => setModal({ type: 'documents', applicationId: id })} /> : <EmptyState title="No applications" copy="Register equipment and request Legal Metrology verification." />}</Page>;
    if (tab === 'certificates') return <Page title="Certificates" subtitle="Signed issuance records with public verification and lifecycle status.">{data.certificates.length ? <div className="three">{data.certificates.map((c) => <article className="certificate-card" key={c.id}><h2>{c.certificateNumber}</h2><StatusBadge status={c.status} /><div className="certificate-grid" style={{ marginTop: 14 }}><div><span>Issued</span><strong>{fmtDate(c.issuedAt)}</strong></div><div><span>Valid until</span><strong>{fmtDate(c.validUntil)}</strong></div><div className="full"><span>Instrument</span><strong>{c.instrumentSerial || c.instrumentId}</strong></div></div><div className="row-actions" style={{ marginTop: 14 }}><a className="btn btn-soft btn-sm" href={`/verify/${encodeURIComponent(c.certificateNumber)}`} target="_blank" rel="noreferrer">Verify record</a><a className="btn btn-soft btn-sm" href={apiUrl(`/api/certificates/${encodeURIComponent(c.certificateNumber)}/pdf`)} target="_blank" rel="noreferrer">Open PDF</a></div></article>)}</div> : <EmptyState title="No certificates yet" copy="Certificates appear after an authorized PASS and department issuance." />}</Page>;
    if (tab === 'notifications') return <Page title="Notifications" subtitle="Application, inspection and certificate lifecycle alerts.">{data.notifications.length ? <div className="timeline">{data.notifications.map((n) => <button type="button" className="timeline-item" key={n.id} onClick={() => !n.readAt && void markRead(n.id)} style={{ width: '100%', textAlign: 'left', border: 0, background: 'transparent' }}><span className="timeline-dot" /><div><strong>{n.title}{!n.readAt ? ' · New' : ''}</strong><p>{n.message} · {fmtDateTime(n.createdAt)}</p></div></button>)}</div> : <EmptyState title="No notifications" copy="Lifecycle alerts will appear here." />}</Page>;
    if (tab === 'organization') return <Page title="Organization" subtitle="Business identity and server-derived Legal Metrology jurisdiction."><section className="panel"><div className="form-grid"><div><div className="small muted">Organization</div><strong>{organization?.name || '—'}</strong></div><div><div className="small muted">Type</div><strong>{titleCase(organization?.type || '')}</strong></div><div><div className="small muted">State</div><strong>{organization?.state || '—'}</strong></div><div><div className="small muted">District</div><strong>{organization?.district || '—'}</strong></div><div><div className="small muted">Jurisdiction</div><StatusBadge status={organization?.jurisdictionStatus || 'PENDING_ASSIGNMENT'} /></div><div className="full"><div className="small muted">Address</div><strong>{organization?.address || '—'}</strong></div></div></section></Page>;
    const attention = data.applications.filter((a) => ['DRAFT','RETURNED_FOR_CORRECTION','INSPECTION_FAILED'].includes(a.status));
    const next = attention[0] || data.applications.find((a) => !['CERTIFIED','INSPECTION_FAILED','WITHDRAWN','EXPIRED'].includes(a.status));
    return <Page title="Business workspace" subtitle="Your instruments, verification applications and certificate lifecycle."><div className="kpis"><div className="kpi"><span>Registered instruments</span><strong>{data.summary.instruments ?? data.instruments.length}</strong></div><div className="kpi"><span>Active applications</span><strong>{data.summary.activeApplications ?? data.applications.filter((a)=>!['CERTIFIED','INSPECTION_FAILED','WITHDRAWN','EXPIRED'].includes(a.status)).length}</strong></div><div className="kpi"><span>Certificates</span><strong>{data.summary.certificates ?? data.certificates.length}</strong></div><div className="kpi"><span>Needs action</span><strong>{data.summary.needsAction ?? attention.length}</strong></div></div>{organization?.jurisdictionStatus !== 'ASSIGNED' ? <div className="notice" style={{ marginBottom: 16 }}><strong>Jurisdiction assignment pending.</strong><div>You can register instruments, but verification applications cannot proceed until the department assigns your Legal Metrology jurisdiction.</div></div> : null}<div className="split"><section className="panel"><div className="panel-head"><div><h2>Next action</h2><p>The first verification record requiring attention or tracking.</p></div></div>{next ? <div className="notice"><strong>{next.id}</strong><div style={{ marginTop: 8 }}><StatusBadge status={next.status} /></div>{next.returnedReason ? <div style={{ marginTop: 8 }}>{next.returnedReason}</div> : null}</div> : <EmptyState title="No verification activity yet" copy="Register equipment to begin the lifecycle." />}</section><section className="panel"><div className="panel-head"><div><h2>Verification health</h2><p>Current valid certificate position.</p></div></div><div className="kpi" style={{ border: 0, padding: 0, background: 'transparent' }}><span>Valid / total certificates</span><strong>{data.certificates.filter((c) => c.status === 'VALID').length} / {data.certificates.length}</strong></div></section></div></Page>;
  })();

  return <><WorkspaceShell nav={nav} tab={tab} setTab={setTab} onLogout={onLogout}>{content}</WorkspaceShell>{modal?.type === 'wizard' ? <EquipmentWizard onClose={() => setModal(null)} /> : null}{modal?.type === 'request' ? <RequestVerificationModal instrumentId={modal.instrumentId} onClose={() => setModal(null)} /> : null}{modal?.type === 'documents' ? <ApplicationDocumentsModal applicationId={modal.applicationId} onClose={() => setModal(null)} /> : null}</>;
}

export function BusinessDashboard({ user, config, organization, onLogout }: { user: User; config: PublicConfig; organization: Organization | null; onLogout: () => void }) {
  return <WorkspaceProvider config={config} user={user} initialOrganization={organization}><BusinessWorkspace onLogout={onLogout} /></WorkspaceProvider>;
}
