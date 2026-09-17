import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { EvidenceKind } from '@phoenix/contracts';
import { ApiError, apiRequest, uploadFile, type RequestOptions } from '../lib/api';
import {
  idbDelete,
  idbPut,
  queueEvidence,
  queueMutation,
  rowsForUser,
  type OfflineEvidenceRow,
  type OfflineQueueRow,
  type OfflineSnapshot,
} from '../lib/offline';
import { emptyAppData, type AppData, type Organization, type PublicConfig, type User } from '../types/domain';
import { useToast } from '../components/ToastProvider';

interface QueueRequestOptions extends RequestOptions {
  offlineAllowed?: boolean;
  dedupeKey?: string;
}

interface EvidenceMetadata {
  capturedAt?: string;
  capturedLatitude?: number;
  capturedLongitude?: number;
  capturedAccuracyMeters?: number;
}

interface WorkspaceContextValue {
  config: PublicConfig;
  user: User;
  organization: Organization | null;
  data: AppData;
  loading: boolean;
  offlineSnapshots: OfflineSnapshot[];
  syncRows: OfflineQueueRow[];
  offlineEvidence: OfflineEvidenceRow[];
  refresh: () => Promise<void>;
  refreshOffline: () => Promise<void>;
  flushOfflineQueue: () => Promise<void>;
  request: <T = any>(path: string, options?: QueueRequestOptions) => Promise<T>;
  queueEvidenceFile: (applicationId: string, kind: EvidenceKind, file: File, metadata?: EvidenceMetadata) => Promise<void>;
  schemaFor: (code?: string | null) => any;
  instrumentById: (id?: string | null) => any;
  appById: (id?: string | null) => any;
  inspectionForApp: (id?: string | null) => any;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ config, user, initialOrganization, children }: { config: PublicConfig; user: User; initialOrganization: Organization | null; children: React.ReactNode }) {
  const [data, setData] = useState<AppData>(emptyAppData());
  const [organization, setOrganization] = useState<Organization | null>(initialOrganization);
  const [offlineSnapshots, setOfflineSnapshots] = useState<OfflineSnapshot[]>([]);
  const [syncRows, setSyncRows] = useState<OfflineQueueRow[]>([]);
  const [offlineEvidence, setOfflineEvidence] = useState<OfflineEvidenceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  async function refreshOffline() {
    try {
      const [snapshots, queue, evidence] = await Promise.all([
        rowsForUser<OfflineSnapshot>('snapshots', user.id),
        rowsForUser<OfflineQueueRow>('queue', user.id),
        rowsForUser<OfflineEvidenceRow>('evidence', user.id),
      ]);
      setOfflineSnapshots(snapshots);
      setSyncRows(queue);
      setOfflineEvidence(evidence);
    } catch {
      setOfflineSnapshots([]);
      setSyncRows([]);
      setOfflineEvidence([]);
    }
  }

  async function request<T = any>(path: string, options: QueueRequestOptions = {}): Promise<T> {
    try {
      return await apiRequest<T>(path, options);
    } catch (error) {
      // Queue only transport failures. Authorization/validation/conflicts from the server
      // must remain visible and must never be converted into a fake offline success.
      if (options.offlineAllowed && (options.method || 'GET') !== 'GET' && !(error instanceof ApiError)) {
        await queueMutation({
          key: options.dedupeKey || `${user.id}:${options.method || 'POST'}:${path}:${Date.now()}`,
          userId: user.id,
          path,
          method: options.method || 'POST',
          body: options.body,
          createdAt: new Date().toISOString(),
        });
        await refreshOffline();
        toast('Saved on this device. It will sync when connectivity returns.', 'success');
        return { offlineQueued: true } as T;
      }
      throw error;
    }
  }

  async function queueEvidenceFile(applicationId: string, kind: EvidenceKind, file: File, metadata: EvidenceMetadata = {}) {
    const key = `${user.id}:evidence:${applicationId}:${kind}:${crypto.randomUUID?.() || Date.now()}`;
    await queueEvidence({
      key,
      userId: user.id,
      applicationId,
      kind,
      file,
      fileName: file.name || `${kind.toLowerCase()}.bin`,
      mimeType: file.type || 'application/octet-stream',
      capturedAt: metadata.capturedAt || new Date().toISOString(),
      capturedLatitude: metadata.capturedLatitude,
      capturedLongitude: metadata.capturedLongitude,
      capturedAccuracyMeters: metadata.capturedAccuracyMeters,
      createdAt: new Date().toISOString(),
    });
    await refreshOffline();
    toast('Evidence saved on this device and queued for upload.', 'success');
  }

  async function refresh() {
    // Keep the core workspace usable even if a non-critical dashboard/diagnostic
    // endpoint is temporarily unavailable. Authorization failures still flow
    // through apiRequest(), which triggers the global signed-out handler.
    const next = emptyAppData();
    const core = await Promise.all([
      apiRequest<any[]>('/api/instruments'),
      apiRequest<any[]>('/api/applications'),
      apiRequest<any[]>('/api/certificates'),
      apiRequest<Organization>('/api/organization'),
    ]);
    [next.instruments, next.applications, next.certificates] = core;
    setOrganization(core[3]);

    const commonOptional = await Promise.allSettled([
      apiRequest<Record<string, any>>('/api/dashboard'),
      apiRequest<any[]>('/api/notifications'),
    ]);
    next.summary = commonOptional[0].status === 'fulfilled' ? commonOptional[0].value : data.summary;
    next.notifications = commonOptional[1].status === 'fulfilled' ? commonOptional[1].value : data.notifications;

    if (user.role === 'OFFICER') {
      next.inspections = await apiRequest<any[]>('/api/inspections');
    } else if (user.role === 'ADMIN') {
      // Core administration resources are required for real workflow actions.
      const adminCore = await Promise.all([
        apiRequest<any[]>('/api/inspections'),
        apiRequest<any[]>('/api/admin/jurisdictions'),
        apiRequest<any[]>('/api/admin/organizations'),
        apiRequest<any[]>('/api/admin/organizations/pending-jurisdiction'),
        apiRequest<User[]>('/api/admin/users'),
      ]);
      [next.inspections, next.jurisdictions, next.organizations, next.pendingOrganizations, next.users] = adminCore;

      // Regulatory diagnostics and audit panels should not blank the entire
      // Admin workspace if one observability endpoint has a transient failure.
      const adminOptional = await Promise.allSettled([
        apiRequest<any[]>('/api/rule-profiles'),
        apiRequest<any[]>('/api/admin/regulatory/coverage'),
        apiRequest<any>('/api/regulatory/source-audit'),
        apiRequest<any[]>('/api/regulatory/verification-policy'),
        apiRequest<any[]>('/api/audit'),
        apiRequest<any[]>('/api/admin/api-requests?limit=100'),
      ]);
      next.ruleProfiles = adminOptional[0].status === 'fulfilled' ? adminOptional[0].value : data.ruleProfiles;
      next.regulatoryCoverage = adminOptional[1].status === 'fulfilled' ? adminOptional[1].value : data.regulatoryCoverage;
      next.regulatorySourceAudit = adminOptional[2].status === 'fulfilled' ? adminOptional[2].value : data.regulatorySourceAudit;
      next.verificationPolicy = adminOptional[3].status === 'fulfilled' ? adminOptional[3].value : data.verificationPolicy;
      next.audit = adminOptional[4].status === 'fulfilled' ? adminOptional[4].value : data.audit;
      next.apiRequests = adminOptional[5].status === 'fulfilled' ? adminOptional[5].value : data.apiRequests;
    }

    setData(next);
    await refreshOffline();
  }

  async function flushOfflineQueue() {
    if (!navigator.onLine) return;
    const [queuedJson, queuedEvidence] = await Promise.all([
      rowsForUser<OfflineQueueRow>('queue', user.id),
      rowsForUser<OfflineEvidenceRow>('evidence', user.id),
    ]);
    const operations = [
      ...queuedJson.map((row) => ({ kind: 'json' as const, row, createdAt: row.createdAt })),
      ...queuedEvidence.map((row) => ({ kind: 'evidence' as const, row, createdAt: row.createdAt })),
    ].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    if (!operations.length) return;

    let completed = 0;
    for (const operation of operations) {
      try {
        if (operation.kind === 'json') {
          await apiRequest(operation.row.path, { method: operation.row.method, body: operation.row.body });
          await idbDelete('queue', operation.row.key);
        } else {
          const row = operation.row;
          const file = new File([row.file], row.fileName, { type: row.mimeType });
          await uploadFile(`/api/applications/${encodeURIComponent(row.applicationId)}/inspection/evidence`, file, {
            kind: row.kind,
            capturedAt: row.capturedAt,
            capturedLatitude: row.capturedLatitude,
            capturedLongitude: row.capturedLongitude,
            capturedAccuracyMeters: row.capturedAccuracyMeters,
            idempotencyKey: row.key,
          });
          await idbDelete('evidence', row.key);
        }
        completed += 1;
      } catch (error) {
        const message = error instanceof ApiError
          ? `${error.code || error.status}: ${error.message}`
          : error instanceof Error ? error.message : 'Network error';
        if (operation.kind === 'json') await idbPut('queue', { ...operation.row, lastError: message });
        else await idbPut('evidence', { ...operation.row, lastError: message });
        if (error instanceof ApiError && error.status === 409) {
          toast('Offline sync conflict detected. Refresh the field job before retrying.', 'error');
        } else if (error instanceof ApiError) {
          toast(`Offline sync stopped: ${error.message}`, 'error');
        }
        break;
      }
    }
    await refreshOffline();
    if (completed) {
      toast(`${completed} offline change${completed === 1 ? '' : 's'} synchronized.`, 'success');
      await refresh();
    }
  }

  useEffect(() => {
    let alive = true;
    setLoading(true);
    refresh().catch((error) => {
      if (alive) toast(error instanceof Error ? error.message : 'Unable to load Meterix workspace.', 'error');
    }).finally(() => { if (alive) setLoading(false); });

    const onOnline = () => { toast('Connection restored. Synchronizing field work…'); flushOfflineQueue().catch(() => undefined); };
    const onOffline = () => { toast('Offline mode active. Downloaded field jobs remain available.'); refreshOffline().catch(() => undefined); };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      alive = false;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [user.id]);

  const value = useMemo<WorkspaceContextValue>(() => ({
    config,
    user,
    organization,
    data,
    loading,
    offlineSnapshots,
    syncRows,
    offlineEvidence,
    refresh,
    refreshOffline,
    flushOfflineQueue,
    request,
    queueEvidenceFile,
    schemaFor: (code) => config.instrumentSchemas.find((schema) => schema.code === code) || null,
    instrumentById: (id) => data.instruments.find((row) => row.id === id),
    appById: (id) => data.applications.find((row) => row.id === id),
    inspectionForApp: (id) => data.inspections.find((row) => row.applicationId === id),
  }), [config, user, organization, data, loading, offlineSnapshots, syncRows, offlineEvidence]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return value;
}
