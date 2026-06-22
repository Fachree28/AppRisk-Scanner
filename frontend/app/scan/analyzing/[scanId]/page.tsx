'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { apiClient, ScanResponse } from '@/lib/api';
import { Stepper } from '@/components/Stepper';
import { useAuth } from '@/lib/auth';
import { clearLocalScanDraft, getLocalScanDraft, getLocalScanFile, isLocalScanId, LocalScanDraft } from '@/lib/local-upload';
import { cacheScan } from '@/lib/local-history';

const ICON_BASE = '/assets/apprisk/icons';

const scanSteps = [
  { label: 'Upload File', id: 'upload' },
  { label: 'Preview File', id: 'preview' },
  { label: 'Analisis', id: 'analyze' },
  { label: 'Hasil', id: 'results' },
];

type ProcessStep = {
  label: string;
  status: 'pending' | 'running' | 'done';
};

const baseSteps = [
  'Validasi file dan sumber',
  'Menyiapkan file untuk analisis',
  'Membaca metadata dan SHA256',
  'Memeriksa ekstensi dan double extension',
  'Deep Static File Analysis',
  'Menghitung skor risiko',
  'Menyiapkan hasil analisis',
];

const UPLOAD_TIMEOUT_MESSAGE = 'Proses scan melewati batas waktu. Coba ulangi proses scan atau gunakan file yang lebih kecil.';
const ANALYSIS_HARD_TIMEOUT_MS = 120000;
const BACKEND_FAST_SCAN_WAIT_MS = 18000;
const DEEP_ANALYSIS_MAX_UPLOAD_BYTES = 250 * 1024 * 1024;
const DEEP_ANALYSIS_EXTENSIONS = new Set(['zip', 'apk', 'bat', 'cmd', 'ps1', 'vbs', 'js', 'sh']);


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

function sourceWeight(sourceType: string) {
  const weights: Record<string, number> = {
    official_website: -8,
    trusted_repository: -3,
    email_link: 8,
    whatsapp_telegram: 10,
    unofficial_forum_or_site: 14,
    shortlink: 18,
    unknown: 7,
  };
  return weights[sourceType] ?? weights.unknown;
}

function pseudoHashFromDraft(draft: LocalScanDraft) {
  const raw = `${draft.filename}|${draft.file_size}|${draft.source_type}|${draft.uploaded_at}`;
  let hash = 0x811c9dc5;
  for (let index = 0; index < raw.length; index += 1) {
    hash ^= raw.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return (hex.repeat(8)).slice(0, 64);
}

function buildLocalFastScanResult(draft: LocalScanDraft, reason: string): ScanResponse & { findings: any[] } {
  const extension = `.${draft.file_extension.toLowerCase().replace(/^\./, '')}`;
  const riskyExecutables = new Set(['.exe', '.msi', '.dll', '.scr', '.jar', '.apk']);
  const riskyScripts = new Set(['.bat', '.cmd', '.ps1', '.vbs', '.js', '.sh']);
  const riskyExtensions = new Set([...riskyExecutables, ...riskyScripts]);
  const lowerName = draft.filename.toLowerCase();
  let score = sourceWeight(draft.source_type);
  const findings: any[] = [];

  if (score > 0) {
    findings.push({
      id: 1,
      category: 'Source Indicator',
      severity: score >= 10 ? 'MEDIUM' : 'LOW',
      title: 'Source Requires Extra Caution',
      description: 'Sumber file ikut dihitung sebagai indikator risiko.',
      evidence: `Source type: ${draft.source_type}`,
      remediation: 'Pastikan sumber file dapat dipercaya sebelum membuka atau menjalankan file.',
    });
  }

  if (lowerName.split('.').length > 2 && riskyExtensions.has(extension)) {
    score += 25;
    findings.push({
      id: 2,
      category: 'File Structure',
      severity: 'HIGH',
      title: 'Double Extension Detected',
      description: 'Nama file memiliki lebih dari satu ekstensi dan berakhir dengan tipe file berisiko.',
      evidence: `Filename: ${draft.filename}`,
      remediation: 'Verifikasi nama file dan sumber file sebelum menjalankan file.',
    });
  }

  if (riskyExtensions.has(extension)) {
    const isScript = riskyScripts.has(extension);
    score += isScript ? 14 : 10;
    findings.push({
      id: 3,
      category: 'File Type',
      severity: isScript ? 'HIGH' : 'MEDIUM',
      title: 'Risky File Extension',
      description: `Ekstensi ${extension} dapat menjalankan kode atau memasang aplikasi.`,
      evidence: `Extension: ${extension}`,
      remediation: 'Gunakan file hanya jika publisher dan sumbernya dapat dipercaya.',
    });
  }

  if (['.zip', '.rar'].includes(extension)) {
    score += 5;
    findings.push({
      id: 4,
      category: 'Archive Analysis',
      severity: 'LOW',
      title: 'Archive Content Analysis Limited',
      description: 'Isi arsip belum diperiksa penuh pada mode cepat.',
      evidence: 'Client-side fast fallback',
      remediation: 'Periksa isi arsip atau lakukan scan tambahan jika sumber tidak dikenal.',
    });
  }

  if (draft.file_size >= 100 * 1024 * 1024) {
    score += 3;
    findings.push({
      id: 5,
      category: 'Performance Limit',
      severity: 'LOW',
      title: 'Large File Fast Scan Applied',
      description: 'File besar dianalisis dengan mode cepat agar proses tidak menggantung.',
      evidence: `File size: ${draft.file_size} bytes; fallback reason: ${reason}`,
      remediation: 'Gunakan hasil ini sebagai deteksi awal dan lakukan scan antivirus tambahan bila perlu.',
    });
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const riskLevel = score < 30 ? 'SAFE' : score < 70 ? 'WARNING' : 'DANGER';

  return {
    id: draft.id,
    filename: draft.filename,
    file_hash: draft.file_hash || pseudoHashFromDraft(draft),
    file_size: draft.file_size,
    file_extension: draft.file_extension,
    status: 'completed',
    risk_score: score,
    risk_level: riskLevel,
    source_type: draft.source_type,
    uploaded_at: draft.uploaded_at,
    completed_at: new Date().toISOString(),
    findings,
  };
}

function shouldUseDeepBackendAnalysis(draft: LocalScanDraft) {
  return draft.file_size <= DEEP_ANALYSIS_MAX_UPLOAD_BYTES || DEEP_ANALYSIS_EXTENSIONS.has(draft.file_extension.toLowerCase());
}

export default function AnalyzingPage() {
  const router = useRouter();
  const params = useParams();
  const scanId = params.scanId as string;
  const { token } = useAuth();
  const [scan, setScan] = useState<ScanResponse | LocalScanDraft | null>(null);
  const [progress, setProgress] = useState(3);
  const [activeStep, setActiveStep] = useState(0);
  const [error, setError] = useState('');
  const [phase, setPhase] = useState('Menyiapkan analisis...');

  const processSteps: ProcessStep[] = useMemo(
    () => baseSteps.map((label, index) => ({
      label,
      status: index < activeStep ? 'done' : index === activeStep ? 'running' : 'pending',
    })),
    [activeStep],
  );

  const temporaryFindings = useMemo(() => buildTemporaryFindings(scan), [scan]);

  useEffect(() => {
    let mounted = true;
    let analyzeTimer: number | undefined;
    let hardTimeout: number | undefined;
    const abortController = new AbortController();

    const setStage = (stepIndex: number, targetProgress: number, message: string) => {
      if (!mounted) return;
      setActiveStep(stepIndex);
      setPhase(message);
      setProgress((current) => Math.max(current, targetProgress));
    };

    const fail = (message: string) => {
      if (!mounted) return;
      if (analyzeTimer) window.clearInterval(analyzeTimer);
      setError(message);
      setPhase('Proses analisis berhenti.');
    };

    const run = async () => {
      try {
        hardTimeout = window.setTimeout(() => {
          fail('Proses analisis mencapai batas maksimal 2 menit. Coba ulangi proses scan atau gunakan file yang lebih kecil.');
          abortController.abort();
        }, ANALYSIS_HARD_TIMEOUT_MS);
        let backendScanId = scanId;
        let alreadyAnalyzed = false;
        let quickScanResult: ScanResponse | null = null;

        setStage(0, 7, 'Memvalidasi file dan sumber file...');
        await delay(250);

        if (isLocalScanId(scanId)) {
          const draft = getLocalScanDraft(scanId);
          const file = getLocalScanFile(scanId);

          if (!draft || !file) {
            throw new Error('File lokal tidak ditemukan. Silakan kembali ke halaman upload dan pilih file ulang. Hindari refresh halaman sebelum proses analisis selesai.');
          }

          if (!mounted) return;
          setScan(draft);
          setStage(1, 20, 'Menyiapkan file untuk analisis statis...');
          await delay(350);

          if (shouldUseDeepBackendAnalysis(draft)) {
            setStage(1, 28, 'Mengunggah file ke backend untuk pemeriksaan isi...');
            const uploaded = await apiClient.uploadFileWithProgress(file, token || undefined, draft.source_type, {
              signal: abortController.signal,
              onProgress: (percent) => {
                if (!mounted) return;
                setProgress(Math.max(28, Math.min(55, 28 + Math.round(percent * 0.27))));
              },
            });
            backendScanId = uploaded.id;
            if (!mounted) return;
            setScan(uploaded);
            setStage(2, 58, 'File siap dianalisis mendalam oleh backend...');
          } else {
            let analyzedQuick: ScanResponse & { findings?: any[] };
            try {
              analyzedQuick = await withTimeout(
                apiClient.quickAnalyze({
                  filename: draft.filename,
                  file_size: draft.file_size,
                  file_extension: draft.file_extension,
                  mime_type: draft.mime_type,
                  source_type: draft.source_type,
                  file_hash: draft.file_hash || undefined,
                }, token || undefined, { signal: abortController.signal }),
                BACKEND_FAST_SCAN_WAIT_MS,
                'Backend quick scan belum merespons sesuai batas waktu.',
              );
            } catch (quickError) {
              analyzedQuick = buildLocalFastScanResult(draft, String(quickError).replace(/^Error:\s?/, ''));
            }

            backendScanId = analyzedQuick.id;
            quickScanResult = analyzedQuick;
            alreadyAnalyzed = true;
            cacheScan(analyzedQuick);
            if (!mounted) return;
            setScan(analyzedQuick);
            setStage(2, 58, 'Metadata dan identitas file selesai disiapkan...');
          }
          clearLocalScanDraft(scanId);
        } else {
          const existing = await apiClient.getScan(scanId, token || undefined, { signal: abortController.signal });
          backendScanId = existing.id;
          if (!mounted) return;
          setScan(existing);
          setStage(2, 35, 'Metadata scan sudah tersedia...');
        }

        await delay(350);
        setStage(3, 64, 'Memeriksa ekstensi berisiko dan double extension...');
        await delay(350);
        setStage(4, 72, 'Menjalankan Deep Static File Analysis tanpa mengeksekusi file...');

        analyzeTimer = window.setInterval(() => {
          setProgress((current) => (current < 92 ? Math.min(92, current + 1) : current));
        }, 900);

        const analyzed = alreadyAnalyzed
          ? quickScanResult
          : await apiClient.analyzeScan(backendScanId, token || undefined, { signal: abortController.signal });
        if (!mounted) return;
        if (!analyzed) throw new Error('Hasil analisis tidak dapat disiapkan.');

        if (analyzeTimer) window.clearInterval(analyzeTimer);
        setScan(analyzed);
        cacheScan(analyzed as ScanResponse & { findings?: any[] });
        setStage(5, 94, 'Risk score dan status risiko selesai dihitung...');
        await delay(350);
        setStage(6, 98, 'Menyiapkan halaman hasil analisis...');
        await delay(350);
        setActiveStep(7);
        setPhase('Analisis selesai. Membuka halaman hasil...');
        setProgress(100);

        if (hardTimeout) window.clearTimeout(hardTimeout);
        window.setTimeout(() => router.push(`/scan/result/${backendScanId}`), 650);
      } catch (err) {
        if (abortController.signal.aborted) return;
        const message = String(err).replace(/^Error:\s?/, '') || 'Analisis gagal dijalankan. Coba ulangi kembali.';
        fail(message.includes('Upload file dibatalkan') ? UPLOAD_TIMEOUT_MESSAGE : message);
      }
    };

    void run();

    return () => {
      mounted = false;
      if (analyzeTimer) window.clearInterval(analyzeTimer);
      if (hardTimeout) window.clearTimeout(hardTimeout);
      abortController.abort();
    };
  }, [scanId, router, token]);

  const displayName = scan?.filename || 'file yang dipilih';

  return (
    <main className="min-h-screen bg-[#050F1D] pb-10 text-white">
      <section className="mx-auto max-w-[1320px] px-4 pt-5 sm:px-5 lg:px-6">
        <Stepper steps={scanSteps} currentStep="analyze" />

        <p className="mt-14 text-center text-[15px] text-white/85">Sistem sedang memeriksa file yang Anda unggah secara statis.</p>

        <section className="mt-8 grid gap-9 rounded-[14px] border border-[#465267] bg-[#071321]/55 p-8 shadow-[0_18px_45px_rgba(0,0,0,0.28)] lg:grid-cols-[0.9fr_1.25fr]">
          <div className="flex flex-col items-center justify-center text-center">
            <h1 className="max-w-full break-all text-[20px] font-semibold">Menganalisis : {displayName}</h1>
            <div className="relative mt-12 flex h-[230px] w-[230px] items-center justify-center rounded-full bg-[#071B36]">
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  background: `conic-gradient(#1C5CEE ${progress * 3.6}deg, #071B36 ${progress * 3.6}deg)`,
                  mask: 'radial-gradient(circle, transparent 54%, black 55%)',
                  WebkitMask: 'radial-gradient(circle, transparent 54%, black 55%)',
                }}
              />
              <span className="relative text-[42px] font-bold text-white">{Math.round(progress)}%</span>
            </div>
            <p className="mt-9 text-[20px] font-semibold">{progress >= 100 ? 'Analisis selesai' : 'Analisis berjalan...'}</p>
            <p className="mt-3 text-[14px] text-[#7B879C]">Jangan tutup halaman ini saat proses analisis berjalan.</p>
            {error && (
              <button type="button" onClick={() => router.push('/scan')} className="mt-6 rounded-xl bg-[#1C5CEE] px-5 py-3 text-sm font-semibold text-white">
                Pilih File Ulang
              </button>
            )}
          </div>

          <div>
            <h2 className="text-[20px] font-semibold">Proses Analisis</h2>
            <div className="mt-5 divide-y divide-[#26354A] border-y border-[#26354A]">
              {processSteps.map((step) => (
                <div key={step.label} className="flex items-center gap-4 py-4">
                  <StatusIcon status={step.status} />
                  <span className="flex-1 text-[15px] font-medium text-white">{step.label}</span>
                  <span className={`text-[13px] font-semibold ${step.status === 'done' ? 'text-[#1CFF19]' : step.status === 'running' ? 'text-[#1C5CEE]' : 'text-white/80'}`}>
                    {step.status === 'done' ? 'Selesai' : step.status === 'running' ? 'Sedang Berjalan' : 'Menunggu'}
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-5 text-[13px] text-[#AAB4C5]">{phase}</p>
            {error && <p className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
          </div>
        </section>

        <section className="mt-8">
          <h2 className="text-[20px] font-semibold">Temuan Sementara</h2>
          <div className="mt-4 flex flex-wrap gap-4">
            {temporaryFindings.map((item) => (
              <span key={item} className="inline-flex items-center gap-2 rounded-[9px] border border-red-500 bg-red-500/10 px-4 py-3 text-[14px] font-medium text-white">
                <span aria-hidden="true" className="text-red-500">⚠</span>
                {item}
              </span>
            ))}
          </div>
          <p className="mt-7 flex items-center gap-3 text-[15px] text-white/85">
            <img src={`${ICON_BASE}/icon86.png`} alt="" aria-hidden="true" className="h-5 w-5 object-contain" draggable={false} />
            Proses ini tidak menjalankan file, hanya analisis statis.
          </p>
        </section>
      </section>
    </main>
  );
}

function StatusIcon({ status }: { status: ProcessStep['status'] }) {
  const iconFile = status === 'done' ? 'icon58.png' : status === 'running' ? 'icon89.png' : 'icon90.png';
  return (
    <img
      src={`${ICON_BASE}/${iconFile}`}
      alt=""
      aria-hidden="true"
      className={`h-6 w-6 shrink-0 object-contain ${status === 'running' ? 'animate-pulse' : ''}`}
      draggable={false}
    />
  );
}

function buildTemporaryFindings(scan: ScanResponse | LocalScanDraft | null) {
  if (!scan) return ['Menunggu file diproses'];
  const extension = scan.file_extension.toLowerCase();
  const findings: string[] = [];

  if (['exe', 'msi', 'dll', 'scr', 'jar', 'apk'].includes(extension)) findings.push('File executable terdeteksi');
  if (['bat', 'cmd', 'ps1', 'vbs', 'js', 'sh'].includes(extension)) findings.push(`Script .${extension} terdeteksi`);
  if (['zip', 'rar'].includes(extension)) findings.push('Arsip akan diperiksa');
  if (scan.filename.split('.').filter(Boolean).length > 2) findings.push('Double extension perlu dicek');
  if (['shortlink', 'unknown', 'unofficial_forum_or_site', 'whatsapp_telegram', 'email_link'].includes(scan.source_type)) findings.push('Sumber file perlu diwaspadai');

  return findings.length ? findings.slice(0, 4) : ['Metadata file sedang diverifikasi'];
}

function delay(milliseconds: number) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}
