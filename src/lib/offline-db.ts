// Authentication-aware IndexedDB offline storage and synchronization engine.
// Scopes all cached data and pending operations strictly by userId so shared
// devices never leak data across accounts. Sensitive credentials/tokens are
// never stored here.

import { useEffect, useSyncExternalStore } from "react";
import type {
  CertificateRecord,
  EduData,
  Portfolio,
  Resource,
  Roadmap,
  TaskCompletion,
} from "./types";

const DB_NAME = "eduport-offline-v1";
const DB_VERSION = 1;
const SNAPSHOT_STORE = "snapshots";
const QUEUE_STORE = "sync_queue";

export type OfflineOpType =
  | "roadmap.task_toggle"
  | "roadmap.note"
  | "activity.record"
  | "profile.update";

export type SyncStatus =
  | "idle"
  | "saved-locally"
  | "waiting"
  | "syncing"
  | "synced"
  | "failed"
  | "conflict";

export interface OfflineSyncOperation {
  id: string; // unique idempotent operation ID
  userId: string;
  type: OfflineOpType;
  payload: Record<string, unknown>;
  createdAt: string;
  version: number;
  baseUpdatedAt: string | null;
  retries: number;
  status: "pending" | "syncing" | "failed" | "conflict";
  lastError?: string;
}

export interface SyncConflict {
  operationId: string;
  type: OfflineOpType;
  localSummary: string;
  serverUpdatedAt: string;
  localCreatedAt: string;
  payload: Record<string, unknown>;
}

export interface CachedUserSnapshot {
  userId: string;
  updatedAt: string;
  roadmaps: Roadmap[];
  completions: TaskCompletion[];
  resources: Resource[];
  portfolio: Portfolio | null;
  certificates: CertificateRecord[];
  learningNotes: Record<string, string>; // key: `${roadmapId}:${taskId}`
}

export interface OfflineStateSnapshot {
  isOnline: boolean;
  syncStatus: SyncStatus;
  pendingCount: number;
  conflicts: SyncConflict[];
  lastSyncedAt: string | null;
  lastError: string | null;
}

let state: OfflineStateSnapshot = {
  isOnline: typeof navigator !== "undefined" ? navigator.onLine : true,
  syncStatus: "idle",
  pendingCount: 0,
  conflicts: [],
  lastSyncedAt: null,
  lastError: null,
};

const listeners = new Set<() => void>();
function emit(patch: Partial<OfflineStateSnapshot>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function useOfflineSyncState(): OfflineStateSnapshot {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

// ---------- IndexedDB helpers (safe SSR / test fallback) ----------

function hasIndexedDb(): boolean {
  return typeof indexedDB !== "undefined";
}

function openDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) {
          db.createObjectStore(SNAPSHOT_STORE, { keyPath: "userId" });
        }
        if (!db.objectStoreNames.contains(QUEUE_STORE)) {
          const store = db.createObjectStore(QUEUE_STORE, { keyPath: "id" });
          store.createIndex("by_user", "userId", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveOfflineSnapshot(
  userId: string,
  data: Pick<EduData, "roadmaps" | "completions" | "portfolio" | "certificates">,
  resources: Resource[],
  learningNotes: Record<string, string> = {},
): Promise<void> {
  if (!userId) return;
  const db = await openDb();
  if (!db) return;

  const existing = await loadOfflineSnapshot(userId);
  const snapshot: CachedUserSnapshot = {
    userId,
    updatedAt: new Date().toISOString(),
    roadmaps: data.roadmaps,
    completions: data.completions,
    resources,
    portfolio: data.portfolio,
    certificates: data.certificates,
    learningNotes: { ...(existing?.learningNotes ?? {}), ...learningNotes },
  };

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(SNAPSHOT_STORE, "readwrite");
      tx.objectStore(SNAPSHOT_STORE).put(snapshot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadOfflineSnapshot(userId: string): Promise<CachedUserSnapshot | null> {
  if (!userId) return null;
  const db = await openDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(SNAPSHOT_STORE, "readonly");
      const req = tx.objectStore(SNAPSHOT_STORE).get(userId);
      req.onsuccess = () => resolve((req.result as CachedUserSnapshot | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveLearningNoteOffline(
  userId: string,
  roadmapId: string,
  taskId: string,
  note: string,
): Promise<void> {
  const existing = await loadOfflineSnapshot(userId);
  const key = `${roadmapId}:${taskId}`;
  const notes = { ...(existing?.learningNotes ?? {}), [key]: note };
  await saveOfflineSnapshot(
    userId,
    {
      roadmaps: existing?.roadmaps ?? [],
      completions: existing?.completions ?? [],
      portfolio: existing?.portfolio ?? null,
      certificates: existing?.certificates ?? [],
    },
    existing?.resources ?? [],
    notes,
  );
  await enqueueOfflineOperation({
    id: `note-${userId}-${key}-${Date.now()}`,
    userId,
    type: "roadmap.note",
    payload: { roadmapId, taskId, note },
    baseUpdatedAt: existing?.updatedAt ?? null,
    version: 1,
  });
}

export async function getPendingOperations(userId: string): Promise<OfflineSyncOperation[]> {
  if (!userId) return [];
  const db = await openDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(QUEUE_STORE, "readonly");
      const idx = tx.objectStore(QUEUE_STORE).index("by_user");
      const req = idx.getAll(userId);
      req.onsuccess = () => {
        const rows = (req.result as OfflineSyncOperation[] | undefined) ?? [];
        resolve(rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function enqueueOfflineOperation(
  op: Omit<OfflineSyncOperation, "createdAt" | "retries" | "status">,
): Promise<void> {
  const db = await openDb();
  const entry: OfflineSyncOperation = {
    ...op,
    createdAt: new Date().toISOString(),
    retries: 0,
    status: "pending",
  };

  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(QUEUE_STORE, "readwrite");
        tx.objectStore(QUEUE_STORE).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  const all = await getPendingOperations(op.userId);
  emit({
    pendingCount: all.length,
    syncStatus: state.isOnline ? "waiting" : "saved-locally",
  });
}

export async function removeQueuedOperation(opId: string, userId: string): Promise<void> {
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(QUEUE_STORE, "readwrite");
        tx.objectStore(QUEUE_STORE).delete(opId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  const remaining = await getPendingOperations(userId);
  emit({
    pendingCount: remaining.length,
    syncStatus: remaining.length === 0 ? "synced" : "waiting",
  });
}

export async function clearUserOfflineData(userId: string | null): Promise<void> {
  if (!userId) return;
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([SNAPSHOT_STORE, QUEUE_STORE], "readwrite");
      tx.objectStore(SNAPSHOT_STORE).delete(userId);
      const idx = tx.objectStore(QUEUE_STORE).index("by_user");
      const req = idx.getAllKeys(userId);
      req.onsuccess = () => {
        for (const key of req.result ?? []) {
          tx.objectStore(QUEUE_STORE).delete(key);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });

  emit({
    pendingCount: 0,
    conflicts: [],
    syncStatus: "idle",
    lastError: null,
  });
}

export type SyncExecutor = (
  op: OfflineSyncOperation,
) => Promise<{ ok: true } | { ok: false; conflict?: SyncConflict; error: string }>;

let syncing = false;

export async function synchronizePendingQueue(
  userId: string,
  executor: SyncExecutor,
): Promise<void> {
  if (!userId || syncing) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    emit({ isOnline: false, syncStatus: state.pendingCount > 0 ? "saved-locally" : "idle" });
    return;
  }

  const queue = await getPendingOperations(userId);
  if (queue.length === 0) {
    emit({ pendingCount: 0, syncStatus: state.lastSyncedAt ? "synced" : "idle" });
    return;
  }

  syncing = true;
  emit({ syncStatus: "syncing", lastError: null });

  const conflicts: SyncConflict[] = [...state.conflicts];
  let hadFailure = false;

  try {
    for (const op of queue) {
      if (op.status === "conflict") continue;
      const result = await executor(op);
      if (result.ok) {
        await removeQueuedOperation(op.id, userId);
      } else if (result.conflict) {
        conflicts.push(result.conflict);
        emit({ conflicts, syncStatus: "conflict" });
      } else {
        hadFailure = true;
        emit({ syncStatus: "failed", lastError: result.error });
      }
    }

    const remaining = await getPendingOperations(userId);
    if (conflicts.length > 0) {
      emit({ pendingCount: remaining.length, syncStatus: "conflict" });
    } else if (hadFailure) {
      emit({ pendingCount: remaining.length, syncStatus: "failed" });
    } else if (remaining.length === 0) {
      emit({
        pendingCount: 0,
        syncStatus: "synced",
        lastSyncedAt: new Date().toISOString(),
        lastError: null,
      });
    }
  } finally {
    syncing = false;
  }
}

export function resolveConflictInState(operationId: string) {
  emit({
    conflicts: state.conflicts.filter((c) => c.operationId !== operationId),
    syncStatus: state.pendingCount > 0 ? "waiting" : "synced",
  });
}

export function useOnlineConnectivityListener(onOnline?: () => void) {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleOnline = () => {
      emit({ isOnline: true });
      onOnline?.();
    };
    const handleOffline = () => {
      emit({
        isOnline: false,
        syncStatus: state.pendingCount > 0 ? "saved-locally" : "idle",
      });
    };
    emit({ isOnline: navigator.onLine });
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [onOnline]);
}
