'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiClient, SavedScanResponse, ScanFinding, ScanResponse } from '@/lib/api';
import { readStoredToken, useAuth } from '@/lib/auth';
import { useModal } from '@/lib/modal';
import { getLocalSavedScan } from '@/lib/local-history';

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

function threatText(level?: string | null) {
  if (level === 'DANGER') return 'TINGGI';
  if (level === 'WARNING') return 'SEDANG';
  if (level === 'SAFE') return 'RENDAH';
  return 'UNKNOWN';
}

function formatDate(value?: string) {
  if (!value) return '-';
  return new Date(value).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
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
    unofficial_forum_or_site: 'Forum / Website tidak resmi',
    shortlink: 'Shortlink',
    unknown: 'Upload File',
  };
  return labels[value || 'unknown'] || 'Upload File';
}

function findingReasons(findings: ScanFinding[]) {
  if (!findings.length) return ['Tidak ada temuan berisiko tinggi yang tersimpan.'];
  return findings.slice(0, 4).map((finding) => finding.description || finding.title);
}

export default function SavedScanPage() {
  const params = useParams();
  const router = useRouter();
  const { user, token, isLoading } = useAuth();
  const { setShowLoginModal } = useModal();
  const savedScanId = Number(params.savedScanId);
  const [savedScan, setSavedScan] = useState<SavedScanResponse | null>(null);
  const [scan, setScan] = useState<(ScanResponse & { findings: ScanFinding[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isLoading) return;
    const activeToken = token || readStoredToken();
    if (!user || !activeToken || Number.isNaN(savedScanId)) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const fetchData = async () => {
      setLoading(true);
      setError('');
      try {
        const saved = await apiClient.getSavedScan(savedScanId, activeToken);
        if (!cancelled) {
          setSavedScan(saved);
          setScan(saved.scan || null);
        }
      } catch (err) {
        const localSaved = getLocalSavedScan(user, savedScanId);
        if (!cancelled && localSaved) {
          setSavedScan(localSaved);
          setScan(localSaved.scan || null);
          setError('');
          return;
        }
        const message = String(err).replace(/^Error:\s?/, '') || 'Riwayat tidak dapat dibuka.';
        if (!cancelled) setError(message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void fetchData();
    return () => {
      cancelled = true;
    };
  }, [user, token, isLoading, savedScanId]);

  const reasons = useMemo(() => findingReasons(scan?.findings || []), [scan]);

  if (isLoading || loading) return <main className="min-h-screen bg-[#050F1D] p-10 text-center text-white">Memuat detail riwayat...</main>;

  if (!user) {
    return (
      <main className="min-h-screen bg-[#050F1D] p-10 text-center text-white">
        <p>Login diperlukan untuk membuka detail riwayat.</p>
        <button onClick={() => setShowLoginModal(true)} className="mt-5 rounded-xl bg-[#1C5CEE] px-6 py-3 font-semibold">Login</button>
      </main>
    );
  }

  if (!scan || !savedScan) {
    return (
      <main className="min-h-screen bg-[#050F1D] p-10 text-center text-white">
        <p>{error || 'Riwayat scan tidak ditemukan.'}</p>
        <Link href="/history" className="mt-5 inline-flex rounded-xl bg-[#1C5CEE] px-6 py-3 font-semibold">Kembali ke Riwayat</Link>
      </main>
    );
  }

  const level = scan.risk_level || 'UNKNOWN';
  const score = Math.round(scan.risk_score || 0);
  const color = riskColor(level);
  const danger = level === 'DANGER';

  return (
    <main className="min-h-screen bg-[#050F1D] text-white">
      <section className="mx-auto max-w-[1480px] px-4 pb-12 pt-12 sm:px-5 lg:px-6">
        <Link href="/history" className="inline-flex items-center gap-2 text-[17px] text-[#1C5CEE] hover:underline">‹ Kembali ke Riwayat</Link>

        <h1 className="mt-9 text-[clamp(3.2rem,6vw,6.2rem)] font-extrabold leading-none tracking-[-0.065em] text-white">
          Detail Riwayat <span className="text-[#1C5CEE]">Pemeriksaan</span>
        </h1>

        <div className="mt-9 flex flex-col gap-4 sm:flex-row sm:items-center">
          <span className="flex h-[64px] w-[64px] items-center justify-center rounded-[12px] bg-[#86B70B]">
            <img src={`${ICON_BASE}/icon4.png`} alt="" className="h-11 w-11 object-contain" />
          </span>
          <div>
            <p className="break-anywhere text-[23px] font-bold">{scan.filename}</p>
            <p className="mt-2 text-[18px] text-white/88">{formatDate(scan.completed_at || savedScan.saved_at)} <span className="mx-4">Sumber: {sourceLabel(scan.source_type)}</span></p>
          </div>
        </div>

        <div className="mt-7 grid gap-8 lg:grid-cols-[1fr_330px]">
          <div className="rounded-[12px] border border-white/22 bg-[#071321]/75 p-7">
            <div className="grid gap-7 md:grid-cols-[0.9fr_1fr_1.25fr]">
              <div className="flex items-center gap-5 border-r border-white/15 pr-7">
                <div className="flex h-[72px] w-[72px] items-center justify-center rounded-[14px] bg-red-600/15 text-5xl" style={{ color }}>!</div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-white/90">Status</p>
                  <p className="mt-2 text-[34px] font-extrabold" style={{ color }}>{statusLabel(level)}</p>
                  <p className="mt-2 text-sm text-white/80">{danger ? 'Ancaman Terdeteksi' : 'Perlu Verifikasi'}</p>
                </div>
              </div>
              <div className="border-r border-white/15 pr-7">
                <p className="text-xs font-semibold uppercase tracking-wide text-white/90">Skor Risiko</p>
                <p className="mt-2 text-[40px] font-extrabold" style={{ color }}>{score}<span className="text-lg text-white">/100</span></p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/85"><div className="h-full rounded-full" style={{ width: `${score}%`, backgroundColor: color }} /></div>
                <p className="mt-3 text-sm text-white/80">Tingkat risiko {threatText(level).toLowerCase()}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-white/90">Tingkat Ancaman</p>
                <span className="mt-3 inline-flex rounded-[6px] border px-3 py-1 text-sm font-bold" style={{ borderColor: color, color }}>{threatText(level)}</span>
                <p className="mt-5 text-[16px] leading-relaxed text-white/86">Disarankan untuk {danger ? 'tidak menjalankan file ini' : 'memeriksa sumber file sebelum menjalankan'}.</p>
              </div>
            </div>
          </div>

          <div className="grid gap-3">
            <Link href="/scan" className="flex h-[72px] items-center justify-between rounded-[10px] bg-[#1C5CEE] px-8 text-[18px] font-semibold text-white transition hover:bg-[#174fce]">Scan File Lagi <span className="text-4xl">→</span></Link>
            <Link href={`/scan/result/${scan.id}/details?from=history&savedScanId=${savedScan.id}`} className="flex h-[66px] items-center justify-center rounded-[10px] bg-white px-8 text-[16px] font-semibold text-[#111827] transition hover:bg-[#F3F4F6]">Lihat Detail Teknis</Link>
          </div>
        </div>

        <div className="mt-8 grid gap-5 lg:grid-cols-[1fr_240px]">
          <div className="rounded-[12px] border border-white/22 bg-[#071321]/70 p-7">
            <div className="border-b border-white/15 pb-4 text-[#1C5CEE]">Ringkasan</div>
            <div className="mt-5 grid gap-7 lg:grid-cols-3">
              <section className="border-r border-white/15 pr-6">
                <h2 className="flex items-center gap-4 text-[15px] font-bold uppercase"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#63B842]">⌕</span>Alasan Analisis</h2>
                <p className="mt-5 leading-relaxed text-white/88">Berdasarkan hasil pemindaian, file ini memiliki indikator risiko berikut:</p>
                <ul className="mt-5 space-y-4 text-sm leading-relaxed text-white/85">
                  {reasons.map((reason, index) => <li key={index} className="flex gap-3"><span className="mt-1.5 h-3 w-3 shrink-0 rounded-full bg-[#FC0000]" />{reason}</li>)}
                </ul>
              </section>
              <section className="border-r border-white/15 pr-6">
                <h2 className="flex items-center gap-4 text-[15px] font-bold uppercase"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#4AA032]">⚠</span>Potensi Dampak</h2>
                <p className="mt-5 leading-relaxed text-white/88">Jika dijalankan, file dapat berpotensi menimbulkan dampak berikut:</p>
                <ul className="mt-5 space-y-4 text-sm text-white/85">
                  {['Pencurian data pribadi dan kredensial', 'Akses tidak sah ke sistem', 'Instalasi malware tambahan', 'Kerusakan atau pengambilalihan sistem'].map((item) => <li key={item}>▣ {item}</li>)}
                </ul>
              </section>
              <section>
                <h2 className="flex items-center gap-4 text-[15px] font-bold uppercase"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#4AA032]">✓</span>Rekomendasi Tindakan</h2>
                <ul className="mt-5 space-y-4 text-sm leading-relaxed text-white/85">
                  {['Jangan menjalankan file ini', 'Hapus file dari perangkat Anda jika sumber tidak jelas', 'Pastikan antivirus Anda selalu diperbarui', 'Unduh ulang hanya dari sumber resmi atau terpercaya'].map((item) => <li key={item} className="flex gap-3"><span className="text-[#A7D02B]">●</span>{item}</li>)}
                </ul>
              </section>
            </div>
          </div>

          <aside className="rounded-[12px] border border-white/22 bg-[#071321]/70 p-7">
            <h2 className="text-sm font-bold uppercase">Informasi File</h2>
            <div className="mt-8 space-y-5 text-sm leading-relaxed text-white/86">
              <p>▣ Nama File<br /><strong className="break-anywhere inline-block max-w-full">{scan.filename}</strong></p>
              <p>▣ Ukuran File<br /><strong>{formatSize(scan.file_size)}</strong></p>
              <p>▣ Tipe File<br /><strong>{scan.file_extension.toUpperCase()}</strong></p>
              <p>▣ Hash (SHA256)<br /><strong>{scan.file_hash.slice(0, 10)}...{scan.file_hash.slice(-8)}</strong></p>
              <p>▣ Diperiksa dengan<br /><strong>AppRisk Engine v2.4</strong></p>
              <p>▣ Hasil Disimpan<br /><strong>{formatDate(savedScan.saved_at)}</strong></p>
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}
