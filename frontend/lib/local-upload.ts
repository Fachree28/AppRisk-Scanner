export const LOCAL_SCAN_PREFIX = 'local-';
export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB

export interface LocalScanDraft {
  id: string;
  filename: string;
  file_size: number;
  file_extension: string;
  file_hash: string;
  status: 'local_preview';
  source_type: string;
  uploaded_at: string;
  mime_type: string;
}

const fileStore = new Map<string, File>();
const storageKey = (id: string) => `apprisk.localScan.${id}`;

export function isLocalScanId(value: string) {
  return value.startsWith(LOCAL_SCAN_PREFIX);
}

export function createLocalScanDraft(file: File, sourceType: string): LocalScanDraft {
  const id = `${LOCAL_SCAN_PREFIX}${createId()}`;
  const extension = getExtension(file.name);
  const draft: LocalScanDraft = {
    id,
    filename: file.name,
    file_size: file.size,
    file_extension: extension,
    file_hash: '',
    status: 'local_preview',
    source_type: sourceType || 'unknown',
    uploaded_at: new Date().toISOString(),
    mime_type: file.type || guessMimeType(extension),
  };

  fileStore.set(id, file);

  if (typeof window !== 'undefined') {
    sessionStorage.setItem(storageKey(id), JSON.stringify(draft));
    sessionStorage.setItem('apprisk.lastLocalScanId', id);
  }

  return draft;
}

export function getLocalScanDraft(id: string): LocalScanDraft | null {
  if (!isLocalScanId(id) || typeof window === 'undefined') return null;

  const raw = sessionStorage.getItem(storageKey(id));
  if (!raw) return null;

  try {
    return JSON.parse(raw) as LocalScanDraft;
  } catch {
    return null;
  }
}

export function getLocalScanFile(id: string): File | null {
  if (!isLocalScanId(id)) return null;
  return fileStore.get(id) || null;
}

export function clearLocalScanDraft(id: string) {
  if (!isLocalScanId(id)) return;
  fileStore.delete(id);
  if (typeof window !== 'undefined') {
    sessionStorage.removeItem(storageKey(id));
    if (sessionStorage.getItem('apprisk.lastLocalScanId') === id) {
      sessionStorage.removeItem('apprisk.lastLocalScanId');
    }
  }
}

function createId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function getExtension(filename: string) {
  const parts = filename.split('.');
  if (parts.length < 2) return 'unknown';
  return parts.pop()?.toLowerCase() || 'unknown';
}

function guessMimeType(extension: string) {
  const lower = extension.toLowerCase();
  if (lower === 'zip') return 'application/zip';
  if (lower === 'rar') return 'application/vnd.rar';
  if (lower === 'apk') return 'application/vnd.android.package-archive';
  if (['exe', 'msi', 'dll', 'scr'].includes(lower)) return 'application/octet-stream';
  if (['bat', 'cmd', 'ps1', 'vbs', 'js', 'sh'].includes(lower)) return 'text/plain';
  return 'application/octet-stream';
}
