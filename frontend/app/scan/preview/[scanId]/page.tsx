'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { apiClient, ScanResponse } from '@/lib/api';
import { Stepper } from '@/components/Stepper';
import { useAuth } from '@/lib/auth';
import { getLocalScanDraft, isLocalScanId } from '@/lib/local-upload';

const ICON_BASE = '/assets/apprisk/icons';

const scanSteps = [
  { label: 'Upload File', id: 'upload' },
  { label: 'Preview File', id: 'preview' },
  { label: 'Analisis', id: 'analyze' },
  { label: 'Hasil', id: 'results' },
];

const sourceLabels: Record<string, string> = {
  official_website: 'Website resmi',
  trusted_repository: 'Github / Repository terpercaya',
  email_link: 'Link dari Email',
  whatsapp_telegram: 'Whatsapp / Telegram',
  unofficial_forum_or_site: 'Forum / Website tidak resmi',
  shortlink: 'Shortlink',
  unknown: 'Tidak diketahui',
};

const executableExtensions = new Set(['exe', 'msi', 'dll', 'scr', 'jar', 'apk']);
const scriptExtensions = new Set(['bat', 'cmd', 'ps1', 'vbs', 'js', 'sh']);
const archiveExtensions = new Set(['zip', 'rar']);

type PreviewScan = Pick<
  ScanResponse,
  'id' | 'filename' | 'file_hash' | 'file_size' | 'file_extension' | 'status' | 'source_type' | 'uploaded_at'
> & { mime_type?: string };

type PreliminaryCheck = {
  title: string;
  iconFile: string;
  status: string;
  description: string;
};

export default function PreviewPage() {
  const router = useRouter();
  const params = useParams();
  const scanId = params.scanId as string;
  const { token } = useAuth();
  const [scan, setScan] = useState<PreviewScan | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const [showReplaceConfirm, setShowReplaceConfirm] = useState(false);

  useEffect(() => {
    const fetchScan = async () => {
      try {
        if (isLocalScanId(scanId)) {
          const localDraft = getLocalScanDraft(scanId);
          if (!localDraft) {
            setError('File lokal tidak ditemukan. Silakan pilih file ulang dari halaman upload.');
            setScan(null);
            return;
          }
          setScan(localDraft);
          return;
        }

        const data = await apiClient.getScan(scanId, token || undefined);
        setScan(data);
      } catch (err) {
        setError(String(err).replace(/^Error:\s?/, '') || 'Preview file tidak dapat dibuka.');
      } finally {
        setLoading(false);
      }
    };
    void fetchScan();
  }, [scanId, token]);

  const handleAnalyze = () => {
    if (!scan || starting) return;
    setStarting(true);
    setError('');
    router.push(`/scan/analyzing/${scanId}`);
  };

  const handleReplaceFile = () => {
    setShowReplaceConfirm(false);
    router.push('/scan');
  };

  const computed = useMemo(() => {
    const extension = normalizeExtension(scan?.file_extension || '');
    const filenameParts = (scan?.filename || '').split('.').filter(Boolean);
    const hasDoubleExtension = filenameParts.length > 2 && (executableExtensions.has(extension) || scriptExtensions.has(extension));
    const isArchive = archiveExtensions.has(extension);
    const isExecutable = executableExtensions.has(extension);
    const isScript = scriptExtensions.has(extension);
    const isApk = extension === 'apk';
    const isSignable = ['exe', 'msi', 'dll', 'apk'].includes(extension);
    return { extension, hasDoubleExtension, isArchive, isExecutable, isScript, isApk, isSignable };
  }, [scan]);

  if (loading) {
    return <div className="min-h-screen bg-[#050F1D] p-8 text-center text-white">Memuat preview file...</div>;
  }

  if (!scan) {
    return (
      <main className="min-h-screen bg-[#050F1D] p-8 text-center text-[#F98322]">
        <p>{error || 'Scan tidak ditemukan.'}</p>
        <button type="button" onClick={() => router.push('/scan')} className="mt-5 rounded-lg bg-[#1C5CEE] px-5 py-3 text-sm text-white">
          Pilih File Ulang
        </button>
      </main>
    );
  }

  const { extension, hasDoubleExtension, isArchive, isExecutable, isScript, isApk, isSignable } = computed;
  const sourceLabel = sourceLabels[scan.source_type] || sourceLabels.unknown;
  const isLocalPreview = isLocalScanId(scan.id);

  const preliminaryChecks: PreliminaryCheck[] = [
    {
      title: 'Digital\nEkstensi Berisiko',
      iconFile: 'icon74.png',
      status: isArchive || isExecutable || isScript ? 'terdeteksi' : 'tidak terdeteksi',
      description: isArchive
        ? `.${extension} termasuk arsip dan dapat berisi executable.`
        : isExecutable || isScript
          ? `.${extension} dapat menjalankan kode pada perangkat.`
          : 'Ekstensi tidak masuk daftar risiko utama.',
    },
    {
      title: 'Deteksi\nDouble Extension',
      iconFile: 'icon71.png',
      status: hasDoubleExtension ? 'terdeteksi' : 'tidak ada',
      description: hasDoubleExtension
        ? 'Nama file memiliki lebih dari satu ekstensi dan perlu diverifikasi.'
        : 'Tidak ditemukan double extension.',
    },
    {
      title: 'Archive\nContent Scanner',
      iconFile: 'icon79.png',
      status: isArchive ? 'akan diperiksa' : 'tidak berlaku',
      description: isArchive ? 'Isi arsip akan dipindai saat analisis.' : 'File bukan arsip ZIP/RAR.',
    },
    {
      title: 'Digital Signature\nCheck',
      iconFile: 'icon48.png',
      status: isSignable ? 'akan diperiksa' : 'tidak berlaku',
      description: isSignable ? 'Tanda tangan digital akan diverifikasi bila tersedia.' : 'Tipe file tidak memerlukan validasi signature.',
    },
    {
      title: 'APK Permission\nAnalyzer',
      iconFile: 'icon71.png',
      status: isApk ? 'akan diperiksa' : 'tidak berlaku',
      description: isApk ? 'Izin aplikasi APK akan dianalisis jika ada.' : 'File bukan aplikasi Android/APK.',
    },
  ];

  return (
    <main className="min-h-screen bg-[#050F1D] pb-10 text-white">
      <section className="mx-auto max-w-[1480px] px-4 pt-5 sm:px-5 lg:px-6">
        <Stepper steps={scanSteps} currentStep="preview" />

        <section className="mt-14">
          <div className="flex items-start gap-8">
            <div className="flex h-[96px] w-[96px] shrink-0 items-center justify-center">
              <img src={`${ICON_BASE}/${fileIconName(extension)}`} alt="" aria-hidden="true" className="h-[88px] w-[88px] object-contain" draggable={false} />
            </div>
            <div className="min-w-0 flex-1 pt-1">
              <h1 className="break-anywhere text-[30px] font-semibold leading-[1.16] tracking-[-0.03em] text-white">{scan.filename}</h1>
              <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#A7D02B] bg-[#A7D02B]/18 px-3 py-1 text-[12px] font-medium text-white">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#A7D02B] text-[12px] text-white">✓</span>
                {isLocalPreview ? 'File siap dipreview' : 'File berhasil diunggah'}
              </div>
            </div>
          </div>
        </section>

        <section className="mt-8 grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            <InfoRow iconFile="icon22.png" label="Nama File" value={scan.filename} />
            <InfoRow iconFile="icon45.png" label="Ekstensi" value={`.${extension.toUpperCase()}`} />
            <InfoRow iconFile="icon46.png" label="Ukuran" value={`${formatMegabytes(scan.file_size)} MB (${formatBytes(scan.file_size)} byte)`} />
            <InfoRow iconFile="icon46.png" label="Tipe File" value={fileTypeLabel(extension)} />
            <InfoRow iconFile="icon98.png" label="Hash Singkat (SHA256)" value={scan.file_hash ? shortHash(scan.file_hash) : 'Dihitung saat analisis'} monospace />
          </div>

          <div className="border-l border-[#465267] pl-8">
            <InfoRow iconFile="icon105.png" label="Waktu Upload" value={formatDate(scan.uploaded_at)} />
            <div className="mt-8" />
            <InfoRow iconFile="icon40.png" label="Sumber File" value={sourceLabel} />
            <div className="mt-8" />
            <InfoRow iconFile="icon40.png" label="Metode Upload" value="Upload Manual (Web)" />
          </div>
        </section>

        <section className="mt-9" aria-labelledby="preliminary-checks-title">
          <h2 id="preliminary-checks-title" className="text-[22px] font-semibold tracking-[-0.025em] text-white">Pemeriksaan Awal</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {preliminaryChecks.map((check) => (
              <article key={check.title} className="min-h-[160px] rounded-[9px] border border-[#465267] bg-[#071321]/45 px-4 py-6">
                <div className="flex items-center gap-3">
                  <img src={`${ICON_BASE}/${check.iconFile}`} alt="" aria-hidden="true" className="h-11 w-11 shrink-0 object-contain" draggable={false} />
                  <h3 className="whitespace-pre-line text-[13px] font-normal leading-[1.35] text-white">{check.title}</h3>
                </div>
                <div className="my-4 h-px border-t border-dashed border-[#6D7685]/70" />
                <p className="text-center text-[17px] font-bold text-white">{check.status}</p>
                <p className="mt-3 text-center text-[12px] leading-[1.35] text-white/90">{check.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-7 flex items-center gap-5 rounded-[9px] border border-[#465267] bg-[#071321]/45 px-7 py-5">
          <ArchiveStatusIcon crossed={!isArchive} />
          <div>
            <h2 className="text-[18px] font-semibold text-white">{isArchive ? 'Arsip berpassword' : 'Bukan arsip'}</h2>
            <p className="mt-2 text-[15px] text-white">
              {isArchive
                ? 'Jika arsip terkunci atau berpassword, analisis isi akan ditandai terbatas.'
                : 'File ini bukan ZIP/RAR, sehingga pemeriksaan isi arsip tidak berlaku.'}
            </p>
          </div>
        </section>

        {isLocalPreview && (
          <p className="mt-4 rounded-lg border border-[#1C5CEE]/40 bg-[#1C5CEE]/10 px-4 py-3 text-sm text-[#BFD0FF]">
            Preview ini dibuat cepat dari metadata browser. Upload ke backend, hash SHA256 lengkap, dan pemeriksaan statis akan dimulai setelah Anda menekan Mulai Analisis.
          </p>
        )}

        {error && <p className="mt-5 rounded-lg border border-[#F98322]/40 bg-[#F98322]/10 px-4 py-3 text-sm text-[#F98322]">{error}</p>}

        <section className="mt-9 grid gap-4 sm:grid-cols-[0.75fr_1.25fr]">
          <button
            type="button"
            onClick={() => setShowReplaceConfirm(true)}
            className="inline-flex h-[56px] items-center justify-center gap-5 rounded-[9px] border border-[#465267] bg-[#071321]/45 px-8 text-[18px] font-medium text-white transition hover:border-[#1C5CEE] hover:bg-[#0B182A] active:shadow-inner"
          >
            <img src={`${ICON_BASE}/icon78.png`} alt="" aria-hidden="true" className="h-6 w-6 object-contain" draggable={false} />
            Ganti File
          </button>
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={starting}
            className="inline-flex h-[56px] items-center justify-center gap-5 rounded-[9px] bg-[#1C5CEE] px-8 text-[18px] font-medium text-white shadow-[0_12px_26px_rgba(28,92,238,0.18)] transition hover:bg-[#174fce] active:shadow-inner disabled:cursor-wait disabled:bg-[#1C5CEE]/60"
          >
            {starting ? 'Membuka Analisis...' : 'Mulai Analisis'}
            <img src={`${ICON_BASE}/icon61.png`} alt="" aria-hidden="true" className="h-[16px] w-[16px] object-contain" draggable={false} />
          </button>
        </section>
      </section>

      {showReplaceConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-[420px] rounded-2xl border border-[#1C5CEE]/60 bg-white p-6 text-[#111827] shadow-[0_28px_90px_rgba(0,0,0,0.45)]">
            <h2 className="text-lg font-semibold">Ganti file yang akan discan?</h2>
            <p className="mt-3 text-sm leading-relaxed text-[#4B5563]">
              File yang sedang dipreview akan ditinggalkan dan Anda akan kembali ke halaman upload untuk memilih file baru.
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <button type="button" onClick={() => setShowReplaceConfirm(false)} className="h-11 rounded-xl border border-[#CBD5E1] bg-white text-sm font-semibold text-[#111827] hover:bg-[#F8FAFC]">
                Batal
              </button>
              <button type="button" onClick={handleReplaceFile} className="h-11 rounded-xl bg-[#1C5CEE] text-sm font-semibold text-white hover:bg-[#174fce]">
                Ya, Ganti File
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function InfoRow({ iconFile, label, value, monospace = false }: { iconFile: string; label: string; value: string; monospace?: boolean }) {
  return (
    <div className="grid grid-cols-[34px_1fr_1.55fr] items-start gap-3 text-white">
      <img src={`${ICON_BASE}/${iconFile}`} alt="" aria-hidden="true" className="mt-1 h-[22px] w-[22px] object-contain" draggable={false} />
      <span className="text-[17px] font-normal text-white">{label}</span>
      <span className="break-anywhere text-[17px] font-semibold text-white">{value}</span>
    </div>
  );
}

function ArchiveStatusIcon({ crossed }: { crossed: boolean }) {
  return (
    <div className="relative flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full bg-[#F98322]">
      <img src={`${ICON_BASE}/icon36.png`} alt="" aria-hidden="true" className="h-8 w-8 object-contain" draggable={false} />
      {crossed && <span className="absolute h-[3px] w-[30px] rotate-[-28deg] rounded-full bg-white" />}
    </div>
  );
}

function normalizeExtension(extension: string) {
  return extension.replace(/^\./, '').toLowerCase() || 'unknown';
}

function fileIconName(extension: string) {
  if (extension === 'apk') return 'icon9.png';
  if (['exe', 'msi', 'dll', 'scr', 'jar'].includes(extension)) return 'icon92.png';
  if (['bat', 'cmd', 'ps1', 'vbs', 'js', 'sh'].includes(extension)) return 'icon12.png';
  return 'icon54.png';
}

function fileTypeLabel(extension: string) {
  if (extension === 'zip') return 'ZIP Archive';
  if (extension === 'rar') return 'RAR Archive';
  if (extension === 'apk') return 'Android APK';
  if (['exe', 'msi'].includes(extension)) return 'Windows Installer / Executable';
  if (['bat', 'cmd', 'ps1', 'vbs', 'js', 'sh'].includes(extension)) return 'Script File';
  if (extension === 'dll') return 'Dynamic Link Library';
  return `${extension.toUpperCase()} File`;
}

function formatMegabytes(bytes: number) {
  return (bytes / 1024 / 1024).toFixed(1);
}

function formatBytes(bytes: number) {
  return new Intl.NumberFormat('id-ID').format(bytes);
}

function shortHash(hash: string) {
  if (!hash) return '-';
  if (hash.length <= 18) return hash;
  return `${hash.slice(0, 8)}...${hash.slice(-8)}`;
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZoneName: 'short',
  }).format(date);
}
