import { useEffect, useMemo, useState } from 'react';
import { Brand } from './components/Brand';
import { apiRequest, apiUrl } from './lib/api';
import { fmtDate, titleCase } from './lib/format';
import type { CertificateVerification } from '@phoenix/contracts';

function StatusBadge({ status }: { status: string }) {
  const color = status === 'VALID' ? 'green' : status === 'EXPIRED' ? 'yellow' : 'red';
  return <span className={`status ${color}`}>{titleCase(status)}</span>;
}

function IntegrityRows({ result }: { result: CertificateVerification }) {
  return (
    <div className="review-list" style={{ marginTop: 16 }}>
      <div className="review-item"><span>Server issuance record</span><strong className={result.authentic ? 'success' : 'danger'}>{result.authentic ? 'Verified' : 'Not verified'}</strong></div>
      <div className="review-item"><span>Snapshot integrity</span><strong className={result.authentic && result.snapshotSha256 ? 'success' : 'danger'}>{result.authentic && result.snapshotSha256 ? 'Valid' : 'Unavailable'}</strong></div>
    </div>
  );
}

export function PublicCertificatePage({ certificateId }: { certificateId: string }) {
  const [result, setResult] = useState<CertificateVerification | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.body.classList.remove('landing-mode', 'landing-dark-nav');
    document.title = `Meterix verification · ${certificateId}`;
    let active = true;
    setError(null);
    apiRequest<CertificateVerification>(`/api/certificates/${encodeURIComponent(certificateId)}/verify`)
      .then((value) => { if (active) setResult(value); })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : 'Certificate verification is unavailable.'); });
    return () => { active = false; };
  }, [certificateId]);

  const title = useMemo(() => {
    if (!result) return 'Verifying authoritative record…';
    if (result.status === 'NOT_FOUND') return 'Certificate not found';
    if (result.status === 'TAMPERED' || !result.authentic) return 'Record integrity failed';
    if (result.status === 'REVOKED') return 'Certificate revoked';
    if (result.status === 'EXPIRED') return 'Authentic record · expired';
    return 'Authentic & valid';
  }, [result]);

  const canOpenArtifacts = Boolean(result?.authentic && !['NOT_FOUND', 'TAMPERED'].includes(String(result?.status)));

  return (
    <main className="landing" style={{ background: 'var(--cream)', minHeight: '100vh' }}>
      <nav className="landing-nav"><a href="/"><Brand sub="Public Verification" /></a></nav>
      <section className="landing-section" style={{ minHeight: 'calc(100vh - 82px)', paddingTop: 120 }}>
        <div className="panel" style={{ maxWidth: 980, margin: '0 auto' }}>
          {error ? (
            <div className="notice error"><strong>Verification service unavailable.</strong><div>{error}</div></div>
          ) : !result ? (
            <div className="notice">Verifying the server-side certificate record…</div>
          ) : (
            <>
              <div className="section-kicker">Public certificate record</div>
              <h1 className="section-title public-cert-title">{title}</h1>

              {result.status === 'NOT_FOUND' ? (
                <div className="notice error"><strong>No certificate exists with this number.</strong><div>Check the certificate number and try again.</div></div>
              ) : result.status === 'TAMPERED' || !result.authentic ? (
                <div className="notice error"><strong>Certificate record failed integrity verification.</strong><div>Do not rely on this record as a valid Meterix verification certificate.</div></div>
              ) : (
                <div className="qr-card">
                  <img src={apiUrl(`/api/certificates/${encodeURIComponent(certificateId)}/qr`)} alt="Certificate verification QR" />
                  <div>
                    <StatusBadge status={String(result.status)} />
                    {result.status === 'REVOKED' ? <div className="notice error" style={{ marginTop: 14 }}><strong>Revoked record</strong><div>{result.revokedReason || 'This certificate has been revoked by the issuing authority.'}</div>{result.revokedAt ? <div className="small muted" style={{ marginTop: 6 }}>Revoked {fmtDate(result.revokedAt)}</div> : null}</div> : null}
                    <div className="certificate-grid" style={{ marginTop: 16 }}>
                      <div><span>Certificate</span><strong>{result.certificateNumber}</strong></div>
                      <div><span>Status</span><strong>{titleCase(String(result.status))}</strong></div>
                      <div><span>Serial</span><strong>{result.instrumentSerial || '—'}</strong></div>
                      <div><span>Instrument</span><strong>{result.instrumentType ? titleCase(result.instrumentType) : '—'}</strong></div>
                      <div><span>Model</span><strong>{[result.manufacturer, result.model].filter(Boolean).join(' ') || '—'}</strong></div>
                      <div><span>Business</span><strong>{result.establishmentName || result.organizationName || '—'}</strong></div>
                      <div><span>Issued</span><strong>{fmtDate(result.issuedAt || result.verifiedOn)}</strong></div>
                      <div><span>Valid until</span><strong>{fmtDate(result.validUntil)}</strong></div>
                      <div className="full"><span>Jurisdiction</span><strong>{result.jurisdiction || '—'}</strong></div>
                      <div className="full"><span>Issuing authority</span><strong>{result.issuingAuthority || result.ruleAuthority || '—'}</strong></div>
                      <div><span>Rule profile</span><strong>{result.ruleProfileCode || '—'}{result.ruleProfileVersion ? ` · ${result.ruleProfileVersion}` : ''}</strong></div>
                      <div><span>Record hash</span><strong className="mono small">{result.snapshotSha256 ? `${result.snapshotSha256.slice(0, 16)}…` : '—'}</strong></div>
                    </div>
                    {result.verificationSummary ? <div className="panel" style={{ marginTop: 16 }}>
                      <div className="panel-head"><div><h3>Verification summary</h3><p>Signed summary of the Officer verification record included in this certificate snapshot.</p></div></div>
                      <div className="review-list">
                        <div className="review-item"><span>Tests recorded</span><strong>{result.verificationSummary.testCount}</strong></div>
                        <div className="review-item"><span>Passed tests</span><strong>{result.verificationSummary.passedTests}</strong></div>
                        <div className="review-item"><span>Evidence files</span><strong>{result.verificationSummary.evidenceCount}</strong></div>
                        <div className="review-item"><span>Administrative verification</span><strong>{result.adminVerifierName || 'Verified administrator'}{result.adminVerifiedAt ? ` · ${fmtDate(result.adminVerifiedAt)}` : ''}</strong></div>
                      </div>
                      {result.verificationSummary.keyChecks?.length ? <div className="timeline" style={{ marginTop: 12 }}>{result.verificationSummary.keyChecks.map((check) => <div className="timeline-item" key={check.code}><span className="timeline-dot"/><div><strong>{check.name}</strong><p>{titleCase(check.result)}{check.calculation ? ` · ${check.calculation}` : ''}</p>{check.sourceLocator ? <p className="small muted">{check.sourceLocator}</p> : null}</div></div>)}</div> : null}
                    </div> : null}
                    <IntegrityRows result={result} />
                    {canOpenArtifacts ? <div className="row-actions" style={{ marginTop: 16 }}><a className="btn btn-primary" target="_blank" rel="noreferrer" href={apiUrl(`/api/certificates/${encodeURIComponent(certificateId)}/pdf`)}>Open certificate PDF</a></div> : null}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  );
}
