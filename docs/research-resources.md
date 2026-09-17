# Phoenix research resources

This is the reference pack for Project Phoenix. We use these sources to understand real workflows and engineering patterns; we do **not** copy third-party source code into Phoenix without checking its license and compatibility.

## 1. SIH26036 problem statement

**SIH26036 — Development of an Online Verification System for Weighing and Measuring Instruments**  
Reference: https://sih2026.vuce.in/ps/SIH26036

Use it to lock the scope: stakeholder registration, verification/re-verification applications, scheduling/assignment, inspection observations, digital certificates, centralized history, lifecycle/status visibility, and mobile-enabled operation.

## 2. Kerala Legal Metrology — verification guidance

https://lmd.kerala.gov.in/verification-of-weights-and-measures/

Why useful:

- Clear explanation of verification/stamping
- Instrument families covered by the rules
- Real NAWI test categories: visual inspection, repeatability, linearity/accuracy, eccentric loading, sensitivity, influence factors, hysteresis, overload, creep
- Pass/reject concept based on Maximum Permissible Error

**Phoenix use:** domain vocabulary and the future schema-driven inspection-template/rule engine.

## 3. Kerala LMOMS

https://lmd.kerala.gov.in/lmoms/

Why useful:

- Existing integrated Legal Metrology portal
- Public/user and office interfaces
- Initial verification vs re-verification
- Instrument ownership and establishment data
- Camp/in-situ verification choice
- Booking date/time slots
- Certificate viewing/downloading
- Officer scrutiny/reporting

**Phoenix use:** baseline workflow. We should improve field-first UX, auditability, offline evidence capture, certificate authenticity, and interoperability rather than claiming digitization does not exist.

## 4. Punjab e-Mapan

https://www.emapan.punjab.gov.in/HomePages/aboutEmap.html

Why useful:

- Workflow-based Legal Metrology ERP
- Computerized verification certificate and stamping
- Inspection/compounding/MIS modules
- SMS/email notifications
- Explicit online + offline components
- Government rationale around integrity, turnaround time, accountability and record standardization

**Phoenix use:** confirms that offline capability and audit-friendly workflow are real operational requirements, not decorative hackathon features.

## 5. Punjab verification procedure and document checklist

Procedure:
https://www.emapan.punjab.gov.in/HomePages/images/Pdf/ProcedureForVerificationOfWeightsAndAeasures.pdf

Checklist:
https://www.emapan.punjab.gov.in/HomePages/images/Pdf/CheckListForOnlineVerificationOfWeightOrMeasure.pdf

Why useful:

- First verification vs re-verification behavior
- Officer scrutiny
- Real supporting-document examples
- Previous verification certificate and repairer report for re-verification scenarios

**Phoenix use:** document checklist engine and workflow validation.

## 6. GitHub — Meridian offline-first field inspection

https://github.com/sabarinath-m/meridian-app

Useful engineering ideas:

- Structured inspections
- Notes/photos/signatures
- Zero-connectivity operation
- Sync-conflict handling rather than naive last-write-wins

**Important:** no license was visible in the repository page during research. Treat it as architecture inspiration only unless a compatible license is verified later.

## 7. GitHub — QR-certificate

https://github.com/Muhammad-Elgendi/QR-certificate

Useful engineering ideas:

- Certificate management
- QR-based verification
- PDF export

Repository reports GPL-3.0 licensing. Phoenix should not copy GPL source into our codebase unless the team deliberately accepts the licensing consequences. We can implement the pattern independently.

## 8. GitHub — MetaMark (Legal Metrology SIH reference)

https://github.com/Sourjya-Saha/Metamark

Different problem statement, but useful because it is a Legal Metrology SIH project. It demonstrates:

- React/Next frontend
- Compliance dashboards
- Audit/reporting mindset
- Legal Metrology terminology and user-facing presentation

**Important:** no license was visible during research. Treat it as product/architecture inspiration only.

## Resource decision

We will **not fork an existing application as Phoenix**. The exact SIH26036 solution should have our own data model, workflow and UI. Existing government portals define the real process; GitHub projects teach isolated technical patterns.
