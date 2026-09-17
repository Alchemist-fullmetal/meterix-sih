import type { EvidenceKind } from '@phoenix/contracts';

export interface OfflineQueueRow {
  key: string;
  userId: string;
  path: string;
  method: string;
  body?: unknown;
  createdAt: string;
  lastError?: string | null;
}

export interface OfflineSnapshot {
  id: string;
  userId: string;
  applicationId: string;
  downloadedAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface OfflineEvidenceRow {
  key: string;
  userId: string;
  applicationId: string;
  kind: EvidenceKind;
  file: Blob;
  fileName: string;
  mimeType: string;
  capturedAt: string;
  capturedLatitude?: number;
  capturedLongitude?: number;
  capturedAccuracyMeters?: number;
  createdAt: string;
  lastError?: string | null;
}

type StoreName = 'snapshots' | 'queue' | 'evidence';

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('meterix-offline', 4);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('evidence')) db.createObjectStore('evidence', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbPut(store: StoreName, value: unknown) {
  const db = await openOfflineDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function idbDelete(store: StoreName, key: IDBValidKey) {
  const db = await openOfflineDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function idbAll<T>(store: StoreName): Promise<T[]> {
  const db = await openOfflineDb();
  try {
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve((req.result || []) as T[]);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function queueMutation(row: OfflineQueueRow) {
  await idbPut('queue', { ...row, lastError: null });
}

export async function queueEvidence(row: OfflineEvidenceRow) {
  await idbPut('evidence', { ...row, lastError: null });
}

export async function saveSnapshot(snapshot: OfflineSnapshot) {
  await idbPut('snapshots', snapshot);
}

export async function rowsForUser<T extends { userId?: string }>(store: StoreName, userId: string): Promise<T[]> {
  const rows = await idbAll<T>(store);
  // Pre-v1.6 rows did not carry userId. Ignore them rather than exposing one account's
  // offline field data to a different account on the same browser profile.
  return rows.filter((row) => row.userId === userId);
}

export async function removeUserOfflineData(userId: string) {
  const [snapshots, queue, evidence] = await Promise.all([
    idbAll<OfflineSnapshot>('snapshots'),
    idbAll<OfflineQueueRow>('queue'),
    idbAll<OfflineEvidenceRow>('evidence'),
  ]);
  await Promise.all([
    ...snapshots.filter((row) => row.userId === userId).map((row) => idbDelete('snapshots', row.id)),
    ...queue.filter((row) => row.userId === userId).map((row) => idbDelete('queue', row.key)),
    ...evidence.filter((row) => row.userId === userId).map((row) => idbDelete('evidence', row.key)),
  ]);
}
