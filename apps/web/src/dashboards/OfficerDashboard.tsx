import { useMemo, useState } from 'react';
import type {
  DynamicInspectionTestResult,
  EvidenceKind,
  InspectionRecord,
  OfflineInspectionJob,
  RegulatoryOfficerPlan,
  RegulatoryTestPlanItem,
} from '@phoenix/contracts';
import { WorkspaceProvider, useWorkspace } from './WorkspaceContext';
import { WorkspaceShell, type NavGroup } from './WorkspaceShell';
import { EmptyState, Page, StatusBadge } from './common';
import { Modal } from '../components/Modal';
import { useToast } from '../components/ToastProvider';
import { apiRequest, openAuthenticatedResource, uploadFile } from '../lib/api';
import { fmtDateTime, titleCase } from '../lib/format';
import { idbDelete, saveSnapshot, type OfflineSnapshot } from '../lib/offline';
import type { Organization, PublicConfig, User } from '../types/domain';

const nav: NavGroup[] = [
  { group: 'Field work', items: [['today', 'Today'], ['queue', 'Inspection Queue'], ['schedule', 'Schedule'], ['offline', 'Downloaded / Offline'], ['completed', 'Completed']] },
];

const evidenceKinds: EvidenceKind[] = ['INSTRUMENT', 'SERIAL_PLATE', 'SEAL', 'TEST_SETUP', 'OTHER'];
const finalApplicationStatuses = ['INSPECTION_COMPLETED', 'PASSED', 'INSPECTION_FAILED', 'CERTIFICATE_PENDING', 'CERTIFIED'];

type DraftMeasurement = { nominalValueKg: number; observedValueKg: number | null; allowedErrorGrams?: number | null };
type DynamicDraft = Record<string, { inputs: Record<string, string | number | boolean | null>; observation?: 'PASS' | 'FAIL' | 'NOT_APPLICABLE' | 'RECORDED'; notes?: string }>;

type InspectionDraft = {
  serialMatched: boolean | null;
  sealChecked: boolean | null;
  visualInspectionPassed: boolean | null;
  repeatabilityPassed: boolean | null;
  eccentricLoadingPassed: boolean | null;
  discriminationPassed: boolean | null;
  notes: string;
  gpsLatitude?: number;
  gpsLongitude?: number;
  gpsAccuracyMeters?: number;
  gpsCapturedAt?: string;
  measurements: DraftMeasurement[];
  dynamic: DynamicDraft;
  queuedForFinalization?: boolean;
};

type StoredSnapshot = OfflineSnapshot & {
  job: OfflineInspectionJob;
  draft: InspectionDraft;
};

type InspectionSession = {
  application: any;
  instrument: any;
  inspection: InspectionRecord;
  ruleProfile: any;
  plan: RegulatoryOfficerPlan | any | null;
  draft: InspectionDraft;
  offline: boolean;
  snapshotId?: string;
  section: 'identity' | 'tests' | 'evidence' | 'review';
};

function canonicalType(instrument: any) {
  const code = String(instrument?.regulatoryTypeCode || instrument?.type || '').toUpperCase();
  return ['NAWI', 'NON_AUTOMATIC_WEIGHING_INSTRUMENT', 'WEIGHBRIDGE'].includes(code) ? 'NAWI' : code;
}

function draftFrom(inspection: InspectionRecord, ruleProfile: any, dynamicResults: DynamicInspectionTestResult[] = []): InspectionDraft {
  const byNominal = new Map((inspection.measurements || []).map((row) => [Number(row.nominalValueKg), row]));
  const points = Array.isArray(ruleProfile?.points) ? ruleProfile.points : [];
  const measurements: DraftMeasurement[] = (points.length ? points : inspection.measurements || []).map((point: any) => {
    const nominal = Number(point.nominalValueKg);
    const existing = byNominal.get(nominal) as any;
    return {
      nominalValueKg: nominal,
      observedValueKg: existing ? Number(existing.observedValueKg) : null,
      allowedErrorGrams: point.allowedErrorGrams ?? existing?.allowedErrorGrams ?? null,
    };
  });
  const dynamic: DynamicDraft = {};
  for (const row of dynamicResults || inspection.dynamicTestResults || []) {
    dynamic[row.testCode] = {
      inputs: { ...(row.inputs || {}) },
      observation: ['PASS', 'FAIL', 'NOT_APPLICABLE', 'RECORDED'].includes(row.resultStatus) ? row.resultStatus as any : undefined,
      notes: row.notes || '',
    };
  }
  return {
    serialMatched: inspection.serialMatched ?? null,
    sealChecked: inspection.sealChecked ?? null,
    visualInspectionPassed: inspection.visualInspectionPassed ?? null,
    repeatabilityPassed: inspection.repeatabilityPassed ?? null,
    eccentricLoadingPassed: inspection.eccentricLoadingPassed ?? null,
    discriminationPassed: inspection.discriminationPassed ?? null,
    notes: inspection.notes || '',
    gpsLatitude: inspection.gpsLatitude ?? undefined,
    gpsLongitude: inspection.gpsLongitude ?? undefined,
    gpsAccuracyMeters: inspection.gpsAccuracyMeters ?? undefined,
    gpsCapturedAt: inspection.gpsCapturedAt ?? undefined,
    measurements,
    dynamic,
  };
}

function FieldJobList({ rows, title, subtitle, onOpen, onDownload }: { rows: any[]; title: string; subtitle: string; onOpen: (applicationId: string) => void; onDownload: (applicationId: string) => void }) {
  const { instrumentById, schemaFor, flushOfflineQueue } = useWorkspace();
  return <Page title={title} subtitle={subtitle} actions={<button className="btn btn-soft" type="button" onClick={() => void flushOfflineQueue()}>Sync offline work</button>}>
    {rows.length ? <div className="timeline">{rows.map((app) => {
      const instrument = instrumentById(app.instrumentId);
      const typeCode = instrument?.regulatoryTypeCode || instrument?.type;
      return <section className="panel" key={app.id}>
        <div className="panel-head"><div><div className="small muted">{fmtDateTime(app.scheduledFor)}</div><h3>{instrument?.serialNumber || app.instrumentSerial || app.id}</h3><p>{schemaFor(typeCode)?.name || titleCase(typeCode || 'Instrument')} · {instrument?.district || app.jurisdiction || 'Jurisdiction not set'}</p></div><StatusBadge status={app.status} /></div>
        <div className="row-actions"><button className="btn btn-primary btn-sm" type="button" onClick={() => onOpen(app.id)}>Open inspection</button>{['ASSIGNED', 'INSPECTION_IN_PROGRESS'].includes(app.status) ? <button className="btn btn-soft btn-sm" type="button" onClick={() => onDownload(app.id)}>Download for offline</button> : null}</div>
      </section>;
    })}</div> : <EmptyState title="No field jobs" copy="Assigned Legal Metrology verification work will appear here." />}
  </Page>;
}

function OfflineInspectionList({ onOpen }: { onOpen: (snapshotId: string) => void }) {
  const { offlineSnapshots, syncRows, offlineEvidence, flushOfflineQueue } = useWorkspace();
  const snapshots = offlineSnapshots as StoredSnapshot[];
  const queued = syncRows.length + offlineEvidence.length;
  const conflicts = [...syncRows, ...offlineEvidence].filter((row) => row.lastError);
  return <Page title="Downloaded / Offline" subtitle="User-scoped device copies, observations and evidence queues." actions={<button className="btn btn-primary" type="button" disabled={!navigator.onLine || !queued} onClick={() => void flushOfflineQueue()}>Sync now</button>}>
    {queued ? <div className={`notice ${conflicts.length ? 'error' : ''}`} style={{ marginBottom: 14 }}><strong>{queued} queued item{queued === 1 ? '' : 's'}</strong><div className="small" style={{ marginTop: 4 }}>{conflicts.length ? `${conflicts.length} item(s) need attention before later work can synchronize.` : navigator.onLine ? 'Ready to synchronize with the server.' : 'Stored on this device until connectivity returns.'}</div></div> : null}
    {snapshots.length ? <div className="timeline">{snapshots.map((snapshot) => <section className="panel" key={snapshot.id}><div className="panel-head"><div><div className="small muted">Downloaded {fmtDateTime(snapshot.downloadedAt)}</div><h3>{snapshot.job?.instrument?.serialNumber || snapshot.applicationId}</h3><p>{snapshot.job?.instrument?.manufacturer || ''} {snapshot.job?.instrument?.model || ''}</p></div><StatusBadge status={snapshot.draft?.queuedForFinalization ? 'PENDING_EVALUATION' : 'OFFLINE'} /></div><div className="row-actions"><button className="btn btn-primary btn-sm" type="button" onClick={() => onOpen(snapshot.id)}>Open device copy</button></div></section>)}</div> : <EmptyState title="Nothing downloaded" copy="While online, download an assigned inspection before leaving connectivity." />}
  </Page>;
}

function BinaryCheck({ label, value, disabled, onChange }: { label: string; value: boolean | null; disabled?: boolean; onChange: (value: boolean) => void }) {
  return <div className="check-row"><strong>{label}</strong><div className="binary"><button type="button" disabled={disabled} className={`yes ${value === true ? 'active' : ''}`} onClick={() => onChange(true)}>Pass</button><button type="button" disabled={disabled} className={`no ${value === false ? 'active' : ''}`} onClick={() => onChange(false)}>Fail</button></div></div>;
}

function DynamicInput({ input, value, disabled, onChange }: { input: any; value: any; disabled?: boolean; onChange: (value: string | number | boolean | null) => void }) {
  const type = String(input.dataType || 'TEXT').toUpperCase();
  const unit = input.canonicalUnit ? ` (${input.canonicalUnit})` : '';
  if (type === 'BOOLEAN') return <div className="field"><label>{input.label}{unit}{input.required ? ' *' : ''}</label><select disabled={disabled} value={value == null ? '' : String(value)} onChange={(e) => onChange(e.target.value === '' ? null : e.target.value === 'true')}><option value="">Select</option><option value="true">Yes</option><option value="false">No</option></select></div>;
  if (type === 'DATE' || type === 'DATETIME') return <div className="field"><label>{input.label}{unit}{input.required ? ' *' : ''}</label><input disabled={disabled} type={type === 'DATE' ? 'date' : 'datetime-local'} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} /></div>;
  if (['NUMBER', 'INTEGER', 'DECIMAL'].includes(type)) return <div className="field"><label>{input.label}{unit}{input.required ? ' *' : ''}</label><input disabled={disabled} type="number" step={type === 'INTEGER' ? '1' : 'any'} value={value ?? ''} min={(input.constraints as any)?.min ?? (input.constraints as any)?.gte} max={(input.constraints as any)?.max ?? (input.constraints as any)?.lte} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} /></div>;
  const allowed = Array.isArray((input.constraints as any)?.enum) ? (input.constraints as any).enum : [];
  if (allowed.length) return <div className="field"><label>{input.label}{unit}{input.required ? ' *' : ''}</label><select disabled={disabled} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}><option value="">Select</option>{allowed.map((item: any) => <option key={String(item)} value={String(item)}>{String(item)}</option>)}</select></div>;
  return <div className="field"><label>{input.label}{unit}{input.required ? ' *' : ''}</label><input disabled={disabled} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} /></div>;
}

function humanizeKey(value: string) {
  return String(value || '').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatCriterionValue(value: unknown): string {
  if (value == null) return '—';
  if (Array.isArray(value)) return value.map(formatCriterionValue).join(', ');
  if (typeof value === 'object') return Object.entries(value as Record<string, unknown>).map(([k, v]) => `${humanizeKey(k)}: ${formatCriterionValue(v)}`).join(' · ');
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

function measurementSummaries(test: RegulatoryTestPlanItem, inputs: Record<string, string | number | boolean | null>) {
  const defs = Array.isArray(test.inputs) ? test.inputs : [];
  const num = (code: string) => { const n = Number(inputs[code]); return Number.isFinite(n) ? n : null; };
  const byRole = (role: string) => defs.filter((input: any) => String(input.constraints?.summaryRole || '').toUpperCase() === role);
  const metrics: Array<{ label: string; delta?: number; absolute?: number; percent?: number | null; spread?: number }> = [];

  const refs = byRole('REFERENCE');
  const obs = byRole('OBSERVED');
  for (let i = 0; i < Math.min(refs.length, obs.length); i++) {
    const rv = num(refs[i].code), ov = num(obs[i].code);
    if (rv == null || ov == null) continue;
    const delta = ov - rv;
    metrics.push({ label: `${obs[i].label} − ${refs[i].label}`, delta, absolute: Math.abs(delta), percent: rv === 0 ? null : Math.abs(delta / rv * 100) });
  }

  const readings = byRole('READING').map((input: any) => num(input.code)).filter((v: number | null): v is number => v != null);
  if (readings.length >= 2) metrics.push({ label: 'Repeatability / range spread', spread: Math.max(...readings) - Math.min(...readings) });

  for (const [aRole, bRole, fallback] of [['CENTER','OFFSET','Offset − reference position'],['BEFORE','AFTER','After − before'],['INITIAL','FINAL','Final − initial']] as const) {
    const a = byRole(aRole)[0], b = byRole(bRole)[0];
    if (!a || !b) continue;
    const av = num(a.code), bv = num(b.code);
    if (av == null || bv == null) continue;
    const delta = bv - av;
    metrics.push({ label: `${b.label || fallback} − ${a.label || ''}`, delta, absolute: Math.abs(delta), percent: av === 0 ? null : Math.abs(delta / av * 100) });
  }
  return metrics;
}

function CriteriaPanel({ test }: { test: RegulatoryTestPlanItem }) {
  const criteria = Array.isArray((test as any).criteria) ? (test as any).criteria : [];
  if (!criteria.length) return null;
  return <div className="notice" style={{ marginTop: 10 }}>
    <strong>Source-reviewed acceptance criteria</strong>
    <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
      {criteria.map((criterion: any) => <div key={`${criterion.kind}-${criterion.code}`} style={{ borderTop: '1px solid rgba(15, 36, 64, .10)', paddingTop: 8 }}>
        <div><strong>{criterion.criterion || humanizeKey(criterion.code)}</strong>{criterion.resultUnit ? <span className="small muted"> · result unit {criterion.resultUnit}</span> : null}</div>
        {criterion.condition && Object.keys(criterion.condition).length ? <div className="small muted"><strong>Applies when:</strong> {formatCriterionValue(criterion.condition)}</div> : null}
        {criterion.limit && Object.keys(criterion.limit).length ? <div className="small"><strong>Limit:</strong> {formatCriterionValue(criterion.limit)}</div> : null}
        {criterion.mpeExpression ? <div className="small"><strong>MPE:</strong> {criterion.mpeExpression}</div> : null}
        {criterion.sourceLocator ? <div className="small muted"><strong>Source:</strong> {criterion.sourceLocator}</div> : null}
      </div>)}
    </div>
  </div>;
}

function InspectionModal({ session, setSession, onClose, onRefresh }: { session: InspectionSession; setSession: (value: InspectionSession | null) => void; onClose: () => void; onRefresh: () => Promise<void> }) {
  const { user, request, queueEvidenceFile, offlineEvidence } = useWorkspace();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [evidenceKind, setEvidenceKind] = useState<EvidenceKind>('INSTRUMENT');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const isNawi = canonicalType(session.instrument) === 'NAWI';
  const readOnly = Boolean(session.inspection.completedAt) && !session.offline;
  const planTests: RegulatoryTestPlanItem[] = Array.isArray(session.plan?.tests) ? session.plan.tests : [];

  async function persist(next: InspectionSession) {
    if (!next.offline || !next.snapshotId) return;
    await saveSnapshot({
      id: next.snapshotId,
      userId: user.id,
      applicationId: next.application.id,
      job: {
        application: next.application,
        instrument: next.instrument,
        inspection: next.inspection,
        ruleProfile: next.ruleProfile,
        regulatoryPlan: next.plan,
        documentChecklist: [],
        assignmentVersion: next.application.version || 1,
        downloadedAt: new Date().toISOString(),
      },
      draft: next.draft,
      downloadedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as StoredSnapshot);
  }

  function patchDraft(patch: Partial<InspectionDraft>) {
    const next = { ...session, draft: { ...session.draft, ...patch } };
    setSession(next);
    if (session.offline) void persist(next);
  }

  function patchDynamic(testCode: string, patch: Partial<DynamicDraft[string]>) {
    const current = session.draft.dynamic[testCode] || { inputs: {} };
    patchDraft({ dynamic: { ...session.draft.dynamic, [testCode]: { ...current, ...patch } } });
  }

  function captureGps() {
    if (!navigator.geolocation) return toast('Geolocation is not available in this browser.', 'error');
    navigator.geolocation.getCurrentPosition((position) => {
      patchDraft({ gpsLatitude: position.coords.latitude, gpsLongitude: position.coords.longitude, gpsAccuracyMeters: position.coords.accuracy, gpsCapturedAt: new Date(position.timestamp).toISOString() });
      toast('GPS position captured.', 'success');
    }, (error) => toast(error.message || 'Unable to capture GPS position.', 'error'), { enableHighAccuracy: true, timeout: 12_000, maximumAge: 30_000 });
  }

  function dynamicBody(test: RegulatoryTestPlanItem) {
    const current = session.draft.dynamic[test.code] || { inputs: {} };
    return { inputs: current.inputs || {}, observation: current.observation || undefined, notes: current.notes || undefined, capturedAt: new Date().toISOString() };
  }

  function validateDynamic(test: RegulatoryTestPlanItem) {
    const current = session.draft.dynamic[test.code];
    if (!current) return false;
    const inputs = current.inputs || {};
    const inputsValid = (test.inputs || []).every((input) => !input.required || ![undefined, null, ''].includes(inputs[input.code] as any));
    const observationValid = Boolean(current.observation && ['PASS', 'FAIL', 'NOT_APPLICABLE'].includes(current.observation));
    return inputsValid && observationValid;
  }

  async function saveDynamicTest(test: RegulatoryTestPlanItem) {
    const current = session.draft.dynamic[test.code];
    const inputs = current?.inputs || {};
    const missingInput = (test.inputs || []).find((input) => input.required && [undefined, null, ''].includes(inputs[input.code] as any));
    if (missingInput) return toast(`Complete the required input "${missingInput.label || missingInput.code}" for ${test.name}.`, 'error');
    setBusy(true);
    try {
      const result = await request<any>(`/api/applications/${encodeURIComponent(session.application.id)}/inspection/tests/${encodeURIComponent(test.code)}`, {
        method: 'PATCH', body: dynamicBody(test), offlineAllowed: session.offline,
        dedupeKey: `${user.id}:test:${session.application.id}:${test.code}`,
      });
      if (!(result as any)?.offlineQueued) toast(`${test.name} saved.`, 'success');
      if (session.offline) await persist(session);
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to save test.', 'error'); }
    finally { setBusy(false); }
  }

  async function uploadEvidenceNow() {
    if (!evidenceFile) return toast('Choose an evidence file first.', 'error');
    setBusy(true);
    try {
      const metadata = { capturedAt: new Date().toISOString(), capturedLatitude: session.draft.gpsLatitude, capturedLongitude: session.draft.gpsLongitude, capturedAccuracyMeters: session.draft.gpsAccuracyMeters };
      if (session.offline || !navigator.onLine) {
        await queueEvidenceFile(session.application.id, evidenceKind, evidenceFile, metadata);
      } else {
        await uploadFile(`/api/applications/${encodeURIComponent(session.application.id)}/inspection/evidence`, evidenceFile, { kind: evidenceKind, ...metadata, idempotencyKey: `${user.id}:evidence:${session.application.id}:${Date.now()}` });
        const inspection = await apiRequest<InspectionRecord>(`/api/applications/${encodeURIComponent(session.application.id)}/inspection`);
        setSession({ ...session, inspection });
        toast('Evidence uploaded and integrity-hashed by the server.', 'success');
      }
      setEvidenceFile(null);
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to save evidence.', 'error'); }
    finally { setBusy(false); }
  }

  async function finalizeNawi() {
    const d = session.draft;
    const checks = [d.serialMatched, d.sealChecked, d.visualInspectionPassed, d.repeatabilityPassed, d.eccentricLoadingPassed, d.discriminationPassed];
    if (checks.some((value) => typeof value !== 'boolean')) return toast('Complete all six NAWI inspection checks.', 'error');
    if (!d.measurements.length || d.measurements.some((row) => row.observedValueKg == null || !Number.isFinite(Number(row.observedValueKg)))) return toast('Enter every required NAWI measurement point.', 'error');
    const baseBody = {
      serialMatched: d.serialMatched as boolean, sealChecked: d.sealChecked as boolean, visualInspectionPassed: d.visualInspectionPassed as boolean,
      repeatabilityPassed: d.repeatabilityPassed as boolean, eccentricLoadingPassed: d.eccentricLoadingPassed as boolean, discriminationPassed: d.discriminationPassed as boolean,
      notes: d.notes || undefined, gpsLatitude: d.gpsLatitude, gpsLongitude: d.gpsLongitude, gpsAccuracyMeters: d.gpsAccuracyMeters, gpsCapturedAt: d.gpsCapturedAt,
      measurements: d.measurements.map((row) => ({ nominalValueKg: row.nominalValueKg, observedValueKg: Number(row.observedValueKg) })),
    };
    setBusy(true);
    try {
      if (session.offline || !navigator.onLine) {
        const result = await request<any>(`/api/applications/${encodeURIComponent(session.application.id)}/inspection/sync`, {
          method: 'POST', offlineAllowed: true,
          dedupeKey: `${user.id}:offline-complete:${session.application.id}`,
          body: { ...baseBody, idempotencyKey: `${user.id}:sync:${session.application.id}:${session.application.version || 1}`, expectedVersion: session.application.version || 1, localDraftId: session.snapshotId || `${user.id}:${session.application.id}` },
        });
        if ((result as any)?.offlineQueued) {
          const next = { ...session, draft: { ...session.draft, queuedForFinalization: true } };
          setSession(next); await persist(next); toast('Completed inspection saved locally and queued for server evaluation.', 'success');
        }
      } else {
        const inspection = await request<InspectionRecord>(`/api/applications/${encodeURIComponent(session.application.id)}/inspection/complete`, { method: 'POST', body: baseBody });
        setSession({ ...session, inspection });
        toast(`Server regulatory result: ${inspection.overallResult || 'recorded'}.`, inspection.overallResult === 'PASS' ? 'success' : 'error');
        await onRefresh();
      }
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to finalize inspection.', 'error'); }
    finally { setBusy(false); }
  }

  async function finalizeDynamic() {
    if (!planTests.length) return toast('This inspection has no frozen regulatory tests and cannot be finalized. Refresh the assignment or contact an administrator.', 'error');
    const required = planTests.filter((test) => test.required);
    if (!required.length) return toast('This inspection plan has no required tests and cannot produce a regulatory decision.', 'error');
    const invalid = required.find((test) => !validateDynamic(test));
    if (invalid) {
      const current = session.draft.dynamic[invalid.code];
      const inputs = current?.inputs || {};
      const missingInput = (invalid.inputs || []).find((input) => input.required && [undefined, null, ''].includes(inputs[input.code] as any));
      if (missingInput) return toast(`Complete the required input "${missingInput.label || missingInput.code}" for ${invalid.name}.`, 'error');
      if (!current?.observation || !['PASS', 'FAIL', 'NOT_APPLICABLE'].includes(current.observation)) {
        return toast(`Record an explicit observation (Pass, Fail, or N/A) for required test "${invalid.name}".`, 'error');
      }
      return toast(`Complete all required observations and inputs for ${invalid.name}.`, 'error');
    }
    setBusy(true);
    try {
      for (const test of required) {
        await request(`/api/applications/${encodeURIComponent(session.application.id)}/inspection/tests/${encodeURIComponent(test.code)}`, {
          method: 'PATCH', body: dynamicBody(test), offlineAllowed: session.offline,
          dedupeKey: `${user.id}:test:${session.application.id}:${test.code}`,
        });
      }
      const result = await request<any>(`/api/applications/${encodeURIComponent(session.application.id)}/inspection/finalize-dynamic`, {
        method: 'POST', body: { notes: session.draft.notes || undefined, gpsLatitude: session.draft.gpsLatitude, gpsLongitude: session.draft.gpsLongitude, gpsAccuracyMeters: session.draft.gpsAccuracyMeters, gpsCapturedAt: session.draft.gpsCapturedAt },
        offlineAllowed: session.offline, dedupeKey: `${user.id}:dynamic-finalize:${session.application.id}`,
      });
      if ((result as any)?.offlineQueued) {
        const next = { ...session, draft: { ...session.draft, queuedForFinalization: true } };
        setSession(next); await persist(next); toast('Dynamic inspection queued. Tests will synchronize before finalization.', 'success');
      } else {
        setSession({ ...session, inspection: result.inspection });
        toast(result.provisionalResult === 'REVIEW_REQUIRED' ? 'Inspection captured. Authorized regulatory decision is required.' : `Inspection captured: ${result.provisionalResult}.`, result.provisionalResult === 'FAIL' ? 'error' : 'success');
        await onRefresh();
      }
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to finalize dynamic inspection.', 'error'); }
    finally { setBusy(false); }
  }

  async function recordDecision(result: 'PASS' | 'FAIL') {
    if (!decisionReason.trim()) return toast('Enter the reason/basis for the authorized decision.', 'error');
    if (session.offline || !navigator.onLine) return toast('Authorized legal decisions must be submitted while connected to the server.', 'error');
    setBusy(true);
    try {
      const inspection = await request<InspectionRecord>(`/api/applications/${encodeURIComponent(session.application.id)}/inspection/decision`, { method: 'POST', body: { result, reason: decisionReason.trim() } });
      setSession({ ...session, inspection });
      toast(`Authorized decision recorded: ${result}.`, result === 'PASS' ? 'success' : 'error');
      await onRefresh();
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to record decision.', 'error'); }
    finally { setBusy(false); }
  }

  const identity = <div className="inspection-blocks">
    <div className="notice"><strong>Registered instrument</strong><div className="small" style={{ marginTop: 5 }}>{session.instrument.manufacturer} {session.instrument.model} · Serial {session.instrument.serialNumber} · {session.instrument.location}, {session.instrument.district}, {session.instrument.state}</div></div>
    <div className="panel"><div className="certificate-grid"><div><span>Regulatory family</span><strong>{session.plan?.instrumentTypeName || session.plan?.instrumentTypeCode || session.instrument.regulatoryTypeCode || session.instrument.type}</strong></div><div><span>Rule pack</span><strong>{session.plan?.code || session.inspection.ruleProfileCode || '—'} {session.plan?.version || session.inspection.ruleProfileVersion || ''}</strong></div><div><span>Rule state</span><strong>{session.plan?.status || session.inspection.regulatoryRulePackStatus || '—'}</strong></div><div><span>Server evaluator</span><strong>{session.plan?.executable || session.inspection.regulatoryEvaluatorReady ? 'Ready' : 'Authorized review'}</strong></div></div></div>
    <div className="row-actions"><button className="btn btn-soft btn-sm" type="button" onClick={captureGps}>Capture GPS</button>{session.draft.gpsLatitude != null ? <span className="small muted">{session.draft.gpsLatitude.toFixed(5)}, {session.draft.gpsLongitude?.toFixed(5)} · ±{Math.round(session.draft.gpsAccuracyMeters || 0)}m</span> : null}</div>
    <div className="row-actions" style={{ marginTop: 14 }}>
      <button className="btn btn-primary" type="button" onClick={() => setSession({ ...session, section: 'tests' })}>Proceed to Tests →</button>
    </div>
  </div>;

  const tests = isNawi ? <>
    <div className="notice">These observations are submitted to the server. The browser does not calculate the statutory PASS/FAIL result.</div>
    <div className="check-grid" style={{ marginTop: 12 }}>
      <BinaryCheck label="Registered serial matches physical instrument" value={session.draft.serialMatched} disabled={readOnly} onChange={(serialMatched) => patchDraft({ serialMatched })} />
      <BinaryCheck label="Seal / stamping check" value={session.draft.sealChecked} disabled={readOnly} onChange={(sealChecked) => patchDraft({ sealChecked })} />
      <BinaryCheck label="Visual examination" value={session.draft.visualInspectionPassed} disabled={readOnly} onChange={(visualInspectionPassed) => patchDraft({ visualInspectionPassed })} />
      <BinaryCheck label="Repeatability test" value={session.draft.repeatabilityPassed} disabled={readOnly} onChange={(repeatabilityPassed) => patchDraft({ repeatabilityPassed })} />
      <BinaryCheck label="Eccentric loading test" value={session.draft.eccentricLoadingPassed} disabled={readOnly} onChange={(eccentricLoadingPassed) => patchDraft({ eccentricLoadingPassed })} />
      <BinaryCheck label="Discrimination test" value={session.draft.discriminationPassed} disabled={readOnly} onChange={(discriminationPassed) => patchDraft({ discriminationPassed })} />
    </div>
    <div className="panel" style={{ marginTop: 14 }}><div className="panel-head"><div><h3>Indication error / MPE points</h3><p>Boundary points are derived from the frozen NAWI rule profile.</p></div></div><div className="test-builder">{session.draft.measurements.map((row, index) => <div className="test-row" key={`${row.nominalValueKg}-${index}`}><div className="form-grid"><div className="field"><label>Standard load (kg)</label><input disabled value={row.nominalValueKg} /></div><div className="field"><label>Observed indication (kg)</label><input disabled={readOnly} type="number" step="any" value={row.observedValueKg ?? ''} onChange={(e) => { const measurements = session.draft.measurements.slice(); measurements[index] = { ...row, observedValueKg: e.target.value === '' ? null : Number(e.target.value) }; patchDraft({ measurements }); }} /></div></div>{row.allowedErrorGrams != null ? <div className="small muted" style={{ marginTop: 7 }}>Frozen permitted error: ±{row.allowedErrorGrams} g</div> : null}</div>)}</div></div>
    <div className="row-actions" style={{ marginTop: 16, justifyContent: 'space-between' }}>
      <button className="btn btn-soft" type="button" onClick={() => setSession({ ...session, section: 'identity' })}>← Back to Identity</button>
      <button className="btn btn-primary" type="button" onClick={() => setSession({ ...session, section: 'review' })}>Proceed to Review & Finalize →</button>
    </div>
  </> : <div className="test-builder">{planTests.length ? <>
    <div className="notice" style={{ marginBottom: 12 }}>
      <strong>Dynamic Regulatory Inspection Plan:</strong> Record observations for each statutory check below. After submission, an authorized Officer or Admin will record the statutory determination.
    </div>
    {planTests.map((test) => {
      const current = session.draft.dynamic[test.code] || { inputs: {} };
      const obs = current.observation;
      return <section className="test-card" key={test.code}>
        <div className="panel-head">
          <div>
            <div className="small muted">{test.code} · {test.testType}</div>
            <h4>{test.name}</h4>
            <p>{test.instructions || test.sourceLocator || 'Record the observation required by the frozen regulatory plan.'}</p>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <StatusBadge status={obs || 'NOT_RECORDED'} color={obs === 'PASS' ? 'GREEN' : obs === 'FAIL' ? 'RED' : obs === 'NOT_APPLICABLE' ? 'BLUE' : 'AMBER'} />
            {test.required ? <span className="small muted">(Required)</span> : null}
          </div>
        </div>
        {test.steps?.length ? <ol className="small muted">{test.steps.map((step) => <li key={step.code}>{step.instruction}</li>)}</ol> : null}
        <CriteriaPanel test={test} />
        {(test.inputs || []).length ? <><div className="small muted" style={{ marginTop: 12, marginBottom: 6 }}><strong>Instrument-specific measurements</strong> · Capture the measurements required by this frozen test model. The source-reviewed criterion above remains the statutory acceptance basis.</div><div className="form-grid">{(test.inputs || []).map((input) => <DynamicInput key={input.code} input={input} disabled={readOnly} value={current.inputs?.[input.code]} onChange={(value) => patchDynamic(test.code, { inputs: { ...(current.inputs || {}), [input.code]: value } })} />)}</div></> : null}
        {(() => { const summaries = measurementSummaries(test, current.inputs || {}); return summaries.length ? <div className="notice" style={{ marginTop: 10 }}><strong>Calculated measurement evidence</strong>{summaries.map((summary, index) => <div className="small" style={{ marginTop: 4 }} key={`${test.code}-metric-${index}`}>{summary.label}: {summary.spread != null ? summary.spread.toFixed(6) : `${(summary.delta ?? 0).toFixed(6)} · absolute difference ${(summary.absolute ?? 0).toFixed(6)}${summary.percent == null ? '' : ` · ${summary.percent.toFixed(4)}%`}`}</div>)}<div className="small muted" style={{ marginTop: 3 }}>Calculated evidence supports the displayed source criterion. Automatic statutory PASS/FAIL is used only where a reviewed evaluator is activated; otherwise the authorized Officer decision remains controlling.</div></div> : null; })()}
        <div className="form-grid" style={{ marginTop: 10 }}>
          <div className="field">
            <label>Officer observation</label>
            <select disabled={readOnly} value={obs || ''} onChange={(e) => patchDynamic(test.code, { observation: (e.target.value || undefined) as any })}>
              <option value="">Select observation...</option>
              <option value="PASS">Pass observation</option>
              <option value="FAIL">Fail observation</option>
              <option value="NOT_APPLICABLE">Not applicable</option>
              <option value="RECORDED">Recorded</option>
            </select>
          </div>
          <div className="field">
            <label>Notes</label>
            <input disabled={readOnly} value={current.notes || ''} onChange={(e) => patchDynamic(test.code, { notes: e.target.value })} />
          </div>
        </div>
        {!readOnly ? <div className="row-actions" style={{ marginTop: 10 }}><button className="btn btn-soft btn-sm" disabled={busy} type="button" onClick={() => void saveDynamicTest(test)}>Save test</button></div> : null}
      </section>;
    })}
    <div className="row-actions" style={{ marginTop: 16, justifyContent: 'space-between' }}>
      <button className="btn btn-soft" type="button" onClick={() => setSession({ ...session, section: 'identity' })}>← Back to Identity</button>
      <button className="btn btn-primary" type="button" onClick={() => setSession({ ...session, section: 'review' })}>Proceed to Review & Finalize →</button>
    </div>
  </> : <EmptyState title="No structured tests available" copy="This rule pack does not currently expose an Officer test plan. It cannot be completed through the dynamic inspection workflow." />}</div>;

  const evidence = <div><div className="notice">Evidence is uploaded as binary multipart data, SHA-256 hashed on the server, and remains user-scoped while queued offline.</div><div className="panel" style={{ marginTop: 14 }}><div className="form-grid"><div className="field"><label>Evidence category</label><select value={evidenceKind} disabled={busy || readOnly} onChange={(e) => setEvidenceKind(e.target.value as EvidenceKind)}>{evidenceKinds.map((kind) => <option value={kind} key={kind}>{titleCase(kind)}</option>)}</select></div><div className="field"><label>Photo / file</label><input type="file" accept="image/jpeg,image/png,application/pdf" disabled={busy || readOnly} onChange={(e) => setEvidenceFile(e.target.files?.[0] || null)} /></div></div>{!readOnly ? <div className="row-actions" style={{ marginTop: 12 }}><button className="btn btn-primary btn-sm" type="button" disabled={busy || !evidenceFile} onClick={() => void uploadEvidenceNow()}>{session.offline || !navigator.onLine ? 'Queue evidence' : 'Upload evidence'}</button></div> : null}</div><div className="timeline">{(session.inspection.evidence || []).map((row) => <section className="panel" key={row.id}><div className="panel-head"><div><h3>{titleCase(row.kind)}</h3><p>{row.originalFilename} · {(row.sizeBytes / 1024).toFixed(1)} KB</p></div><StatusBadge status="VERIFIED" color="GREEN" /></div><div className="small mono muted">SHA-256 {row.sha256}</div><div className="row-actions" style={{ marginTop: 9 }}><button className="btn btn-soft btn-sm" type="button" onClick={() => void openAuthenticatedResource(`/api/applications/${encodeURIComponent(session.application.id)}/inspection/evidence/${encodeURIComponent(row.id)}/content`)}>Open</button></div></section>)}{offlineEvidence.filter((row) => row.applicationId === session.application.id).map((row) => <section className="panel" key={row.key}><div className="panel-head"><div><h3>{titleCase(row.kind)}</h3><p>{row.fileName}</p></div><StatusBadge status={row.lastError ? 'CONFLICT' : 'PENDING_EVALUATION'} /></div>{row.lastError ? <div className="small danger">{row.lastError}</div> : <div className="small muted">Stored locally; waiting for upload.</div>}</section>)}</div></div>;

  const requiredTestsReady = isNawi
    ? [session.draft.serialMatched, session.draft.sealChecked, session.draft.visualInspectionPassed, session.draft.repeatabilityPassed, session.draft.eccentricLoadingPassed, session.draft.discriminationPassed].every((v) => typeof v === 'boolean') && session.draft.measurements.length > 0 && session.draft.measurements.every((m) => m.observedValueKg != null)
    : planTests.length > 0 && planTests.some((t) => t.required) && planTests.filter((t) => t.required).every(validateDynamic);
  const review = <div><div className="review-list"><div className="review-item"><span>Instrument identity</span><strong>{session.instrument.serialNumber ? 'Ready' : 'Missing'}</strong></div><div className="review-item"><span>Required regulatory observations</span><strong>{requiredTestsReady ? 'Ready' : 'Incomplete'}</strong></div><div className="review-item"><span>Evidence records</span><strong>{(session.inspection.evidence?.length || 0) + offlineEvidence.filter((row) => row.applicationId === session.application.id).length}</strong></div><div className="review-item"><span>Rule pack status</span><strong>{session.plan?.status || session.inspection.regulatoryRulePackStatus || 'Unknown'}</strong></div><div className="review-item"><span>Final authority</span><strong>{isNawi ? 'Server NAWI evaluator' : 'Dynamic capture + authorized decision'}</strong></div></div><div className="field" style={{ marginTop: 14 }}><label>Officer notes</label><textarea disabled={readOnly} value={session.draft.notes} onChange={(e) => patchDraft({ notes: e.target.value })} /></div>{!readOnly ? <div className="row-actions" style={{ marginTop: 14 }}><button className="btn btn-primary" type="button" disabled={busy || !requiredTestsReady} onClick={() => void (isNawi ? finalizeNawi() : finalizeDynamic())}>{session.offline || !navigator.onLine ? 'Save & queue completion' : isNawi ? 'Submit for server evaluation' : 'Complete field capture'}</button></div> : null}{!isNawi && session.inspection.completedAt && !['PASS', 'FAIL'].includes(String(session.inspection.overallResult)) ? <div className="panel" style={{ marginTop: 16 }}><h3>Authorized regulatory decision</h3><p className="small muted">A structured dynamic inspection does not automatically become a legal PASS. An authorized Officer/Admin must record the basis for the final decision while online, and STRUCTURED/REVIEWED packs may be finalized through an authorized human decision before certificate issuance.</p><div className="field"><label>Decision basis / reason</label><textarea value={decisionReason} onChange={(e) => setDecisionReason(e.target.value)} /></div><div className="row-actions" style={{ marginTop: 10 }}><button className="btn btn-primary btn-sm" disabled={busy} onClick={() => void recordDecision('PASS')}>Record PASS</button><button className="btn btn-danger btn-sm" disabled={busy} onClick={() => void recordDecision('FAIL')}>Record FAIL</button></div></div> : null}{session.inspection.overallResult ? <div className={`notice ${session.inspection.overallResult === 'PASS' ? 'success' : session.inspection.overallResult === 'FAIL' ? 'error' : ''}`} style={{ marginTop: 14 }}><strong>Current recorded result: {session.inspection.overallResult}</strong></div> : null}<div className="row-actions" style={{ marginTop: 16 }}><button className="btn btn-soft" type="button" onClick={() => setSession({ ...session, section: 'tests' })}>← Back to Tests</button></div></div>;

  const body = session.section === 'identity' ? identity : session.section === 'tests' ? tests : session.section === 'evidence' ? evidence : review;
  const sections: Array<[InspectionSession['section'], string]> = [['identity', 'Identity'], ['tests', 'Tests'], ['evidence', 'Evidence'], ['review', 'Review']];
  return <Modal title={`Field verification · ${session.application.id}`} subtitle={`${session.instrument.serialNumber} · ${session.offline ? 'device copy' : 'server workspace'}`} className="inspection-modal" onClose={onClose}><div className="inspection-layout"><aside className="inspection-side">{sections.map(([key, label]) => <button type="button" key={key} className={session.section === key ? 'active' : ''} onClick={() => setSession({ ...session, section: key })}>{label}</button>)}</aside><div className="inspection-main"><div className="panel-head"><div><div className="small muted">{session.plan?.instrumentTypeName || titleCase(canonicalType(session.instrument))}</div><h2 style={{ margin: '4px 0' }}>{session.instrument.manufacturer} {session.instrument.model}</h2><p>{session.instrument.serialNumber} · {session.instrument.district}, {session.instrument.state}</p></div><div className="row-actions"><StatusBadge status={session.offline ? 'OFFLINE' : session.application.status} />{session.offline && session.snapshotId ? <button className="btn btn-danger btn-sm" type="button" onClick={() => { void idbDelete('snapshots', session.snapshotId!); onClose(); }}>Remove device copy</button> : null}</div></div>{body}</div></div></Modal>;
}

function OfficerWorkspace({ onLogout }: { onLogout: () => void }) {
  const { user, data, appById, instrumentById, refresh, offlineSnapshots, request } = useWorkspace();
  const { toast } = useToast();
  const [tab, setTab] = useState('today');
  const [session, setSession] = useState<InspectionSession | null>(null);

  const assignedToMe = useMemo(() => data.applications.filter((app: any) => app.assignedOfficerId === user.id), [data.applications, user.id]);
  const active = useMemo(() => assignedToMe.filter((app: any) => ['ASSIGNED', 'INSPECTION_IN_PROGRESS'].includes(app.status)), [assignedToMe]);
  const completed = useMemo(() => assignedToMe.filter((app: any) => finalApplicationStatuses.includes(app.status)), [assignedToMe]);
  const today = useMemo(() => {
    const date = new Date().toDateString();
    const scheduled = active.filter((app: any) => app.scheduledFor && new Date(app.scheduledFor).toDateString() === date);
    return scheduled.length ? scheduled : active;
  }, [active]);

  async function loadServerSession(applicationId: string) {
    let app = appById(applicationId);
    const instrument = instrumentById(app?.instrumentId);
    if (!app || !instrument) throw new Error('Application or instrument data is incomplete. Refresh the workspace.');
    if (app.status === 'ASSIGNED') {
      await request(`/api/applications/${encodeURIComponent(applicationId)}/inspection/start`, { method: 'POST' });
      await refresh();
      app = { ...app, status: 'INSPECTION_IN_PROGRESS', version: Number(app.version || 1) + 1 };
    }
    if (['ASSIGNED', 'INSPECTION_IN_PROGRESS'].includes(app.status)) {
      const [job, tests] = await Promise.all([
        apiRequest<OfflineInspectionJob>(`/api/applications/${encodeURIComponent(applicationId)}/offline-job`),
        apiRequest<DynamicInspectionTestResult[]>(`/api/applications/${encodeURIComponent(applicationId)}/inspection/tests`),
      ]);
      if (!job.inspection) throw new Error('Inspection record was not created by the server.');
      return { application: job.application, instrument: job.instrument, inspection: job.inspection, ruleProfile: job.ruleProfile, plan: job.regulatoryPlan || null, draft: draftFrom(job.inspection, job.ruleProfile, tests), offline: false, section: 'tests' as const };
    }
    const [inspection, planResult, tests] = await Promise.all([
      apiRequest<InspectionRecord>(`/api/applications/${encodeURIComponent(applicationId)}/inspection`),
      apiRequest<any>(`/api/applications/${encodeURIComponent(applicationId)}/inspection/plan`),
      apiRequest<DynamicInspectionTestResult[]>(`/api/applications/${encodeURIComponent(applicationId)}/inspection/tests`),
    ]);
    return { application: app, instrument, inspection, ruleProfile: { points: inspection.measurements || [] }, plan: planResult?.plan || null, draft: draftFrom(inspection, { points: inspection.measurements || [] }, tests), offline: false, section: 'review' as const };
  }

  async function openOnline(applicationId: string) {
    try { setSession(await loadServerSession(applicationId)); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to open inspection.', 'error'); }
  }

  async function downloadInspection(applicationId: string) {
    if (!navigator.onLine) return toast('Connect once to download and freeze this field job before going offline.', 'error');
    try {
      const loaded = await loadServerSession(applicationId);
      const job = await apiRequest<OfflineInspectionJob>(`/api/applications/${encodeURIComponent(applicationId)}/offline-job`);
      const snapshotId = `${user.id}:${applicationId}`;
      const draft = draftFrom(job.inspection || loaded.inspection, job.ruleProfile, job.inspection?.dynamicTestResults || []);
      await saveSnapshot({ id: snapshotId, userId: user.id, applicationId, job, draft, downloadedAt: new Date().toISOString(), updatedAt: new Date().toISOString() } as StoredSnapshot);
      await refresh();
      toast('Field job downloaded. Its rule profile is frozen for offline work.', 'success');
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to download field job.', 'error'); }
  }

  function openOffline(snapshotId: string) {
    const snapshot = offlineSnapshots.find((row) => row.id === snapshotId) as StoredSnapshot | undefined;
    if (!snapshot?.job?.inspection) return toast('This device copy is incomplete. Download the field job again while online.', 'error');
    setSession({ application: snapshot.job.application, instrument: snapshot.job.instrument, inspection: snapshot.job.inspection, ruleProfile: snapshot.job.ruleProfile, plan: snapshot.job.regulatoryPlan || null, draft: snapshot.draft, offline: true, snapshotId, section: 'identity' });
  }

  const rows = tab === 'completed' ? completed : tab === 'today' ? today : active;
  const ordered = tab === 'schedule' ? [...rows].sort((a: any, b: any) => new Date(a.scheduledFor || 0).getTime() - new Date(b.scheduledFor || 0).getTime()) : rows;
  const content = tab === 'offline'
    ? <OfflineInspectionList onOpen={openOffline} />
    : <FieldJobList rows={ordered} title={tab === 'completed' ? 'Completed' : tab === 'schedule' ? 'Schedule' : tab === 'queue' ? 'Inspection queue' : 'Today'} subtitle={tab === 'completed' ? 'Completed verification attempts and recorded server results.' : 'Assigned physical verification work. Regulatory decisions remain server/authorized-personnel controlled.'} onOpen={(id) => void openOnline(id)} onDownload={(id) => void downloadInspection(id)} />;

  return <><WorkspaceShell nav={nav} tab={tab} setTab={setTab} onLogout={onLogout}>{content}</WorkspaceShell>{session ? <InspectionModal session={session} setSession={setSession} onClose={() => setSession(null)} onRefresh={refresh} /> : null}</>;
}

export function OfficerDashboard({ user, config, organization, onLogout }: { user: User; config: PublicConfig; organization: Organization | null; onLogout: () => void }) {
  return <WorkspaceProvider config={config} user={user} initialOrganization={organization}><OfficerWorkspace onLogout={onLogout} /></WorkspaceProvider>;
}
