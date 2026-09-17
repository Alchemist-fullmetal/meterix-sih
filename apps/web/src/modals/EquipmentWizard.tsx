import { useEffect, useMemo, useState } from 'react';
import { Modal } from '../components/Modal';
import { titleCase } from '../lib/format';
import { uploadFile } from '../lib/api';
import { useToast } from '../components/ToastProvider';
import { useWorkspace } from '../dashboards/WorkspaceContext';
import type { InstrumentSchema, RegulatoryParameterDefinition, VerificationType } from '../types/domain';

interface AttachedDocument { type: string; file: File }

const documentOptions = [
  ['PURCHASE_INVOICE', 'Purchase invoice'],
  ['MODEL_APPROVAL', 'Model approval'],
  ['PREVIOUS_CERTIFICATE', 'Previous verification certificate'],
  ['DEALER_OR_REPAIRER_LICENCE', 'Dealer / repairer licence'],
  ['SEALING_PHOTOGRAPH', 'Sealing photograph'],
  ['OTHER', 'Other supporting document'],
] as const;

const requiredDocumentKinds = (verificationType: VerificationType) => verificationType === 'REVERIFICATION'
  ? ['PREVIOUS_CERTIFICATE']
  : ['PURCHASE_INVOICE', 'MODEL_APPROVAL'];


function DynamicField({ definition, value, onChange }: { definition: RegulatoryParameterDefinition; value: any; onChange: (value: any) => void }) {
  const type = String(definition.dataType || 'TEXT').toUpperCase();
  const label = `${definition.label}${definition.required ? ' *' : ''}`;
  const unit = definition.canonicalUnit ? `Unit: ${definition.canonicalUnit}` : '';
  if (type === 'ENUM') return <div className="field"><label>{label}</label><select value={value ?? ''} onChange={(e) => onChange(e.target.value)}><option value="">Select</option>{(definition.enumValues || []).map((option) => <option value={option} key={option}>{option}</option>)}</select>{unit ? <small>{unit}</small> : null}</div>;
  if (type === 'BOOLEAN') return <div className="field"><label>{label}</label><select value={value == null ? '' : String(value)} onChange={(e) => onChange(e.target.value === '' ? null : e.target.value === 'true')}><option value="">Select</option><option value="true">Yes</option><option value="false">No</option></select>{unit ? <small>{unit}</small> : null}</div>;
  if (type === 'DATE' || type === 'DATETIME') return <div className="field"><label>{label}</label><input type={type === 'DATE' ? 'date' : 'datetime-local'} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />{unit ? <small>{unit}</small> : null}</div>;
  const numeric = ['NUMBER','INTEGER','DECIMAL'].includes(type);
  const validation = definition.validation || {};
  const min = typeof validation.min === 'number' ? validation.min : typeof validation.minimum === 'number' ? validation.minimum : undefined;
  const max = typeof validation.max === 'number' ? validation.max : typeof validation.maximum === 'number' ? validation.maximum : undefined;
  return <div className="field"><label>{label}</label><input type={numeric ? 'number' : 'text'} step={type === 'INTEGER' ? '1' : 'any'} min={numeric ? min : undefined} max={numeric ? max : undefined} value={value ?? ''} onChange={(e) => onChange(numeric ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)} />{unit ? <small>{unit}</small> : null}</div>;
}

function RulePackCard({ schema }: { schema: any }) {
  const pack = schema?.rulePack;
  if (!schema) return null;
  return <div className="rule-card">
    <div className="section-kicker">Regulatory profile</div>
    <h3>{schema.name}</h3>
    <p className="muted">{schema.schedule ? `Schedule ${schema.schedule}` : 'Legal Metrology General Rules'}{schema.heading ? ` · ${schema.heading}` : ''}</p>
    {pack ? <div className="form-grid">
      <div><div className="small muted">Rule pack</div><strong>{pack.code} · {pack.version}</strong></div>
      <div><div className="small muted">Status</div><strong>{titleCase(pack.status || 'STRUCTURED')}</strong></div>
      <div><div className="small muted">Officer plan</div><strong>{pack.officerPlanReady ? 'Ready' : 'Pending review'}</strong></div>
      <div><div className="small muted">Automatic evaluator</div><strong>{pack.serverEvaluatorReady ? 'Reviewed & available' : 'Authorized review required'}</strong></div>
    </div> : <div className="notice">This family is catalogued, but an applicable rule pack is not currently available. Registration can still be retained; verification cannot be certified until an ACTIVE rule pack is available.</div>}
    {schema.verificationPeriod?.months ? <div style={{ marginTop: 12 }} className="small">Current re-verification period: <strong>{schema.verificationPeriod.months} months</strong>{schema.verificationPeriod.conditional ? ' (conditional scope)' : ''}</div> : null}
  </div>;
}

export function EquipmentWizard({ onClose }: { onClose: () => void }) {
  const { config, organization, request, refresh } = useWorkspace();
  const { toast } = useToast();
  const [step, setStep] = useState(1);
  const [typeCode, setTypeCode] = useState('');
  const [identity, setIdentity] = useState({ ownerName: '', establishmentName: organization?.name || '', manufacturer: '', model: '', serialNumber: '' });
  const [params, setParams] = useState<Record<string, string | number | boolean | null>>({});
  const [installation, setInstallation] = useState({ location: organization?.address || '', installationAddress: organization?.address || '', district: organization?.district || '', state: organization?.state || '', modelApprovalReference: '' });
  const [documents, setDocuments] = useState<AttachedDocument[]>([]);
  const [verificationType, setVerificationType] = useState<VerificationType>('INITIAL');
  const [busy, setBusy] = useState(false);
  const [schemaDetails, setSchemaDetails] = useState<InstrumentSchema | null>(null);
  const [schemaLoading, setSchemaLoading] = useState(false);
  const schemaSummary = useMemo(() => config.instrumentSchemas.find((item) => item.code === typeCode) || null, [config.instrumentSchemas, typeCode]);
  const schema = schemaDetails?.code === typeCode ? schemaDetails : schemaSummary;
  const requiredKinds = requiredDocumentKinds(verificationType);
  const selectedKinds = new Set(documents.map((doc) => doc.type));
  const missingRequiredKinds = requiredKinds.filter((kind) => !selectedKinds.has(kind));

  useEffect(() => {
    let alive = true;
    if (!typeCode) { setSchemaDetails(null); setSchemaLoading(false); return () => { alive = false; }; }
    setSchemaLoading(true);
    request<InstrumentSchema>(`/api/regulatory/instrument-types/${encodeURIComponent(typeCode)}`)
      .then((value) => { if (alive) setSchemaDetails(value); })
      .catch((error) => { if (alive) toast(error instanceof Error ? error.message : 'Unable to load the regulatory definition.', 'error'); })
      .finally(() => { if (alive) setSchemaLoading(false); });
    return () => { alive = false; };
  }, [typeCode]);
  const labels = ['Identity', 'Metrology', 'Installation', 'Verification', 'Review'];

  function ensureRequiredParameters() {
    for (const def of schema?.parameters || []) {
      const value = params[def.code];
      if (def.required && (value === undefined || value === null || value === '')) throw new Error(`${def.label} is required.`);
    }
  }

  async function next() {
    try {
      if (step === 1) {
        if (!typeCode || !schema) throw new Error('Choose an instrument family.');
        if (schemaLoading) throw new Error('The regulatory definition is still loading. Please try again in a moment.');
        if (!identity.ownerName.trim() || !identity.establishmentName.trim() || !identity.manufacturer.trim() || !identity.model.trim() || !identity.serialNumber.trim()) throw new Error('Complete all identity fields.');
        setStep(2); return;
      }
      if (step === 2) { ensureRequiredParameters(); setStep(3); return; }
      if (step === 3) {
        if (!installation.location.trim() || !installation.district.trim() || !installation.state.trim()) throw new Error('Installation location, district and state are required.');
        setStep(4); return;
      }
      if (step === 4) {
        if (organization?.jurisdictionStatus === 'ASSIGNED' && missingRequiredKinds.length) {
          throw new Error(`Upload the required document(s) before requesting verification: ${missingRequiredKinds.map((kind) => titleCase(kind)).join(', ')}.`);
        }
        setStep(5); return;
      }
      await submit();
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to continue.', 'error'); }
  }

  async function submit() {
    if (!schema) return;
    ensureRequiredParameters();
    setBusy(true);
    let registeredInstrumentId: string | null = null;
    let createdApplicationId: string | null = null;
    try {
      const instrumentBody: Record<string, any> = {
        ...identity,
        type: schema.code,
        regulatoryTypeCode: schema.code,
        regulatoryParameters: params,
        ...installation,
      };
      if (schema.code === 'NAWI') {
        instrumentBody.capacityValue = Number(params.MAX_CAPACITY);
        instrumentBody.capacityUnit = 'kg';
        instrumentBody.minimumCapacityValue = Number(params.MIN_CAPACITY);
        instrumentBody.verificationScaleInterval = Number(params.VERIFICATION_SCALE_INTERVAL);
        instrumentBody.scaleInterval = Number(params.SCALE_INTERVAL);
        instrumentBody.accuracyClass = String(params.ACCURACY_CLASS || '');
        instrumentBody.maxCapacity = `${params.MAX_CAPACITY} kg`;
      }

      const instrument = await request<any>('/api/instruments', { method: 'POST', body: instrumentBody });
      registeredInstrumentId = instrument.id;
      if (organization?.jurisdictionStatus !== 'ASSIGNED' || !instrument.jurisdictionId) {
        toast('Instrument registered. Verification application is waiting for Legal Metrology jurisdiction assignment.', 'success');
        await refresh(); onClose(); return;
      }

      const application = await request<any>('/api/applications', { method: 'POST', body: { instrumentId: instrument.id, verificationType } });
      createdApplicationId = application.id;
      for (const doc of documents) {
        await uploadFile(`/api/applications/${encodeURIComponent(application.id)}/documents`, doc.file, { kind: doc.type });
      }
      const checklist = await request<any[]>(`/api/applications/${encodeURIComponent(application.id)}/document-checklist`);
      const missing = checklist.filter((item) => item.required && item.status === 'MISSING');
      if (missing.length) {
        toast(`Instrument and draft application created. Add required document(s): ${missing.map((item) => titleCase(item.kind)).join(', ')}.`, 'error');
        await refresh(); onClose(); return;
      }
      await request(`/api/applications/${encodeURIComponent(application.id)}/submit`, { method: 'PATCH' });
      toast('Instrument registered and verification application submitted.', 'success');
      await refresh(); onClose();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Registration failed.';
      if (createdApplicationId) {
        toast(`Instrument and draft application ${createdApplicationId} were created, but a later step failed: ${message} Continue from Applications → Documents.`, 'error');
      } else if (registeredInstrumentId) {
        toast(`Instrument ${registeredInstrumentId} was registered, but the verification application was not completed: ${message}`, 'error');
      } else {
        toast(message, 'error');
      }
      await refresh().catch(() => undefined);
      if (registeredInstrumentId) onClose();
    } finally { setBusy(false); }
  }

  return <Modal title="Register equipment" subtitle={`Step ${step} of 5 · ${labels[step - 1]}`} className="wide" onClose={onClose}>
    <div className="wizard-steps">{labels.map((label, index) => <span key={label} className={step === index + 1 ? 'active' : step > index + 1 ? 'done' : ''}>{index + 1}. {label}</span>)}</div>
    {step === 1 ? <div className="form-grid">
      <div className="field full"><label>Instrument / measure family *</label><select value={typeCode} onChange={(e) => { setTypeCode(e.target.value); setSchemaDetails(null); setParams({}); }}><option value="">Select</option>{config.instrumentSchemas.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}</select></div>
      <div className="field"><label>Owner / responsible person *</label><input value={identity.ownerName} onChange={(e) => setIdentity({ ...identity, ownerName: e.target.value })} /></div>
      <div className="field"><label>Establishment *</label><input value={identity.establishmentName} onChange={(e) => setIdentity({ ...identity, establishmentName: e.target.value })} /></div>
      <div className="field"><label>Manufacturer *</label><input value={identity.manufacturer} onChange={(e) => setIdentity({ ...identity, manufacturer: e.target.value })} /></div>
      <div className="field"><label>Model *</label><input value={identity.model} onChange={(e) => setIdentity({ ...identity, model: e.target.value })} /></div>
      <div className="field full"><label>Serial number *</label><input value={identity.serialNumber} onChange={(e) => setIdentity({ ...identity, serialNumber: e.target.value })} /></div>
      {schema?.description ? <div className="notice full">{schema.description}</div> : null}
    </div> : null}
    {step === 2 ? <div className="form-grid">{schema?.parameters?.length ? schema.parameters.map((def) => <DynamicField key={def.code} definition={def} value={params[def.code]} onChange={(value) => setParams((current) => ({ ...current, [def.code]: value }))} />) : <div className="notice full">No additional family-specific registration parameters are currently required by the structured dataset.</div>}{schema?.code === 'NAWI' && Number(params.MAX_CAPACITY) > 0 && Number(params.VERIFICATION_SCALE_INTERVAL) > 0 ? <div className="notice full">Verification intervals n = Max/e: <strong>{Math.round(Number(params.MAX_CAPACITY) / Number(params.VERIFICATION_SCALE_INTERVAL))}</strong></div> : null}</div> : null}
    {step === 3 ? <div className="form-grid">
      <div className="field full"><label>Installation / use location *</label><textarea value={installation.location} onChange={(e) => setInstallation({ ...installation, location: e.target.value, installationAddress: e.target.value })} /></div>
      <div className="field"><label>State *</label><input value={installation.state} onChange={(e) => setInstallation({ ...installation, state: e.target.value })} /></div>
      <div className="field"><label>District *</label><input value={installation.district} onChange={(e) => setInstallation({ ...installation, district: e.target.value })} /></div>
      <div className="field full"><label>Model approval reference</label><input value={installation.modelApprovalReference} onChange={(e) => setInstallation({ ...installation, modelApprovalReference: e.target.value })} /></div>
      {organization?.jurisdictionStatus !== 'ASSIGNED' ? <div className="notice full">Your organization is waiting for Legal Metrology jurisdiction assignment. The instrument can be registered now, but an application cannot be submitted until assignment is complete.</div> : null}
    </div> : null}
    {step === 4 ? <><RulePackCard schema={schema} /><div className="form-grid" style={{ marginTop: 16 }}><div className="field"><label>Verification type</label><select value={verificationType} onChange={(e) => setVerificationType(e.target.value as VerificationType)}><option value="INITIAL">Initial verification</option><option value="REVERIFICATION">Re-verification</option></select></div><div className="field full"><label>Application documents {organization?.jurisdictionStatus === 'ASSIGNED' ? '*' : ''}</label>{organization?.jurisdictionStatus === 'ASSIGNED' ? <div className={missingRequiredKinds.length ? 'notice error' : 'notice'} style={{ marginBottom: 10 }}><strong>{missingRequiredKinds.length ? 'Required before verification submission' : 'Required documents selected'}</strong><div className="small" style={{ marginTop: 4 }}>{requiredKinds.map((kind) => `${titleCase(kind)}${selectedKinds.has(kind) ? ' ✓' : ' — missing'}`).join(' · ')}</div></div> : <div className="notice" style={{ marginBottom: 10 }}>Documents can be attached now, but verification submission will remain blocked until jurisdiction is assigned and all required evidence is uploaded.</div>}<select id="meterix-doc-kind" defaultValue={verificationType === 'REVERIFICATION' ? 'PREVIOUS_CERTIFICATE' : 'MODEL_APPROVAL'} key={verificationType}>{documentOptions.map(([code, label]) => <option value={code} key={code}>{label}</option>)}</select><input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => { const file = e.target.files?.[0]; const kind = (document.getElementById('meterix-doc-kind') as HTMLSelectElement)?.value; if (file && kind) { setDocuments((current) => [...current.filter((row) => row.type !== kind), { type: kind, file }]); e.currentTarget.value = ''; } }} /><div className="file-list">{documents.map((doc) => <span className="file-chip" key={doc.type}>{titleCase(doc.type)} · {doc.file.name}<button type="button" onClick={() => setDocuments((current) => current.filter((row) => row.type !== doc.type))}>×</button></span>)}</div></div></div></> : null}
    {step === 5 ? <><RulePackCard schema={schema} /><section className="panel" style={{ marginTop: 16 }}><div className="form-grid"><div><div className="small muted">Instrument</div><strong>{schema?.name}</strong></div><div><div className="small muted">Serial</div><strong>{identity.serialNumber}</strong></div><div><div className="small muted">Verification</div><strong>{titleCase(verificationType)}</strong></div><div><div className="small muted">Application evidence</div><strong>{organization?.jurisdictionStatus !== 'ASSIGNED' ? `${documents.length} selected · submission waits for jurisdiction` : missingRequiredKinds.length ? `${missingRequiredKinds.length} required missing` : `Ready · ${documents.length} selected`}</strong></div></div></section></> : null}
    <div className="form-actions"><button className="btn btn-soft" type="button" onClick={() => setStep((current) => Math.max(1, current - 1))} disabled={step === 1 || busy}>Back</button><button className="btn btn-primary" type="button" onClick={next} disabled={busy}>{busy ? 'Working…' : step === 5 ? 'Register & continue' : 'Continue'}</button></div>
  </Modal>;
}
