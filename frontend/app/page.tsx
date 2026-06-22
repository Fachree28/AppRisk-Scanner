import Link from 'next/link';

const ICON_BASE = '/assets/apprisk/icons';

const supportedFiles = [
  {
    title: 'ZIP / RAR',
    text: 'Arsip & kompresi. Scan isi file secara mendalam',
    icon: `${ICON_BASE}/icon54.png`,
    alt: 'Ikon ZIP dan RAR',
  },
  {
    title: 'EXE / MSI',
    text: 'Installer Windows. Deteksi malware pada installer & executable',
    icon: `${ICON_BASE}/icon92.png`,
    alt: 'Ikon EXE dan MSI',
  },
  {
    title: 'APK',
    text: 'Aplikasi Android. Periksa keamanan sebelum instalasi',
    icon: `${ICON_BASE}/icon9.png`,
    alt: 'Ikon APK Android',
  },
  {
    title: 'BAT / CMD / PS1 / VBS',
    text: 'Script & perintah. Cek script berbahaya sebelum dijalankan.',
    icon: `${ICON_BASE}/icon12.png`,
    alt: 'Ikon script dan terminal',
  },
];

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#050F1D] text-white">
      <section className="mx-auto max-w-[1480px] px-4 pb-5 pt-3 sm:px-5 lg:px-6">
        <div className="grid items-center gap-5 lg:grid-cols-[0.92fr_1.08fr] lg:gap-6">
          <div className="relative z-10 pt-1">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#A7D02B] bg-[#A7D02B]/10 py-[5px] pl-2.5 pr-4 text-[11.5px] font-medium text-white shadow-[0_0_22px_rgba(167,208,43,0.08)]">
              <img src={`${ICON_BASE}/icon51.png`} alt="" aria-hidden="true" className="h-3.5 w-3.5 object-contain" draggable={false} />
              <span>#ScanDulu - Biar Aman, baru buka.</span>
            </div>

            <h1 className="max-w-[560px] text-[clamp(2.3rem,3.65vw,3.55rem)] font-extrabold leading-[1.06] tracking-[-0.055em] text-white">
              <span className="block">Scan file berisiko</span>
              <span className="block">sebelum kamu</span>
              <span className="block text-[#1C5CEE]">membukanya.</span>
            </h1>

            <p className="mt-4 max-w-[560px] text-[13.5px] font-normal leading-[1.43] text-white/95">
              AppRisk Scanner membantumu mendeteksi malware, trojan, ransomware, dan ancaman tersembunyi di berbagai jenis file. Cepat, akurat dan{' '}
              <span className="text-[#A7D02B]">aman</span> digunakan.
            </p>

            <Link
              href="/scan"
              className="mt-5 inline-flex h-[43px] min-w-[198px] items-center justify-center gap-6 rounded-[10px] bg-[#1C5CEE] px-6 text-[12.5px] font-medium text-white shadow-[0_12px_26px_rgba(28,92,238,0.2)] transition hover:bg-[#174fce] active:shadow-inner focus:outline-none focus:ring-2 focus:ring-[#A7D02B]/80"
            >
              <span>Scan File Sekarang</span>
              <img src={`${ICON_BASE}/icon61.png`} alt="" aria-hidden="true" className="h-4 w-4 object-contain" draggable={false} />
            </Link>
          </div>

          <div className="relative hidden items-center justify-center lg:flex">
            <img
              src={`${ICON_BASE}/icon53.png`}
              alt="Ilustrasi laptop AppRisk Scanner dengan file EXE, APK, ZIP, dan shield keamanan"
              className="w-full max-w-[505px] select-none object-contain drop-shadow-[0_22px_58px_rgba(0,0,0,0.32)]"
              draggable={false}
            />
          </div>
        </div>

        <section className="mt-1 lg:-mt-1" aria-labelledby="supported-files-title">
          <h2 id="supported-files-title" className="text-[13.5px] font-normal text-white">
            Didukung berbagai jenis file
          </h2>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {supportedFiles.map((file) => (
              <article
                key={file.title}
                className="flex min-h-[76px] items-center gap-4 rounded-[12px] border border-[#435064] bg-[#0B182A]/48 px-4 py-3 shadow-[0_8px_22px_rgba(0,0,0,0.13)]"
              >
                <img src={file.icon} alt={file.alt} className="h-[44px] w-[44px] shrink-0 object-contain" draggable={false} />
                <div className="min-w-0">
                  <h3 className="text-[13px] font-medium leading-tight text-white">{file.title}</h3>
                  <p className="mt-1 text-[10.5px] leading-[1.28] text-white/95">{file.text}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </section>
    </main>
  );
}
