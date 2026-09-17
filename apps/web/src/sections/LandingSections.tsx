import type { Role } from '../types/domain';
import type { LandingId } from '../hooks/useLandingMotion';

const local = {
  hero: '/assets/generated/hero-india-gate.webp',
  precision: '/assets/generated/precision-scale.webp',
  market: '/assets/generated/market-weighing.webp',
  fuel: '/assets/generated/fuel-dispenser.webp',
  weighbridge: '/assets/generated/weighbridge.webp',
  officer: '/assets/generated/officer-inspection.webp',
  lab: '/assets/generated/lab-weights.webp',
  digital: '/assets/generated/digital-verification.webp',
  certificate: '/assets/generated/certificate.webp',
  roles: '/assets/generated/roles-india-gate.webp',
};

const internet = {
  weighbridge: 'https://upload.wikimedia.org/wikipedia/commons/c/cd/WeighBridge5500.JPG',
};

interface SectionProps {
  active: boolean;
  onOpenAuth: (role: Role) => void;
  goTo: (id: LandingId) => void;
}

export function HomeSection({ active, onOpenAuth, goTo }: SectionProps) {
  return (
    <section className={`landing-sheet landing-hero ${active ? 'is-active' : ''}`} id="home" data-edge="INDIA">
      <div className="sheet-inner">
        <div className="hero-copy-block">
          <div className="hero-kicker reveal">Digital verification infrastructure / India</div>
          <h1 className="hero-title reveal"><span className="line">METER</span><span className="line">IX.</span></h1>
          <p className="hero-copy reveal">Legal Metrology without the portal maze. Register an instrument, match the reviewed rule profile, perform a traceable field verification, and issue a certificate people can actually verify.</p>
          <div className="hero-actions reveal">
            <button className="btn" type="button" onClick={() => goTo('about')}>Explore the system ↓</button>
            <button className="btn btn-outline" type="button" onClick={() => onOpenAuth('OWNER')}>Enter Meterix</button>
          </div>
        </div>
        <div className="hero-stage reveal" aria-label="Meterix visual identity">
          <div className="hero-main-photo image-reveal"><img src={local.hero} alt="India Gate at sunrise with precision measurement context" fetchPriority="high" /><div className="asset-message hero-message">Measure<br />for a fairer<br />tomorrow</div></div>
          <div className="hero-circle image-reveal"><img src={local.precision} alt="Electronic weighing instrument in a precision measurement setting" /></div>
          <div className="hero-badge">Accuracy<br />becomes<br />public trust</div>
          <div className="hero-note"><strong>One traceable chain.</strong><span>Equipment → rule profile → assignment → inspection → evidence → decision → certificate.</span><i aria-hidden="true">→</i></div>
          <div className="hero-proof">From<br />the field<br />to a verifiable<br />truth</div>
        </div>
        <div className="hero-index">01 / Scroll — each page rises over the last</div>
        <div className="hero-footer-points"><span>Trusted<br />compliance</span><span>Traceable<br />field verification</span><span>A more<br />transparent India</span></div>
      </div>
    </section>
  );
}

export function WhySection({ active, onOpenAuth, goTo }: SectionProps) {
  return (
    <section className={`landing-sheet sheet-sky ${active ? 'is-active' : ''}`} id="about" data-edge="INDIA">
      <div className="sheet-handle" aria-hidden="true" />
      <div className="sheet-inner centered"><div className="story-grid">
        <div className="story-copy">
          <div className="section-kicker reveal">Why Meterix exists</div>
          <div className="story-big reveal"><span>MEASURE</span><span>WHAT</span><span>MATTERS.</span></div>
          <p className="section-copy reveal">A kilogram at a market, a litre at a fuel station, or a truck on a weighbridge all depend on trusted measurement. Meterix keeps the full verification lifecycle around those instruments coherent, auditable and easier for the public system to follow.</p>
          <div className="story-points reveal">
            <div className="story-point"><b>01</b><div><strong>Equipment first</strong><p>The business describes the actual instrument in use, including identity, technical specifications, usage context and supporting records.</p></div></div>
            <div className="story-point"><b>02</b><div><strong>Rules become structured profiles</strong><p>Reviewed requirements are converted into structured rule profiles that define documents, tests, standards, tolerances and certificate validity.</p></div></div>
            <div className="story-point"><b>03</b><div><strong>Field evidence stays attached</strong><p>Identity checks, reference standards, measurements, GPS, photographs, notes and audit history remain attached to the same traceable record.</p></div></div>
          </div>
          <div className="story-actions reveal"><button className="btn" type="button" onClick={() => goTo('workflow')}>Explore the system →</button><button className="btn btn-outline" type="button" onClick={() => onOpenAuth('OWNER')}>Enter Meterix</button></div>
        </div>
        <div className="story-collage reveal" aria-label="Measurement in real-world contexts">
          <div className="collage-card primary image-reveal"><img src={local.market} alt="Market weighing scene" /><div className="asset-message market-message">Trusted<br />measurement<br />stronger<br />communities</div></div>
          <div className="collage-card secondary image-reveal"><img src={local.fuel} alt="Fuel dispenser measurement scene" /><div className="asset-message fuel-message">Accurate<br />fuels<br />fairer<br />journeys</div></div>
          <div className="collage-card tertiary image-reveal"><img src={local.hero} alt="India Gate public service context" /><div className="asset-message public-message">Measure<br />for a fairer<br />tomorrow</div></div>
          <div className="collage-label one">Markets / mass</div><div className="collage-label two">Fuel / volume</div>
          <div className="internet-chip image-reveal"><img src={local.precision} alt="Electronic weighing scale reference" /><div className="asset-message reference-message">Real-world<br />reference<br />real trust</div><span>Electronic scale reference</span></div>
        </div>
      </div></div>
    </section>
  );
}

export function LifecycleSection({ active }: SectionProps) {
  return (
    <section className={`landing-sheet sheet-ink ${active ? 'is-active' : ''}`} id="workflow" data-edge="INDIA">
      <div className="sheet-handle" aria-hidden="true" /><div className="sheet-inner centered"><div className="workflow-layout">
        <div className="workflow-visual reveal">
          <div className="wide-photo image-reveal"><img src={local.weighbridge} alt="Truck weighbridge verification context" /></div>
          <div className="workflow-photo-note">The same lifecycle scales<br />from a shop instrument<br />to an industrial weighbridge.</div>
          <div className="internet-chip workflow-internet"><img src={internet.weighbridge} onError={(e: any) => { e.currentTarget.src = local.weighbridge; }} alt="Weighbridge reference from Wikimedia Commons" /><span>Real-world weighbridge reference · Wikimedia Commons</span></div>
        </div>
        <div className="workflow-copy">
          <div className="section-kicker reveal">The lifecycle</div><h2 className="section-title reveal">Four steps.<br />One traceable record.</h2>
          <p className="section-copy reveal">The interface stays simple because each actor sees only the work they own, while the underlying record remains continuous from registration through certification.</p>
          <div className="workflow-list reveal">
            <div className="workflow-word"><b>01</b><strong>Register</strong><span>Identity, technical specs, usage context and supporting documents.</span></div>
            <div className="workflow-word"><b>02</b><strong>Match</strong><span>Reviewed rule profile, jurisdiction and prescribed inspection requirements.</span></div>
            <div className="workflow-word"><b>03</b><strong>Inspect</strong><span>Officer checks, generated tests, evidence capture and offline field execution.</span></div>
            <div className="workflow-word"><b>04</b><strong>Certify</strong><span>Server decision, signed certificate record and public verification path.</span></div>
          </div>
          <p className="workflow-rule reveal"><em>The browser never invents a tolerance.</em> A reviewed, versioned rule profile stays authoritative for prescribed tests, permitted values, expiry logic and the final decision path.</p>
        </div>
      </div></div>
    </section>
  );
}

export function FieldSection({ active }: SectionProps) {
  const steps = [
    ['Verify identity', 'Confirm the manufacturer, model, serial, capacity, accuracy class, interval values and approval details against the registered instrument.'],
    ['Verify standards & markings', 'Check reference-standard validity, instrument seals, nameplate markings and the prescribed physical condition requirements.'],
    ['Perform generated tests', 'Enter the observed values from the generated test plan and let Meterix calculate each result against the reviewed rule values.'],
    ['Capture evidence', 'Retain photographs, GPS, timestamp, notes, signature and supporting evidence so the inspection stays traceable after submission.'],
    ['Review & submit', 'The backend derives PASS or FAIL only after all required data, evidence and mandatory checks satisfy the active rule profile.'],
  ];
  return (
    <section className={`landing-sheet sheet-mint ${active ? 'is-active' : ''}`} id="field" data-edge="FIELD">
      <div className="sheet-handle" aria-hidden="true" /><div className="sheet-inner centered"><div className="field-layout">
        <div className="field-visual reveal">
          <div className="field-main image-reveal"><img src={local.officer} alt="Legal Metrology officer conducting a field inspection" /></div>
          <div className="field-lab image-reveal"><img src={local.lab} alt="Reference standards in a metrology laboratory" /></div>
          <div className="field-tag">Field-first<br />offline-ready<br />evidence-led</div>
          <div className="field-note"><strong>Same verification.<br />A stronger tomorrow.</strong><span>Field officers keep markets fair and public trust stronger.</span><i>→</i></div>
          <div className="field-visual-proof">Traceable<br />evidence<br />anywhere</div>
        </div>
        <div><div className="section-kicker reveal">Officer experience</div><h2 className="section-title reveal">Built for field work.<br />Not paperwork.</h2>
          <p className="section-copy reveal">Meterix turns the matched rule profile into a practical inspection plan with prescribed checks, test steps and evidence requirements, while keeping the final result server-authoritative.</p>
          <div className="field-steps reveal">{steps.map(([title, copy], index) => <div className="field-step" key={title}><b>{String(index + 1).padStart(2, '0')}</b><div><strong>{title}</strong><p>{copy}</p></div></div>)}</div>
          <div className="field-internet reveal"><img src={local.hero} alt="India public service context" /><span>A simple field experience. A more transparent India.</span><i>→</i></div>
        </div>
      </div></div>
    </section>
  );
}

export function TrustSection({ active }: SectionProps) {
  return (
    <section className={`landing-sheet sheet-paper ${active ? 'is-active' : ''}`} id="trust" data-edge="INDIA">
      <div className="sheet-handle" aria-hidden="true" /><div className="sheet-inner centered"><div className="trust-layout">
        <div><div className="section-kicker reveal">Trust architecture</div><h2 className="section-title reveal">A certificate should<br />prove itself.</h2>
          <p className="section-copy reveal">Meterix keeps the authoritative record on the server, preserves the inspection history that led to the result, and exposes a public verification path for the certificate lifecycle.</p>
          <div className="trust-grid reveal">
            <article className="trust-item"><span className="trust-icon">▦</span><div><strong>Server-derived decision</strong><p>A client-supplied “PASS” is not enough. Required checks, prescribed tests and attached evidence must satisfy the active rule profile before a result is issued.</p></div></article>
            <article className="trust-item"><span className="trust-icon">▧</span><div><strong>Signed certificate snapshot</strong><p>The certificate record is tied to the instrument, completed inspection, issuing authority and the exact reviewed rule-profile version used for the decision.</p></div></article>
            <article className="trust-item"><span className="trust-icon">◴</span><div><strong>Expiry, revocation & re-verification</strong><p>The lifecycle continues after issue with expiry tracking, revocation support and re-verification, rather than ending when a PDF is generated.</p></div></article>
          </div>
          <p className="trust-quote reveal">“Make the trusted record easier to verify than the paper copy.”</p>
        </div>
        <div className="trust-visual reveal"><div className="trust-card-a image-reveal"><img src={local.digital} alt="Digital verification concept with secure records" /><div className="asset-message trust-message">From<br />inspection<br />to a verifiable<br />truth</div></div><div className="trust-card-b image-reveal"><img src={local.certificate} alt="Legal Metrology verification certificate concept" /></div><div className="trust-stamp">Traceable<br />signed<br />publicly<br />verifiable</div></div>
      </div></div>
    </section>
  );
}

export function AccessSection({ active, onOpenAuth }: SectionProps) {
  const roles: Array<[Role, string, string, string]> = [
    ['OWNER', '01', 'Company / Business', 'Register weighing and measuring instruments, submit verification or re-verification applications, upload required records, resolve returned cases and follow every certificate through its validity period.'],
    ['ADMIN', '02', 'Department / Admin', 'Review incoming applications, verify jurisdiction and documents, schedule inspections, assign authorized officers, maintain reviewed rule profiles and monitor pending work.'],
    ['OFFICER', '03', 'Officer / Inspector', 'Confirm equipment identity and reference standards, perform the generated inspection plan, capture measurements and evidence, then submit the record for server-side PASS or FAIL evaluation.'],
  ];
  return (
    <section className={`landing-sheet sheet-dark ${active ? 'is-active' : ''}`} id="access" data-edge="PEOPLE  PLACES  PROGRESS">
      <div className="sheet-handle" aria-hidden="true" /><div className="sheet-inner centered"><div className="portal-layout">
        <div className="portal-image reveal image-reveal"><img src={local.roles} alt="Business, government and field roles in the Meterix ecosystem" /><div className="portal-image-label">One system / three working environments</div></div>
        <div className="portal-head"><div className="section-kicker reveal">Choose your workspace</div><h2 className="section-title reveal">Different roles.<br />Different work.</h2>
          <p className="section-copy reveal">Each role gets a workspace shaped around its own responsibilities, while every action still contributes to the same verification record. Businesses submit and track, departments coordinate and govern, and officers carry out the field verification.</p>
          <div className="portal-grid reveal">{roles.map(([role, index, title, copy]) => <button className="landing-role" type="button" key={role} onClick={() => onOpenAuth(role)}><span className="role-index">{index}</span><span><strong>{title}</strong><span className="role-copy">{copy}</span></span><span className="role-arrow">→</span></button>)}</div>
          <div className="asset-ribbon reveal" aria-label="Meterix visual asset strip"><figure><img src={local.precision} alt="Precision scale" /></figure><figure><img src={local.market} alt="Market measurement" /></figure><figure><img src={local.fuel} alt="Fuel measurement" /></figure><figure><img src={local.weighbridge} alt="Weighbridge" /></figure><figure><img src={local.certificate} alt="Verification certificate" /></figure></div>
          <footer className="portal-footer reveal"><div>Meterix · Legal Metrology verification lifecycle</div><div>Internet references: <a href="https://commons.wikimedia.org/wiki/File:Electronic_Weighing_Scale.jpg" target="_blank" rel="noreferrer">Electronic Weighing Scale — Aliva Sahoo, CC BY-SA 4.0</a> · <a href="https://commons.wikimedia.org/wiki/File:Fuel_Dispenser.jpg" target="_blank" rel="noreferrer">Fuel Dispenser — Santeri Viinamäki, CC BY-SA 4.0</a> · <a href="https://commons.wikimedia.org/wiki/File:WeighBridge5500.JPG" target="_blank" rel="noreferrer">WeighBridge5500 — Leonard G., CC-SA</a></div></footer>
        </div>
      </div></div>
    </section>
  );
}
