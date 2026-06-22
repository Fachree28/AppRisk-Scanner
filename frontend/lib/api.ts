import { getOrCreateGuestSessionId } from './guest-session';

const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/$/, '');

export interface ScanResponse {
  id: string;
  filename: string;
  file_hash: string;
  file_size: number;
  file_extension: string;
  status: string;
  risk_score?: number;
  risk_level?: string;
  source_type: string;
  uploaded_at: string;
  completed_at?: string;
}

export interface ScanFinding {
  id: number;
  category: string;
  severity: string;
  title: string;
  description?: string;
  evidence?: string;
  remediation?: string;
}

export interface UserResponse {
  id: number;
  email: string;
  full_name?: string | null;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: UserResponse;
}

export interface SavedScanResponse {
  id: number;
  scan_id: string;
  name: string;
  notes?: string | null;
  saved_at: string;
  scan?: ScanResponse & { findings: ScanFinding[] };
}

export interface QuickAnalyzePayload {
  filename: string;
  file_size: number;
  file_extension: string;
  mime_type?: string;
  source_type: string;
  file_hash?: string;
}

async function apiError(response: Response): Promise<Error> {
  try {
    const payload = await response.json();
    const detail = payload?.detail;
    if (typeof detail === 'string') return new Error(detail);
    if (Array.isArray(detail)) {
      return new Error(detail.map((item) => {
        const location = Array.isArray(item?.loc) ? item.loc.join('.') : '';
        const message = item?.msg || String(item);
        return location ? `${location}: ${message}` : message;
      }).join(', '));
    }
  } catch {
    // Use the generic status message when the response is not JSON.
  }
  return new Error(`Permintaan gagal (${response.status}). Silakan coba lagi.`);
}

async function request(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    throw new Error(
      'Tidak dapat terhubung ke server AppRisk Scanner. Pastikan backend sedang aktif atau coba lagi beberapa saat.'
    );
  }
}

function apiErrorFromText(statusCode: number, responseText: string): Error {
  try {
    const payload = JSON.parse(responseText);
    const detail = payload?.detail;
    if (typeof detail === 'string') return new Error(detail);
    if (Array.isArray(detail)) {
      return new Error(detail.map((item) => {
        const location = Array.isArray(item?.loc) ? item.loc.join('.') : '';
        const message = item?.msg || String(item);
        return location ? `${location}: ${message}` : message;
      }).join(', '));
    }
  } catch {
    // ignore invalid JSON
  }
  return new Error(`Permintaan gagal (${statusCode}). Silakan coba lagi.`);
}

function scanAccessHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const guestSessionId = getOrCreateGuestSessionId();
  if (guestSessionId) headers['X-Guest-Session-ID'] = guestSessionId;
  return headers;
}

export const apiClient = {
  async register(email: string, password: string, fullName: string) {
    const res = await request(`${API_URL}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, full_name: fullName }),
    });
    if (!res.ok) throw await apiError(res);
    return res.json() as Promise<TokenResponse>;
  },

  async login(email: string, password: string) {
    const res = await request(`${API_URL}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) throw await apiError(res);
    return res.json() as Promise<TokenResponse>;
  },


  async getMe(token: string) {
    const res = await request(`${API_URL}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw await apiError(res);
    return res.json() as Promise<UserResponse>;
  },

  async uploadFile(file: File, token?: string, sourceType = 'unknown') {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('source_type', sourceType);

    const res = await request(`${API_URL}/api/v1/scans/upload`, {
      method: 'POST',
      headers: scanAccessHeaders(token),
      body: formData,
    });
    if (!res.ok) throw await apiError(res);
    return res.json() as Promise<ScanResponse>;
  },


  async quickAnalyze(payload: QuickAnalyzePayload, token?: string, options?: { signal?: AbortSignal }) {
    const res = await request(`${API_URL}/api/v1/scans/quick-analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...scanAccessHeaders(token),
      },
      body: JSON.stringify(payload),
      signal: options?.signal,
    });
    if (!res.ok) throw await apiError(res);
    return res.json() as Promise<ScanResponse>;
  },

  async uploadFileWithProgress(
    file: File,
    token?: string,
    sourceType = 'unknown',
    options?: { signal?: AbortSignal; onProgress?: (percent: number) => void },
  ) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('source_type', sourceType);

    return new Promise<ScanResponse>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      let settled = false;

      const settleReject = (error: Error) => {
        if (settled) return;
        settled = true;
        reject(error);
      };
      const settleResolve = (value: ScanResponse) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };

      xhr.open('POST', `${API_URL}/api/v1/scans/upload`);
      const headers = scanAccessHeaders(token);
      Object.entries(headers).forEach(([key, value]) => xhr.setRequestHeader(key, value));

      xhr.upload.onprogress = (event) => {
        if (!event.lengthComputable || !options?.onProgress) return;
        const percent = Math.max(0, Math.min(100, Math.round((event.loaded / event.total) * 100)));
        options.onProgress(percent);
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            settleResolve(JSON.parse(xhr.responseText) as ScanResponse);
          } catch {
            settleReject(new Error('Respons upload tidak dapat dibaca.'));
          }
          return;
        }
        settleReject(apiErrorFromText(xhr.status, xhr.responseText));
      };

      xhr.onerror = () => settleReject(new Error('Tidak dapat terhubung ke server AppRisk Scanner. Pastikan backend sedang aktif atau coba lagi beberapa saat.'));
      xhr.onabort = () => settleReject(new Error('Upload file dibatalkan atau melewati batas waktu.'));
      xhr.ontimeout = () => settleReject(new Error('Upload file terlalu lama. Coba gunakan file yang lebih kecil atau ulangi proses scan.'));
      xhr.timeout = 120000;

      if (options?.signal) {
        if (options.signal.aborted) {
          xhr.abort();
          return;
        }
        options.signal.addEventListener('abort', () => xhr.abort(), { once: true });
      }

      xhr.send(formData);
    });
  },

  async getScan(scanId: string, token?: string, options?: { signal?: AbortSignal }) {
    const res = await request(`${API_URL}/api/v1/scans/${scanId}`, {
      headers: scanAccessHeaders(token),
      signal: options?.signal,
    });
    if (!res.ok) throw await apiError(res);
    return res.json() as Promise<ScanResponse>;
  },

  async analyzeScan(scanId: string, token?: string, options?: { signal?: AbortSignal }) {
    const res = await request(`${API_URL}/api/v1/scans/${scanId}/analyze`, {
      method: 'POST',
      headers: scanAccessHeaders(token),
      signal: options?.signal,
    });
    if (!res.ok) throw await apiError(res);
    return res.json() as Promise<ScanResponse>;
  },

  async getScanDetails(scanId: string, token?: string) {
    const res = await request(`${API_URL}/api/v1/scans/${scanId}/details`, {
      headers: scanAccessHeaders(token),
    });
    if (!res.ok) throw await apiError(res);
    return res.json() as Promise<ScanResponse & { findings: ScanFinding[] }>;
  },

  async saveScan(scanId: string, name: string, notes: string, token: string) {
    const res = await request(`${API_URL}/api/v1/history/${scanId}/save`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...scanAccessHeaders(token),
      },
      body: JSON.stringify({ name, notes }),
    });
    if (!res.ok) throw await apiError(res);
    return res.json() as Promise<SavedScanResponse>;
  },

  async getSavedScans(token: string) {
    const res = await request(`${API_URL}/api/v1/history/saved`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw await apiError(res);
    return res.json() as Promise<SavedScanResponse[]>;
  },

  async getSavedScan(savedScanId: number, token: string) {
    const res = await request(`${API_URL}/api/v1/history/${savedScanId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw await apiError(res);
    return res.json() as Promise<SavedScanResponse>;
  },

  async deleteSavedScan(savedScanId: number, token: string) {
    const res = await request(`${API_URL}/api/v1/history/${savedScanId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw await apiError(res);
    return res.json();
  },
};
