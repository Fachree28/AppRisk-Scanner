'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiClient, ScanFinding, ScanResponse } from '@/lib/api';
import { readStoredToken, readStoredUser, useAuth } from '@/lib/auth';
import { useModal } from '@/lib/modal';
import { cacheScan, readCachedScan, saveLocalSavedScan, saveLocalSavedScanFromCache } from '@/lib/local-history';
import { Stepper } from '@/components/Stepper';

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), timeoutMs);
    promise
      .then((value) => {
        window.clearTimeout(timer);
        resolve(value);
      })
      .catch((error) => {
        window.clearTimeout(timer);
        reject(error);
      });
  });
}

export default function ResultPage() {
  const params = useParams();
  const router = useRouter();
  const scanId = params.scanId as string;
  const { user, token } = useAuth();
  const { openLoginModal } = useModal();
  const [scan, setScan] = useState<ScanResponse | null>(null);
  const [findings, setFindings] = useState<ScanFinding[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchScan = async () => {
      const cached = readCachedScan(scanId);
      if (cached) {
        setScan(cached);
        if (cached.findings?.length) setFindings(cached.findings);
        setLoading(false);
      }

      try {
        const data = await apiClient.getScan(scanId, token || undefined);
        setScan(data);
        cacheScan(data);
        setError('');
      } catch (err) {
        if (!cached) {
          setError(String(err).replace(/^Error:\s?/, '') || 'Hasil scan tidak dapat dibuka.');
        }
      } finally {
        setLoading(false);
      }

      // Fetch findings secara terpisah (non-blocking) — tidak gagalkan halaman kalau error
      try {
        const details = await apiClient.getScanDetails(scanId, token || undefined);
        setFindings(details.findings || []);
      } catch {
        if (cached?.findings?.length) setFindings(cached.findings);
      }
    };
    void fetchScan();
  }, [scanId, token]);

  const handleSave = async () => {
    if (!scan) return;

    const activeToken = token || readStoredToken();
    const activeUser = user || readStoredUser();

    if (!activeToken || !activeUser) {
      openLoginModal({ type: 'save-scan', scanId, scanName: scan.filename });
      return;
    }

    setSaving(true);
    setError('');

    // Simpan lokal dulu agar tombol ini selalu terasa responsif dan hasil scan tidak hilang
    // ketika backend history lambat. Backend tetap dicoba setelah itu untuk sinkronisasi DB.
    const localSaved = saveLocalSavedScan(activeUser, scan, scan.filename, null);
    if (localSaved) {
      setSaved(true);
      router.push('/history');
    }

    try {
      const remoteSaved = await withTimeout(
        apiClient.saveScan(scanId, scan.filename, '', activeToken),
        8000,
        'Server riwayat belum merespons, hasil scan sudah disimpan secara lokal.',
      );
      saveLocalSavedScanFromCache(activeUser, scanId, scan.filename, remoteSaved);
      if (!localSaved) {
        setSaved(true);
        router.push('/history');
      }
    } catch (err) {
      const message = String(err).replace(/^Error:\s?/, '') || 'Hasil scan gagal disimpan.';
      if (/not authenticated|tidak terautentikasi|unauthorized/i.test(message)) {
        openLoginModal({ type: 'save-scan', scanId, scanName: scan.filename });
        return;
      }
      if (!localSaved) setError(message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="min-h-screen bg-[#050F1D] p-8 text-center text-white">Memuat hasil...</div>;
  if (!scan) return <div className="min-h-screen bg-[#050F1D] p-8 text-center text-red-300">{error || 'Hasil scan tidak ditemukan.'}</div>;

  const riskLevel = scan.risk_level || 'UNKNOWN';
  const riskScore = Math.round(scan.risk_score || 0);
  const isDanger = riskLevel === 'DANGER';
  const isWarning = riskLevel === 'WARNING';
  const statusLabel = isDanger ? 'BAHAYA' : isWarning ? 'WASPADA' : 'AMAN';
  const scoreColor = isDanger ? '#FC0000' : isWarning ? '#F5A623' : '#A7D02B';
  const statusColor = isDanger ? '#FC0000' : isWarning ? '#F5A623' : '#A7D02B';

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#050F1D] pb-10 text-white">
      <section className="mx-auto max-w-[1320px] px-4 pt-5 sm:px-5 lg:px-6">
        <Stepper
          steps={[
            { label: 'Upload File', id: 'upload' },
            { label: 'Preview File', id: 'preview' },
            { label: 'Analisis', id: 'analyze' },
            { label: 'Hasil', id: 'results' },
          ]}
          currentStep="results"
        />

        <p className="mt-8 text-center text-sm text-white/85">Kami telah menyelesaikan analisis terhadap file Anda.</p>

        <div className="mt-6 grid min-w-0 gap-6 overflow-hidden rounded-2xl border border-white/25 bg-[#071321]/55 p-6 shadow-[0_18px_45px_rgba(0,0,0,0.28)] lg:grid-cols-[minmax(0,1.12fr)_minmax(320px,0.88fr)]">
          <div className="min-w-0">
            <div className="min-w-0 overflow-hidden rounded-xl border border-white/20 bg-[#0B182A]/70 p-5">
              <h1 className="break-anywhere max-w-full text-xl font-semibold leading-tight">{scan.filename}</h1>
              <p className="mt-2 text-xs text-white/45">
                {scan.file_extension.toUpperCase()} • {(scan.file_size / 1024 / 1024).toFixed(2)} MB • Diunggah: {new Date(scan.uploaded_at).toLocaleString('id-ID')}
              </p>
              <p className="mt-3 break-all text-xs text-white/75">SHA256: {scan.file_hash}</p>
            </div>

            <h2 className="mt-5 text-xs font-semibold uppercase tracking-wide text-white/90">Analisis Hasil</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {findings.length > 0
                ? findings.slice(0, 4).map((f, i) => (
                    <div key={`ah-${f.id}-${i}`} className="min-h-[92px] rounded-xl border border-white/20 bg-[#0B182A]/55 p-3 text-xs leading-relaxed text-white/85">
                      <p className="font-semibold text-white/95">{f.title}</p>
                      {f.description && <p className="mt-1 text-white/65">{f.description}</p>}
                    </div>
                  ))
                : ['Ekstensi file diperiksa', 'Isi file dianalisis statis', 'Sumber file dinilai', 'Indikator risiko dihitung'].map((item) => (
                    <div key={item} className="min-h-[92px] rounded-xl border border-white/20 bg-[#0B182A]/55 p-3 text-xs leading-relaxed text-white/85">
                      {item}
                    </div>
                  ))
              }
            </div>

            <h2 className="mt-5 text-xs font-semibold uppercase tracking-wide text-white/90">Potensi Dampak</h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(() => {
                const highFindings = findings.filter((f) => f.severity === 'CRITICAL' || f.severity === 'HIGH');
                const display = highFindings.length > 0 ? highFindings : findings.slice(0, 3);
                return display.length > 0
                  ? display.slice(0, 3).map((f, i) => (
                      <div key={`pd-${f.id}-${i}`} className="rounded-xl border border-white/20 bg-[#0B182A]/55 px-4 py-4 text-xs text-white/85">
                        <p className="font-semibold text-white/95">{f.title}</p>
                        {f.description && <p className="mt-1 text-white/65">{f.description}</p>}
                      </div>
                    ))
                  : ['Menjalankan perintah tersembunyi', 'Mengunduh file tambahan', 'Membuka peluang pencurian data'].map((item) => (
                      <div key={item} className="rounded-xl border border-white/20 bg-[#0B182A]/55 px-4 py-4 text-xs text-white/85">
                        {item}
                      </div>
                    ));
              })()}
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <Link href={`/scan/result/${scanId}/details`} className="flex h-12 items-center justify-center rounded-xl bg-[#1C5CEE] px-4 text-sm font-medium text-white transition hover:bg-[#174fce] active:shadow-inner">
                Lihat Detail Analisis
              </Link>
              <Link href="/scan" className="flex h-12 items-center justify-center rounded-xl bg-white px-4 text-sm font-medium text-[#111827] transition hover:bg-[#F3F4F6] active:shadow-inner">
                Scan File Lain
              </Link>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || saved}
                className="flex h-12 items-center justify-center rounded-xl bg-white px-4 text-sm font-medium text-[#111827] transition hover:bg-[#F3F4F6] active:shadow-inner disabled:cursor-not-allowed disabled:opacity-65"
              >
                {saved ? 'Tersimpan di Riwayat' : saving ? 'Menyimpan...' : 'Simpan ke Riwayat'}
              </button>
            </div>
            {error && <p className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>}
          </div>

          <div className="min-w-0">
            <div className="min-w-0 rounded-xl border border-white/20 bg-[#0B182A]/65 p-6">
              <div className="grid grid-cols-2 gap-5">
                <div className="border-r border-white/15 pr-4">
                  <p className="text-xs font-semibold uppercase text-white/90">Skor Risiko</p>
                  <p className="mt-3 text-5xl font-bold" style={{ color: scoreColor }}>{riskScore}<span className="text-3xl text-white">/100</span></p>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/80">
                    <div className="h-full rounded-full" style={{ width: `${riskScore}%`, backgroundColor: scoreColor }} />
                  </div>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase text-white/90">Status</p>
                  <p className="mt-4 text-3xl font-bold" style={{ color: statusColor }}>{statusLabel}</p>
                  <p className="mt-4 text-xs leading-relaxed text-white/80">File menunjukkan tingkat risiko berdasarkan indikator yang berhasil dianalisis.</p>
                </div>
              </div>
            </div>

            <h2 className="mt-6 text-xs font-semibold uppercase tracking-wide text-white/90">Rekomendasi Tindakan</h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              {(() => {
                const withRem = findings.filter((f) => f.remediation?.trim());
                return withRem.length > 0
                  ? withRem.slice(0, 3).map((f, i) => (
                      <div key={`rt-${f.id}-${i}`} className="rounded-xl border border-white/20 bg-[#0B182A]/55 px-4 py-4 text-xs text-white/85">
                        <p className="font-semibold text-white/95">{f.title}</p>
                        <p className="mt-1 text-[#A7D02B]">→ {f.remediation}</p>
                      </div>
                    ))
                  : (isDanger
                      ? ['Jangan jalankan file', 'Gunakan sumber resmi', 'Scan antivirus tambahan']
                      : isWarning
                      ? ['Verifikasi sumber file', 'Gunakan sumber resmi', 'Scan antivirus tambahan']
                      : ['Tetap waspada', 'Gunakan sumber resmi', 'Perbarui software']
                    ).map((item) => (
                      <div key={item} className="rounded-xl border border-white/20 bg-[#0B182A]/55 px-4 py-4 text-xs text-white/85">
                        {item}
                      </div>
                    ));
              })()}
            </div>

            {!user && (
              <div className="mt-5 rounded-xl border border-dashed border-[#1C5CEE] bg-[#071321] px-5 py-4">
                <p className="text-sm font-semibold">Guest Mode Aktif</p>
                <p className="mt-2 text-xs leading-relaxed text-white/75">Login hanya diperlukan jika Anda memilih menyimpan hasil scan ini ke riwayat.</p>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
