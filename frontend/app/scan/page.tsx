'use client';

import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createLocalScanDraft, MAX_UPLOAD_SIZE_BYTES } from '@/lib/local-upload';
import { Stepper } from '@/components/Stepper';

const ICON_BASE = '/assets/apprisk/icons';

const scanSteps = [
  { label: 'Upload File', id: 'upload' },
  { label: 'Preview File', id: 'preview' },
  { label: 'Analisis', id: 'analyze' },
  { label: 'Hasil', id: 'results' },
];

type SourceValue =
  | 'official_website'
  | 'trusted_repository'
  | 'email_link'
  | 'whatsapp_telegram'
  | 'unofficial_forum_or_site'
  | 'shortlink'
  | 'unknown';

const sourceOptions: { value: SourceValue; label: string; icon: string; alt: string }[] = [
  { value: 'official_website', label: 'Website resmi', icon: 'icon82.png', alt: 'Ikon website resmi' },
  { value: 'trusted_repository', label: 'Github /\nRepository terpercaya', icon: 'icon81.png', alt: 'Ikon Github' },
  { value: 'email_link', label: 'Link dari Email', icon: 'icon27.png', alt: 'Ikon email' },
  { value: 'whatsapp_telegram', label: 'Whatsapp / Telegram', icon: 'icon91.png', alt: 'Ikon Whatsapp atau Telegram' },
  { value: 'unofficial_forum_or_site', label: 'Forum / Website\ntidak resmi', icon: 'icon32.png', alt: 'Ikon forum' },
  { value: 'shortlink', label: 'Shortlink', icon: 'icon84.png', alt: 'Ikon shortlink' },
  { value: 'unknown', label: 'Tidak diketahui', icon: 'icon85.png', alt: 'Ikon tidak diketahui' },
];

const supportedCards = [
  { title: 'ZIP / RAR', text: 'Arsip & kompresi. Scan isi file secara mendalam', icon: 'icon54.png', alt: 'Ikon ZIP dan RAR' },
  { title: 'EXE / MSI', text: 'Installer Windows. Deteksi malware pada installer & executable', icon: 'icon92.png', alt: 'Ikon EXE dan MSI' },
  { title: 'APK', text: 'Aplikasi Android. Periksa keamanan sebelum instalasi', icon: 'icon9.png', alt: 'Ikon APK Android' },
  { title: 'BAT / CMD / PS1 / VBS', text: 'Script & perintah. Cek script berbahaya sebelum dijalankan.', icon: 'icon12.png', alt: 'Ikon script dan terminal' },
];

export default function ScanPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [source, setSource] = useState<SourceValue | ''>('');
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const chooseFile = (file?: File) => {
    if (!file) return;
    setSelectedFile(file);
    setError('');
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setError('Pilih file terlebih dahulu sebelum lanjut ke preview.');
      return;
    }
    if (!source) {
      setError('Pilih sumber file terlebih dahulu agar penilaian risiko lebih akurat.');
      return;
    }

    if (selectedFile.size > MAX_UPLOAD_SIZE_BYTES) {
      setError('Ukuran file melebihi batas maksimum 5GB.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const draft = createLocalScanDraft(selectedFile, source);
      router.push(`/scan/preview/${draft.id}`);
    } catch {
      setError('Preview file gagal disiapkan. Coba pilih file ulang.');
    } finally {
      setLoading(false);
    }
  };

  const canPreview = Boolean(selectedFile && source && !loading);

  return (
    <main className="min-h-screen bg-[#050F1D] pb-7 text-white">
      <section className="mx-auto max-w-[1480px] px-4 pt-4 sm:px-5 lg:px-6">
        <Stepper steps={scanSteps} currentStep="upload" />

        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            chooseFile(event.dataTransfer.files?.[0]);
          }}
          className={`mt-6 rounded-[16px] border-2 border-dashed px-4 pb-4 pt-5 transition ${
            dragging || selectedFile ? 'border-[#1C5CEE]' : 'border-[#607089]/70'
          } bg-[#071321]/35`}
        >
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') fileInputRef.current?.click();
            }}
            className="flex min-h-[150px] cursor-pointer flex-col items-center justify-center text-center outline-none focus-visible:ring-2 focus-visible:ring-[#1C5CEE]"
            aria-label="Pilih atau seret file untuk dipindai"
          >
            {selectedFile ? (
              <>
                <img src={`${ICON_BASE}/${fileIconName(selectedFile.name)}`} alt="" aria-hidden="true" className="h-[46px] w-[46px] object-contain" draggable={false} />
                <p className="mt-4 text-[13px] font-semibold text-white">{selectedFile.name}</p>
                <p className="mt-1.5 text-[11px] text-[#7B879C]">Klik area ini untuk mengganti file</p>
              </>
            ) : (
              <>
                <img src={`${ICON_BASE}/icon59.png`} alt="" aria-hidden="true" className="h-[46px] w-[46px] object-contain" draggable={false} />
                <p className="mt-4 text-[13px] font-medium text-white">Drag & drop file Anda ke sini</p>
                <p className="mt-1.5 text-[11.5px] text-white">atau</p>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className="mt-2.5 inline-flex items-center gap-2 rounded-[9px] bg-[#1C5CEE] px-4 py-2 text-[11.5px] font-medium text-white transition hover:bg-[#487AF2] focus:outline-none focus:ring-2 focus:ring-[#A7D02B]/80"
                >
                  <img src={`${ICON_BASE}/icon37.png`} alt="" aria-hidden="true" className="h-3.5 w-3.5 object-contain" draggable={false} />
                  Pilih File
                </button>
                <p className="mt-2.5 text-[10.5px] text-[#6D7685]">Maks. 5GB per file</p>
              </>
            )}
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(event) => chooseFile(event.target.files?.[0])}
              accept=".zip,.rar,.exe,.msi,.apk,.bat,.cmd,.ps1,.vbs,.js,.sh,.dll,.jar,.scr"
            />
          </div>

          <div className="mt-1 border-t border-[#26354A] pt-4">
            <h2 className="text-[12.5px] font-normal text-white">Sumber File</h2>
            <p className="mt-1 text-[10.5px] text-[#7B879C]">Pilihan ini ikut dihitung sebagai salah satu indikator risiko file.</p>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-7">
              {sourceOptions.map((item) => {
                const active = source === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setSource(item.value)}
                    className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-[9px] border px-1.5 py-1.5 text-center transition focus:outline-none focus:ring-2 focus:ring-[#1C5CEE]/70 ${
                      active
                        ? 'border-[#1C5CEE] bg-[#081933] text-[#1C5CEE] shadow-[0_0_0_1px_rgba(28,92,238,0.55)]'
                        : 'border-[#465267] bg-[#071321] text-white hover:border-[#1C5CEE]/70 hover:bg-[#0B182A]'
                    }`}
                    aria-pressed={active}
                  >
                    <img src={`${ICON_BASE}/${item.icon}`} alt={item.alt} className="h-[14px] w-[14px] object-contain" draggable={false} />
                    <span className="whitespace-pre-line text-[9px] leading-[1.12]">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-3 min-h-5 text-[11.5px]">
          {error ? (
            <p className="text-[#F98322]">{error}</p>
          ) : selectedFile && !source ? (
            <p className="text-[#9BA8BE]">Pilih sumber file, lalu tekan Preview File untuk lanjut ke tahap pemeriksaan awal.</p>
          ) : selectedFile && source ? (
            <p className="text-[#A7D02B]">File dan sumber sudah dipilih. Lanjutkan ke preview sebelum analisis dimulai.</p>
          ) : null}
        </div>

        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={handleUpload}
            disabled={!canPreview}
            className="inline-flex h-[43px] min-w-[152px] items-center justify-center gap-3 rounded-[10px] bg-[#1C5CEE] px-5 text-[12.5px] font-medium text-white shadow-[0_12px_26px_rgba(28,92,238,0.18)] transition hover:bg-[#174fce] active:shadow-inner disabled:cursor-not-allowed disabled:bg-[#1C5CEE]/40 disabled:text-white/60"
          >
            <span>{loading ? 'Membuka Preview...' : 'Preview File'}</span>
            <img src={`${ICON_BASE}/icon61.png`} alt="" aria-hidden="true" className="h-[14px] w-[14px] object-contain" draggable={false} />
          </button>
        </div>

        <section className="mt-4" aria-labelledby="supported-scan-files">
          <h2 id="supported-scan-files" className="text-[12.5px] font-normal text-white">Tipe file yang didukung</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {supportedCards.map((card) => (
              <article key={card.title} className="flex min-h-[72px] items-center gap-3 rounded-[13px] border border-[#465267] bg-[#0B182A]/55 px-3 py-3">
                <img src={`${ICON_BASE}/${card.icon}`} alt={card.alt} className="h-[44px] w-[44px] shrink-0 object-contain" draggable={false} />
                <div className="min-w-0">
                  <h3 className="text-[12px] font-medium leading-tight text-white">{card.title}</h3>
                  <p className="mt-1 text-[9.5px] leading-[1.28] text-white/95">{card.text}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <p className="mt-4 flex items-center gap-2 text-[11.5px] text-white">
          <img src={`${ICON_BASE}/icon52.png`} alt="" aria-hidden="true" className="h-4 w-4 object-contain" draggable={false} />
          File diproses sementara dan <span className="text-[#A7D02B]">tidak disimpan permanen</span>
        </p>
      </section>
    </main>
  );
}

function fileIconName(filename: string) {
  const ext = filename.split('.').pop()?.toLowerCase();
  if (ext === 'apk') return 'icon9.png';
  if (['exe', 'msi', 'dll'].includes(ext || '')) return 'icon92.png';
  if (['bat', 'cmd', 'ps1', 'vbs'].includes(ext || '')) return 'icon12.png';
  return 'icon54.png';
}
