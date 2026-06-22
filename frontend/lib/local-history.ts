import type { SavedScanResponse, ScanFinding, ScanResponse, UserResponse } from './api';

export type LocalHistoryUser = Pick<UserResponse, 'id' | 'email'> | null | undefined;

export interface PendingSaveScanIntent {
  scanId: string;
  scanName: string;
}

const LOCAL_HISTORY_PREFIX = 'apprisk.localHistory.v2';
const PENDING_SAVE_KEY = 'apprisk.pendingSaveScan';
const LAST_SCAN_PREFIX = 'apprisk:last-scan:';

function userKey(user: LocalHistoryUser): string | null {
  if (!user) return null;
  if (typeof user.id === 'number') return `user-${user.id}`;
  if (user.email) return `email-${user.email.toLowerCase()}`;
  return null;
}

function historyKey(user: LocalHistoryUser): string | null {
  const key = userKey(user);
  return key ? `${LOCAL_HISTORY_PREFIX}:${key}` : null;
}

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function readCachedScan(scanId: string): (ScanResponse & { findings?: ScanFinding[] }) | null {
  if (typeof window === 'undefined') return null;
  return safeParse<ScanResponse & { findings?: ScanFinding[] }>(sessionStorage.getItem(`${LAST_SCAN_PREFIX}${scanId}`));
}

export function cacheScan(scan: ScanResponse & { findings?: ScanFinding[] }) {
  if (typeof window === 'undefined' || !scan?.id) return;
  sessionStorage.setItem(`${LAST_SCAN_PREFIX}${scan.id}`, JSON.stringify(scan));
}

export function readLocalSavedScans(user: LocalHistoryUser): SavedScanResponse[] {
  if (typeof window === 'undefined') return [];
  const key = historyKey(user);
  if (!key) return [];
  const parsed = safeParse<SavedScanResponse[]>(localStorage.getItem(key));
  return Array.isArray(parsed) ? parsed : [];
}

function writeLocalSavedScans(user: LocalHistoryUser, items: SavedScanResponse[]) {
  if (typeof window === 'undefined') return;
  const key = historyKey(user);
  if (!key) return;
  localStorage.setItem(key, JSON.stringify(items));
}

export function saveLocalSavedScan(
  user: LocalHistoryUser,
  scan: ScanResponse & { findings?: ScanFinding[] },
  name?: string,
  notes?: string | null,
): SavedScanResponse | null {
  if (!scan?.id) return null;
  const existing = readLocalSavedScans(user);
  const normalizedScan = { ...scan, findings: scan.findings || [] } as ScanResponse & { findings: ScanFinding[] };
  const existingItem = existing.find((item) => item.scan_id === scan.id);
  const saved: SavedScanResponse = {
    id: existingItem?.id || Date.now(),
    scan_id: scan.id,
    name: (name || existingItem?.name || scan.filename || 'Hasil scan').trim(),
    notes: notes ?? existingItem?.notes ?? null,
    saved_at: existingItem?.saved_at || new Date().toISOString(),
    scan: normalizedScan,
  };
  const next = [saved, ...existing.filter((item) => item.scan_id !== scan.id)];
  writeLocalSavedScans(user, next);
  return saved;
}

export function saveLocalSavedScanFromCache(
  user: LocalHistoryUser,
  scanId: string,
  scanName?: string,
  remoteSaved?: SavedScanResponse,
): SavedScanResponse | null {
  if (remoteSaved?.scan) {
    return saveLocalSavedScan(user, remoteSaved.scan, remoteSaved.name || scanName || remoteSaved.scan.filename, remoteSaved.notes || null);
  }
  const cached = readCachedScan(scanId);
  if (!cached) return null;
  return saveLocalSavedScan(user, cached, scanName || cached.filename, null);
}

export function mergeSavedScans(remoteItems: SavedScanResponse[], localItems: SavedScanResponse[]): SavedScanResponse[] {
  const byScanId = new Map<string, SavedScanResponse>();
  for (const item of localItems) byScanId.set(item.scan_id, item);
  for (const item of remoteItems) byScanId.set(item.scan_id, item);
  return Array.from(byScanId.values()).sort((a, b) => {
    const aTime = new Date(a.saved_at || a.scan?.completed_at || 0).getTime();
    const bTime = new Date(b.saved_at || b.scan?.completed_at || 0).getTime();
    return bTime - aTime;
  });
}

export function getLocalSavedScan(user: LocalHistoryUser, savedScanId: number): SavedScanResponse | null {
  return readLocalSavedScans(user).find((item) => item.id === savedScanId) || null;
}

export function getLocalSavedScanByScanId(user: LocalHistoryUser, scanId: string): SavedScanResponse | null {
  return readLocalSavedScans(user).find((item) => item.scan_id === scanId) || null;
}

export function storePendingSaveIntent(intent: PendingSaveScanIntent) {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(PENDING_SAVE_KEY, JSON.stringify(intent));
}

export function readPendingSaveIntent(): PendingSaveScanIntent | null {
  if (typeof window === 'undefined') return null;
  return safeParse<PendingSaveScanIntent>(sessionStorage.getItem(PENDING_SAVE_KEY));
}

export function clearPendingSaveIntent() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(PENDING_SAVE_KEY);
}
