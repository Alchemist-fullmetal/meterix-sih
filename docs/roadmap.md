# Phoenix build roadmap

## v0.4 — implemented prototype

### Core lifecycle
- JWT login + OWNER/OFFICER/ADMIN RBAC
- organization-aware instrument registry
- guarded verification/re-verification state machine
- document evidence, SHA-256 integrity fingerprints, departmental review
- scheduling + officer assignment
- structured inspection checklist + server-side measurement evaluation
- signed certificates, PDF, real QR image endpoint, public verification, revocation
- append-only HMAC-linked audit chain + integrity check

### Field/PWA layer
- service-worker shell
- IndexedDB field-job cache
- offline inspection drafts
- offline completion submission queue with reconnect synchronization
- GPS capture
- categorized field photo upload and authenticated thumbnails while online

Current limitation: photo binary uploads are not queued offline yet. Phoenix states this explicitly rather than pretending they are synchronized.

### Premium product layer
- Phoenix design tokens and verification-trace motif
- premium login + trust composition
- collapsible sidebar, command bar, live connectivity, real attention indicator
- Ctrl/Cmd+K record/action palette
- command-center overview
- table-first filtered registry + detail tabs
- application operational workspace
- officer mobile inspection interface
- certificate management/detail/public verification views
- dialogs, toasts, skeletons, empty/error states, focus accessibility, reduced-motion support
- responsive desktop/tablet/mobile layouts

## Next: authority-grade rule depth

- competent-authority-approved instrument test templates
- versioned Maximum Permissible Error schedules
- statutory validity schedules by instrument class
- inspection standard/standard-weight asset traceability
- approved certificate layout and government digital-signature integration

## Next: deployment/integration depth

- external object storage for binary evidence
- offline binary/photo queue + conflict-resolution UI
- SMS/email notification provider
- API interoperability adapter for eMaap/state systems where authorized APIs exist
- multilingual field UI
- observability, backup/restore, retention policies, security testing, rate limiting
