'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { apiClient, SavedScanResponse, ScanFinding, ScanResponse } from '@/lib/api';
import { readStoredToken, useAuth } from '@/lib/auth';
import { useModal } from '@/lib/modal';
import { mergeSavedScans, readLocalSavedScans } from '@/lib/local-history';

const ICON_BASE = '/assets/apprisk/icons';
const PAGE_SIZE = 10;

type SavedScanWithDetails = SavedScanResponse & {
  scan?: ScanResponse & { findings: ScanFinding[] };
};

function riskLabel(level?: string | null) {
  if (level === 'DANGER') return 'BAHAYA';
  if (level === 'WARNING') return 'WASPADA';
  if (level === 'SAFE') return 'AMAN';
  return 'UNKNOWN';
}

function riskClass(level?: string | null) {
  if (level === 'DANGER') return 'text-[#FC0000] bg-[#FFE6E6]';
  if (level === 'WARNING') return 'text-[#F59E0B] bg-[#FFF4DE]';
  if (level === 'SAFE') return 'text-[#A7D02B] bg-[#EFF8DF]';
  return 'text-white bg-white/10';
}

function scoreColor(level?: string | null) {
  if (level === 'DANGER') return '#FC0000';
  if (level === 'WARNING') return '#F59E0B';
  if (level === 'SAFE') return '#A7D02B';
  return '#CBD5E1';
}

function sourceLabel(value?: string | null) {
  const labels: Record<string, string> = {
    official_website: 'Website Resmi',
    trusted_repository: 'Github / Repository',
    email_link: 'Link Email',
    whatsapp_telegram: 'Whatsapp',
    unofficial_forum_or_site: 'Forum Tidak Resmi',
    shortlink: 'Shortlink',
    unknown: 'Tidak Diketahui',
  };
  return labels[value || 'unknown'] || 'Upload File';
}

function typeLabel(scan?: ScanResponse) {
  const ext = normalizeExtension(scan?.file_extension || '');
  if (['zip', 'rar'].includes(ext)) return 'ZIP / RAR';
  if (['exe', 'msi'].includes(ext)) return 'EXE / MSI';
  if (ext === 'apk') return 'APK';
  if (['bat', 'cmd', 'ps1', 'vbs', 'js', 'sh'].includes(ext)) return 'SCRIPT';
  return ext ? ext.toUpperCase() : '-';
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
  return `${(bytes / 1024 / 1024).toFixed(1)} Mb`;
}

function normalizeExtension(extension: string) {
  return extension.replace(/^\./, '').toLowerCase();
}

function fileIconName(filename?: string, extension?: string) {
  const ext = normalizeExtension(extension || filename?.split('.').pop() || '');
  if (ext === 'apk') return 'icon9.png';
  if (['zip', 'rar'].includes(ext)) return 'icon54.png';
  if (['exe', 'msi', 'dll', 'scr', 'jar'].includes(ext)) return 'icon92.png';
  if (['bat', 'cmd', 'ps1', 'vbs', 'js', 'sh'].includes(ext)) return 'icon12.png';
  return 'icon4.png';
}

export default function HistoryPage() {
  const { user, token, isLoading } = useAuth();
  const { setShowLoginModal } = useModal();
  const [items, setItems] = useState<SavedScanWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (isLoading) return;
    const activeToken = token || readStoredToken();
    if (!user || !activeToken) {
      setLoading(false);
      setItems([]);
      return;
    }

    let cancelled = false;
    const fetchHistory = async () => {
      setLoading(true);
      setError('');
      const localItems = readLocalSavedScans(user);
      try {
        const saved = await apiClient.getSavedScans(activeToken);
        if (!cancelled) setItems(mergeSavedScans(saved, localItems));
      } catch (err) {
        console.error('Failed to fetch history:', err);
        if (!cancelled) {
          setItems(localItems);
          if (localItems.length === 0) {
            setError(String(err).replace(/^Error:\s?/, '') || 'Riwayat tidak dapat dimuat.');
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void fetchHistory();
    return () => {
      cancelled = true;
    };
  }, [user, token, isLoading]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return items;
    return items.filter((item) => {
      const name = item.scan?.filename || item.name || '';
      return name.toLowerCase().includes(normalized);
    });
  }, [items, query]);

  useEffect(() => {
    setPage(1);
  }, [query, items.length]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIndex = filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE;
  const endIndex = filtered.length === 0 ? 0 : Math.min(startIndex + PAGE_SIZE, filtered.length);
  const visibleItems = filtered.slice(startIndex, endIndex);

  const stats = useMemo(() => {
    const danger = items.filter((item) => item.scan?.risk_level === 'DANGER').length;
    const warning = items.filter((item) => item.scan?.risk_level === 'WARNING').length;
    const safe = items.filter((item) => item.scan?.risk_level === 'SAFE').length;
    return { total: items.length, danger, warning, safe };
  }, [items]);

  if (isLoading || loading) {
    return <main className="min-h-screen bg-[#050F1D] px-10 pt-28 text-center text-lg text-white">Memuat riwayat pemeriksaan...</main>;
  }

  if (!user) {
    return (
      <main className="min-h-screen bg-[#050F1D] text-white">
        <section className="mx-auto max-w-[1480px] px-4 pb-14 pt-12 sm:px-5 lg:px-6">
          <h1 className="whitespace-nowrap text-[clamp(3rem,5.3vw,5.6rem)] font-extrabold leading-none tracking-[-0.065em] text-white">
            Riwayat <span className="text-[#1C5CEE]">Pemeriksaan</span>
          </h1>
          <p className="mt-7 text-[19px] text-white/88">Kelola dan pantau hasil pemeriksaan file Anda.</p>

          <button
            type="button"
            onClick={() => setShowLoginModal(true)}
            className="mt-12 flex min-h-[520px] w-full flex-col items-center justify-center rounded-[24px] border border-[#1C5CEE] bg-[#061320]/80 px-6 py-14 text-center shadow-[0_22px_60px_rgba(0,0,0,0.30)] transition hover:bg-[#071827]"
          >
            <div className="flex h-[122px] w-[122px] items-center justify-center rounded-full border border-[#1C5CEE] bg-[radial-gradient(circle_at_center,rgba(28,92,238,0.25),rgba(28,92,238,0.08)_55%,rgba(0,0,0,0)_100%)] shadow-[0_0_38px_rgba(28,92,238,0.24)]">
              <img src={`${ICON_BASE}/icon55.png`} alt="Ikon riwayat terkunci" className="h-[66px] w-[66px] object-contain" draggable={false} />
            </div>
            <span className="mt-12 text-[clamp(2rem,3.2vw,3.2rem)] font-semibold tracking-[-0.04em] text-white">Riwayat hanya tersedia setelah login</span>
            <span className="mt-6 max-w-[780px] text-[20px] leading-relaxed text-white/88">
              Anda tetap bisa scan file tanpa login. Login diperlukan untuk menyimpan dan melihat riwayat pemeriksaan.
            </span>
          </button>

          <div className="mt-10 flex items-center justify-center gap-3 text-[16px] text-white/92">
            <img src={`${ICON_BASE}/icon50.png`} alt="Ikon keamanan" className="h-5 w-5 object-contain" draggable={false} />
            <span>Login aman dan data Anda selalu terlindungi</span>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#050F1D] text-white">
      <section className="mx-auto max-w-[1480px] px-4 pb-10 pt-12 sm:px-5 lg:px-6">
        <div>
          <h1 className="whitespace-nowrap text-[clamp(3rem,5.2vw,5.5rem)] font-extrabold leading-none tracking-[-0.065em] text-white">
            Riwayat <span className="text-[#1C5CEE]">Pemeriksaan</span>
          </h1>
          <p className="mt-7 text-[19px] text-white/88">Kelola dan pantau hasil pemeriksaan file Anda.</p>
        </div>

        <div className="mt-10 grid items-center gap-6 lg:grid-cols-[minmax(360px,540px)_minmax(420px,500px)] lg:justify-between">
          <label className="flex h-[64px] w-full items-center gap-4 rounded-[12px] border border-white/20 bg-[#071321] px-8 text-white/60">
            <span className="text-3xl leading-none">⌕</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari nama file..."
              className="h-full min-w-0 flex-1 bg-transparent text-[17px] text-white outline-none placeholder:text-white/28"
            />
          </label>

          <div className="w-full rounded-[18px] border border-white/25 bg-[#071321] px-7 py-6 shadow-[0_0_0_1px_rgba(28,92,238,0.18)]">
            <div className="grid grid-cols-[1fr_auto] items-center gap-7">
              <div className="border-r border-white/15 pr-7">
                <p className="text-[22px] font-extrabold text-[#1C5CEE]">{stats.total}</p>
                <p className="mt-2 text-[15px] text-white/35">Total scan tersimpan</p>
              </div>
              <div className="grid min-w-[250px] grid-cols-3 gap-5 text-center text-sm font-semibold">
                <div><span className="inline-block h-3 w-3 rounded-full bg-[#FC0000]" /> <p className="mt-1 text-[#FC0000]">BAHAYA</p><p className="mt-1 text-2xl text-white">{stats.danger}</p></div>
                <div><span className="inline-block h-3 w-3 rounded-full bg-[#F59E0B]" /> <p className="mt-1 text-[#F59E0B]">WASPADA</p><p className="mt-1 text-2xl text-white">{stats.warning}</p></div>
                <div><span className="inline-block h-3 w-3 rounded-full bg-[#A7D02B]" /> <p className="mt-1 text-[#A7D02B]">AMAN</p><p className="mt-1 text-2xl text-white">{stats.safe}</p></div>
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-8 rounded-[12px] border border-red-400/30 bg-red-500/10 px-5 py-4 text-red-200">
            {error}
          </div>
        )}

        <div className="mt-8 rounded-[16px] border border-[#1C5CEE] bg-[#071321]/80 px-8 py-8 shadow-[0_18px_48px_rgba(0,0,0,0.22)]">
          <div className="grid grid-cols-[2.2fr_1fr_1.2fr_1fr_1fr_1fr_0.9fr] gap-4 border-b border-white/12 pb-8 text-[18px] text-white">
            <span>Nama File</span><span>Tipe</span><span>Waktu Scan</span><span>Skor Risiko</span><span>Status</span><span>Sumber</span><span>Aksi</span>
          </div>

          {filtered.length === 0 ? (
            <div className="py-16 text-center text-white/60">Belum ada riwayat yang sesuai.</div>
          ) : (
            <div className="max-h-[560px] overflow-y-auto pr-2 [scrollbar-color:#1C5CEE_#071321] [scrollbar-width:thin]">
              <div className="divide-y divide-white/8">
                {visibleItems.map((item) => {
                  const scan = item.scan;
                  const level = scan?.risk_level;
                  const score = Math.round(scan?.risk_score || 0);
                  const iconName = fileIconName(scan?.filename || item.name, scan?.file_extension);
                  return (
                    <div key={item.id} className="grid grid-cols-[2.2fr_1fr_1.2fr_1fr_1fr_1fr_0.9fr] items-center gap-4 py-6 text-[17px]">
                      <div className="flex min-w-0 items-center gap-4">
                        <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[10px] bg-[#86B70B]">
                          <img src={`${ICON_BASE}/${iconName}`} alt="" className="h-8 w-8 object-contain" draggable={false} />
                        </span>
                        <div className="min-w-0">
                          <p className="max-w-[280px] truncate font-medium text-white" title={scan?.filename || item.name}>{scan?.filename || item.name}</p>
                          <p className="mt-1 text-xs text-white/30">{formatSize(scan?.file_size)}</p>
                        </div>
                      </div>
                      <span>{typeLabel(scan)}</span>
                      <span className="whitespace-pre-line font-semibold leading-relaxed">{formatDate(scan?.completed_at || item.saved_at).replace(' pukul ', '\n')}</span>
                      <span><strong style={{ color: scoreColor(level) }} className="text-[28px]">{score}</strong><span className="text-white">/100</span></span>
                      <span className={`inline-flex w-fit items-center gap-2 rounded-[7px] px-4 py-2 text-xs font-bold ${riskClass(level)}`}><span className="h-3 w-3 rounded-full bg-current" />{riskLabel(level)}</span>
                      <span>{sourceLabel(scan?.source_type)}</span>
                      <Link href={`/history/${item.id}`} className="flex h-10 items-center justify-center rounded-[7px] border border-white/20 px-4 text-[14px] transition hover:border-[#1C5CEE] hover:bg-[#1C5CEE]/10">Lihat Detail</Link>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3 text-[16px] text-white sm:flex-row sm:items-center sm:justify-between">
            <p>
              {filtered.length === 0
                ? `Menampilkan 0 - 0 dari ${items.length} riwayat`
                : `Menampilkan ${startIndex + 1} - ${endIndex} dari ${filtered.length} riwayat`}
            </p>
            {filtered.length > PAGE_SIZE && (
              <div className="flex gap-7 text-lg">
                {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
                  <button
                    key={pageNumber}
                    type="button"
                    onClick={() => setPage(pageNumber)}
                    className={pageNumber === safePage ? 'text-[#1C5CEE]' : 'text-white hover:text-[#1C5CEE]'}
                  >
                    {pageNumber}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
