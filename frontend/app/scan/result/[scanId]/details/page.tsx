'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiClient, ScanFinding, ScanResponse } from '@/lib/api';
import { readStoredToken, useAuth } from '@/lib/auth';
import { getLocalSavedScan, getLocalSavedScanByScanId } from '@/lib/local-history';

const ICON_BASE = '/assets/apprisk/icons';

function statusLabel(level?: string | null) {
  if (level === 'DANGER') return 'BAHAYA';
  if (level === 'WARNING') return 'WASPADA';
  if (level === 'SAFE') return 'AMAN';
  return 'UNKNOWN';
}

function riskColor(level?: string | null) {
  if (level === 'DANGER') return '#FC0000';
  if (level === 'WARNING') return '#F98322';
  if (level === 'SAFE') return '#A7D02B';
  return '#CBD5E1';
}

function severityLabel(severity?: string) {
  if (severity === 'CRITICAL' || severity === 'HIGH') return 'TINGGI';
  if (severity === 'MEDIUM') return 'SEDANG';
  if (severity === 'LOW') return 'RENDAH';
  return 'INFO';
}

function severityColor(severity?: string) {
  if (severity === 'CRITICAL' || severity === 'HIGH') return '#FC0000';
  if (severity === 'MEDIUM') return '#F59E0B';
  if (severity === 'LOW') return '#A7D02B';
  return '#94A3B8';
}

function formatSize(bytes?: number) {
  if (!bytes && bytes !== 0) return '-';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function sourceLabel(value?: string | null) {
  const labels: Record<string, string> = {
    official_website: 'Website Resmi',
    trusted_repository: 'Github / Repository',
    email_link: 'Link Email',
    whatsapp_telegram: 'Whatsapp / Telegram',
    unofficial_forum_or_site: 'Forum tidak resmi',
    shortlink: 'Shortlink',
    unknown: 'Upload Pengguna',
  };
  return labels[value || 'unknown'] || 'Upload Pengguna';
}

function findingIcon(index: number) {
  const icons = ['icon14.png', 'icon33.png', 'icon42.png', 'icon57.png', 'icon30.png', 'icon31.png'];
  return icons[index % icons.length];
}

function fallbackFindings(scan: ScanResponse & { findings: ScanFinding[] }) {
  if (scan.findings.length) return scan.findings;
  return [
    {
      id: 0,
      category: 'Summary',
      severity: scan.risk_level === 'SAFE' ? 'LOW' : 'MEDIUM',
      title: 'Tidak ada temuan teknis rinci',
      description: 'Sistem tidak menyimpan temuan teknis spesifik, tetapi skor tetap dihitung dari indikator file dan sumber.',
      evidence: '',
      remediation: 'Gunakan hasil ini sebagai pemeriksaan awal dan tetap gunakan sumber resmi.',
    },
  ];
}

export default function TechnicalDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const scanId = params.scanId as string;
  const { user, token } = useAuth();
  const [scan, setScan] = useState<(ScanResponse & { findings: ScanFinding[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const query = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const fromHistory = query?.get('from') === 'history';
  const savedScanId = query?.get('savedScanId');

  useEffect(() => {
    let cancelled = false;
    const fetchDetails = async () => {
      setLoading(true);
      try {
        const activeToken = token || readStoredToken() || undefined;
        const data = await apiClient.getScanDetails(scanId, activeToken);
        if (!cancelled) setScan(data);
      } catch (err) {
        try {
          const activeToken = token || readStoredToken();
          if (savedScanId && activeToken) {
            const saved = await apiClient.getSavedScan(Number(savedScanId), activeToken);
            if (!cancelled && saved.scan) {
              setScan(saved.scan);
              return;
            }
          }
        } catch {
          // Keep trying local fallbacks below.
        }

        const localSaved = savedScanId
          ? getLocalSavedScan(user, Number(savedScanId))
          : getLocalSavedScanByScanId(user, scanId);
        if (!cancelled && localSaved?.scan) {
          setScan(localSaved.scan);
          return;
        }

        if (!cancelled) {
          const cached = typeof window !== 'undefined' ? sessionStorage.getItem(`apprisk:last-scan:${scanId}`) : null;
          if (cached) {
            try {
              const parsed = JSON.parse(cached) as ScanResponse & { findings?: ScanFinding[] };
              setScan({ ...parsed, findings: parsed.findings || [] });
              return;
            } catch {
              // Fall through to visible error.
            }
          }
          setError(String(err).replace(/^Error:\s?/, '') || 'Detail analisis tidak dapat dibuka.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void fetchDetails();
    return () => {
      cancelled = true;
    };
  }, [scanId, token, user]);

  const findings = useMemo(() => (scan ? fallbackFindings(scan) : []), [scan]);
  const highCount = findings.filter((item) => item.severity === 'CRITICAL' || item.severity === 'HIGH').length;
  const mediumCount = findings.filter((item) => item.severity === 'MEDIUM').length;
  const lowCount = findings.filter((item) => item.severity === 'LOW').length;

  if (loading) return <main className="min-h-screen bg-[#050F1D] p-10 text-center text-white">Memuat detail analisis...</main>;
  if (!scan) return <main className="min-h-screen bg-[#050F1D] p-10 text-center text-red-300">{error || 'Detail tidak ditemukan.'}</main>;

  const score = Math.round(scan.risk_score || 0);
  const level = scan.risk_level || 'UNKNOWN';
  const color = riskColor(level);
  const backHref = fromHistory && savedScanId ? `/history/${savedScanId}` : `/scan/result/${scanId}`;

  return (
    <main className="min-h-screen bg-[#050F1D] text-white">
      <section className="mx-auto max-w-[1480px] px-4 pb-12 pt-12 sm:px-5 lg:px-6">
        <button onClick={() => router.push(backHref)} className="text-[17px] text-[#1C5CEE] hover:underline">‹ Kembali</button>

        <div className="mt-12 grid gap-8 lg:grid-cols-[1fr_580px] lg:items-start">
          <div>
            <h1 className="text-[clamp(3.4rem,6vw,6.5rem)] font-extrabold leading-none tracking-[-0.07em] text-white">
              Detail <span className="text-[#1C5CEE]">Analisis</span> File
            </h1>
            <p className="mt-6 text-[19px] leading-relaxed text-white/88">Analisis mendalam terhadap file untuk mendeteksi ancaman dan perilaku berisiko.</p>

            <div className="mt-12 rounded-[12px] border border-white/22 bg-[#071321]/75 p-6">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
                <span className="flex h-[76px] w-[76px] items-center justify-center rounded-[14px] bg-[#86B70B]">
                  <img src={`${ICON_BASE}/icon4.png`} alt="" className="h-12 w-12 object-contain" />
                </span>
                <div className="grid flex-1 gap-5 text-sm text-white/88 sm:grid-cols-4">
                  <div><p className="break-anywhere font-bold text-white">{scan.filename}</p></div>
                  <div><p className="text-white/65">Tipe File</p><p>{scan.file_extension.toUpperCase()}</p></div>
                  <div><p className="text-white/65">Ukuran</p><p>{formatSize(scan.file_size)}</p></div>
                  <div><p className="text-white/65">Sumber</p><p>{sourceLabel(scan.source_type)}</p></div>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-[12px] border border-white/22 bg-[#071321]/75 p-8">
            <div className="grid grid-cols-2 gap-8">
              <div className="border-r border-white/15 pr-8">
                <p className="text-sm font-bold uppercase">Skor Risiko ⓘ</p>
                <p className="mt-4 text-[64px] font-extrabold" style={{ color }}>{score}<span className="text-3xl text-white">/100</span></p>
                <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/85"><div className="h-full rounded-full" style={{ width: `${score}%`, backgroundColor: color }} /></div>
                <span className="mt-4 inline-flex rounded-[6px] border px-3 py-1 text-sm font-bold" style={{ borderColor: color, color }}>{level === 'DANGER' ? 'TINGGI' : level === 'WARNING' ? 'SEDANG' : 'RENDAH'}</span>
              </div>
              <div>
                <p className="text-sm font-bold uppercase">Status</p>
                <p className="mt-6 text-[42px] font-extrabold" style={{ color }}>{statusLabel(level)}</p>
                <p className="mt-7 text-[17px] leading-relaxed text-white/86">File menunjukkan beberapa indikator berisiko dan perlu dihindari atau diverifikasi lebih lanjut.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-4 rounded-[10px] border border-white/22 bg-[#071321]/75 px-8 py-5 text-sm sm:grid-cols-4">
          <p>✅ Total item Diperiksa : <span className="font-bold text-fuchsia-400">{findings.length}</span></p>
          <p>✅ Temuan Risiko Tinggi : <span className="font-bold text-red-400">{highCount}</span></p>
          <p>✅ Temuan Risiko Sedang : <span className="font-bold text-orange-400">{mediumCount}</span></p>
          <p>✅ Temuan Risiko Rendah : <span className="font-bold text-[#A7D02B]">{lowCount}</span></p>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-4">
          <section className="rounded-[12px] border border-white/22 bg-[#071321]/75 p-5">
            <h2 className="flex items-center gap-3 text-[16px] font-bold"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1C5CEE]">1</span>Ringkasan Hasil</h2>
            <p className="ml-10 mt-1 text-xs text-white/65">Alasan Analisis</p>
            <div className="mt-5 space-y-3">
              {findings.slice(0, 4).map((finding, index) => (
                <article key={`${finding.title}-${index}`} className="rounded-[10px] border border-white/18 bg-[#0B182A]/72 p-4">
                  <div className="flex gap-3">
                    <img src={`${ICON_BASE}/${findingIcon(index)}`} alt="" className="h-10 w-10 rounded-lg object-contain" />
                    <div>
                      <div className="flex items-center gap-2"><h3 className="text-sm font-bold">{finding.title}</h3><span className="rounded border px-2 py-0.5 text-[10px] font-bold" style={{ borderColor: severityColor(finding.severity), color: severityColor(finding.severity) }}>{severityLabel(finding.severity)}</span></div>
                      <p className="mt-2 text-xs leading-relaxed text-white/78">{finding.description}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="rounded-[12px] border border-white/22 bg-[#071321]/75 p-5">
            <h2 className="flex items-center gap-3 text-[16px] font-bold"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1C5CEE]">2</span>Detail Teknis Analisis</h2>
            <p className="ml-10 mt-1 text-xs text-white/65">Hasil Pemeriksaan mendalam terhadap file</p>
            <div className="mt-5 space-y-3">
              {findings.map((finding, index) => (
                <article key={`${finding.title}-${index}`} className="rounded-[9px] border border-white/18 bg-[#0B182A]/72 p-3">
                  <div className="flex items-center gap-3">
                    <img src={`${ICON_BASE}/${findingIcon(index + 1)}`} alt="" className="h-8 w-8 rounded-md object-contain" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2"><h3 className="truncate text-sm font-bold">{finding.category}</h3><span className="rounded border px-2 py-0.5 text-[10px] font-bold" style={{ borderColor: severityColor(finding.severity), color: severityColor(finding.severity) }}>{severityLabel(finding.severity)}</span></div>
                      <p className="mt-1 line-clamp-2 text-xs text-white/72">{finding.title}</p>
                    </div>
                    <span className="text-[#1C5CEE]">›</span>
                  </div>
                  {finding.evidence && <p className="mt-3 break-all rounded bg-black/25 px-3 py-2 text-[11px] text-white/62">Evidence: {finding.evidence}</p>}
                </article>
              ))}
            </div>
          </section>

          <section className="rounded-[12px] border border-white/22 bg-[#071321]/75 p-5">
            <h2 className="flex items-center gap-3 text-[16px] font-bold"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1C5CEE]">3</span>Potensi Dampak</h2>
            <p className="ml-10 mt-1 text-xs text-white/65">Kemungkinan dampak jika file dijalankan</p>
            <div className="mt-5 space-y-3">
              {(() => {
                const highFindings = findings.filter((f) => f.severity === 'CRITICAL' || f.severity === 'HIGH');
                const displayFindings = highFindings.length > 0 ? highFindings : findings;
                if (displayFindings.length === 0) {
                  return (
                    <article className="rounded-[10px] border border-white/18 bg-[#0B182A]/72 p-4">
                      <h3 className="text-sm font-bold">Tidak ada dampak terdeteksi</h3>
                      <p className="mt-2 text-xs leading-relaxed text-white/72">File ini tidak menunjukkan indikator dampak berisiko tinggi.</p>
                    </article>
                  );
                }
                return displayFindings.map((f, index) => (
                  <article key={`impact-${f.id}-${index}`} className="rounded-[10px] border border-white/18 bg-[#0B182A]/72 p-4">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="text-sm font-bold">{f.title}</h3>
                      <span className="rounded border px-2 py-0.5 text-[10px] font-bold" style={{ borderColor: severityColor(f.severity), color: severityColor(f.severity) }}>{severityLabel(f.severity)}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-white/72">{f.description || 'Tidak ada deskripsi tambahan.'}</p>
                    {f.evidence && <p className="mt-2 break-all rounded bg-black/25 px-3 py-1.5 text-[11px] text-white/60">Evidence: {f.evidence}</p>}
                  </article>
                ));
              })()}
            </div>
          </section>

          <section className="rounded-[12px] border border-white/22 bg-[#071321]/75 p-5">
            <h2 className="flex items-center gap-3 text-[16px] font-bold"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1C5CEE]">4</span>Rekomendasi Tindakan</h2>
            <p className="ml-10 mt-1 text-xs text-white/65">Langkah yang disarankan untuk kamu</p>
            <div className="mt-5 space-y-3">
              {(() => {
                const withRemediation = findings.filter((f) => f.remediation && f.remediation.trim().length > 0);
                if (withRemediation.length === 0) {
                  const fallbackRecs =
                    level === 'SAFE'
                      ? [['Tetap waspada', 'File terlihat aman, namun selalu unduh dari sumber resmi dan terpercaya.'], ['Perbarui software secara berkala', 'Pastikan sistem dan antivirus selalu diperbarui untuk perlindungan optimal.']]
                      : [['Jangan jalankan file', 'Hindari menjalankan file karena berisiko tinggi terhadap sistem kamu.'], ['Gunakan sumber resmi', 'Unduh software hanya dari situs resmi atau sumber terpercaya.'], ['Lakukan scan antivirus tambahan', 'Gunakan antivirus lain untuk memastikan tidak ada ancaman tersembunyi.'], ['Hapus file jika tidak diperlukan', 'Jika file tidak diperlukan, segera hapus untuk mengurangi risiko.']];
                  return fallbackRecs.map(([title, desc]) => (
                    <article key={title} className="rounded-[10px] border border-white/18 bg-[#0B182A]/72 p-4">
                      <h3 className="text-sm font-bold">{title}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-white/72">{desc}</p>
                    </article>
                  ));
                }
                return withRemediation.map((f, index) => (
                  <article key={`rem-${f.id}-${index}`} className="rounded-[10px] border border-white/18 bg-[#0B182A]/72 p-4">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="text-sm font-bold">{f.title}</h3>
                      <span className="rounded border px-2 py-0.5 text-[10px] font-bold" style={{ borderColor: severityColor(f.severity), color: severityColor(f.severity) }}>{severityLabel(f.severity)}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#A7D02B]">→ {f.remediation}</p>
                  </article>
                ));
              })()}
            </div>
          </section>
        </div>

        <div className="mt-8 flex flex-col justify-center gap-4 rounded-[10px] border border-white/22 bg-[#071321]/75 p-5 sm:flex-row">
          <Link href="/scan" className="flex h-12 min-w-[220px] items-center justify-center rounded-[10px] border border-white/20 px-8 font-semibold transition hover:border-[#1C5CEE]">Scan File Lain</Link>
          <Link href="/history" className="flex h-12 min-w-[220px] items-center justify-center rounded-[10px] border border-white/20 px-8 font-semibold transition hover:border-[#1C5CEE]">Kembali ke Riwayat</Link>
        </div>
      </section>
    </main>
  );
}
