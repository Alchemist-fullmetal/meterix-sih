import { fmtDateTime, titleCase } from '../lib/format';

export function Page({ title, subtitle, actions, children }: { title: string; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return <><header className="page-head"><div><h1>{title}</h1><p>{subtitle || ''}</p></div><div className="page-actions">{actions}</div></header><div className="content">{children}</div></>;
}

export function StatusBadge({ status, color }: { status: string; color?: string }) {
  const success = ['CERTIFIED', 'PASSED', 'VALID', 'VERIFIED', 'COMPLETED', 'ACTIVE', 'ACCEPTED', 'ASSIGNED'];
  const warning = ['READY_TO_SCHEDULE', 'SCHEDULED', 'INSPECTION_IN_PROGRESS', 'INSPECTION_COMPLETED', 'SUBMITTED', 'UNDER_REVIEW', 'CERTIFICATE_PENDING', 'PENDING_ASSIGNMENT', 'PENDING_EVALUATION', 'REVIEWED', 'STRUCTURED'];
  const c = (color || (success.includes(status) ? 'GREEN' : warning.includes(status) ? 'YELLOW' : 'RED')).toLowerCase();
  return <span className={`status ${c}`}>{titleCase(status)}</span>;
}

export function EmptyState({ title, copy, action }: { title: string; copy: string; action?: React.ReactNode }) {
  return <div className="empty"><strong>{title}</strong><div>{copy}</div>{action ? <div style={{ marginTop: 16 }}>{action}</div> : null}</div>;
}

export function InstrumentTable({ rows, actions, schemaFor, onRequest }: { rows: any[]; actions: boolean; schemaFor: (code: string) => any; onRequest?: (id: string) => void }) {
  return <div className="table-wrap"><table className="table"><thead><tr><th>Instrument</th><th>Identity</th><th>Location</th><th>Registry</th><th>Jurisdiction</th>{actions ? <th>Actions</th> : null}</tr></thead><tbody>{rows.map((i) => {
    const schema = schemaFor(i.regulatoryTypeCode || i.type);
    return <tr key={i.id}><td><strong>{schema?.name || i.regulatoryTypeCode || i.type}</strong><br /><span className="muted">{i.id}</span></td><td>{i.manufacturer || '—'} · {i.model || '—'}<br /><span className="mono small">{i.serialNumber || '—'}</span></td><td>{i.district || '—'}, {i.state || '—'}<br /><span className="small muted">{i.location || ''}</span></td><td><StatusBadge status={i.status || 'REGISTERED'} /></td><td>{i.jurisdictionId ? <StatusBadge status="ASSIGNED" color="GREEN" /> : <StatusBadge status="PENDING_ASSIGNMENT" color="YELLOW" />}</td>{actions ? <td><div className="row-actions"><button className="btn btn-soft btn-sm" onClick={() => onRequest?.(i.id)} disabled={!i.jurisdictionId}>Request verification</button></div></td> : null}</tr>;
  })}</tbody></table></div>;
}

function attentionFor(a: any) {
  if (a.status === 'RETURNED_FOR_CORRECTION') return a.returnedReason || 'Correct the application and resubmit.';
  if (a.status === 'INSPECTION_FAILED') return 'Inspection failed. Review the department result.';
  if (a.status === 'READY_TO_SCHEDULE') return 'Waiting for department scheduling.';
  if (a.status === 'SCHEDULED') return 'Waiting for verifier assignment.';
  if (a.status === 'ASSIGNED') return `Assigned${a.assignedOfficerName ? ` to ${a.assignedOfficerName}` : ''}.`;
  if (a.status === 'CERTIFICATE_PENDING') return 'Certificate processing.';
  return '—';
}

export function ApplicationTable({ rows, actions, instrumentById, onResubmit, onDocuments, onOpen }: { rows: any[]; actions: boolean; instrumentById: (id: string) => any; inspectionForApp?: (id: string) => any; onResubmit?: (id: string) => void; onDocuments?: (id: string) => void; onOpen?: (id: string) => void }) {
  return <div className="table-wrap"><table className="table"><thead><tr><th>Application</th><th>Instrument</th><th>Type</th><th>Status</th><th>Schedule</th><th>Attention</th>{actions ? <th>Actions</th> : null}</tr></thead><tbody>{rows.map((a) => {
    const i = instrumentById(a.instrumentId);
    return <tr key={a.id}><td><strong>{a.id}</strong><br /><span className="small muted">v{a.version || 1}</span></td><td>{i?.serialNumber || a.instrumentSerial || a.instrumentId}</td><td>{titleCase(a.verificationType || '')}</td><td><StatusBadge status={a.status} /></td><td>{fmtDateTime(a.scheduledFor)}</td><td>{attentionFor(a)}</td>{actions ? <td><div className="row-actions">{onOpen ? <button className="btn btn-soft btn-sm" onClick={() => onOpen(a.id)}>Open</button> : null}{onDocuments && ['DRAFT','RETURNED_FOR_CORRECTION','SUBMITTED','UNDER_REVIEW'].includes(a.status) ? <button className="btn btn-soft btn-sm" onClick={() => onDocuments(a.id)}>Documents</button> : null}{['DRAFT','RETURNED_FOR_CORRECTION'].includes(a.status) && onResubmit ? <button className="btn btn-primary btn-sm" onClick={() => onResubmit(a.id)}>Submit / resubmit</button> : null}</div></td> : null}</tr>;
  })}</tbody></table></div>;
}
