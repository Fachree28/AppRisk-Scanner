'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { useModal } from '@/lib/modal';
import { apiClient } from '@/lib/api';
import { rotateGuestSessionId } from '@/lib/guest-session';
import { clearPendingSaveIntent, readPendingSaveIntent, saveLocalSavedScanFromCache } from '@/lib/local-history';

const ICON_BASE = '/assets/apprisk/icons';

function isEmailValid(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function isPasswordStrongEnough(value: string) {
  return value.length >= 8 && /[A-Za-z]/.test(value) && /\d/.test(value);
}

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

export default function RegisterPage() {
  const router = useRouter();
  const { login } = useAuth();
  const { setShowLoginModal, closeLoginModal } = useModal();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [touched, setTouched] = useState({
    name: false,
    email: false,
    password: false,
    confirmPassword: false,
  });

  const nameWarning = useMemo(() => {
    if (!touched.name) return '';
    if (!name.trim()) return 'Nama akun wajib diisi.';
    if (name.trim().length < 2) return 'Nama akun minimal 2 karakter.';
    return '';
  }, [name, touched.name]);

  const emailWarning = useMemo(() => {
    if (!touched.email) return '';
    if (!email.trim()) return 'Email wajib diisi.';
    if (!isEmailValid(email)) return 'Format email belum sesuai.';
    return '';
  }, [email, touched.email]);

  const passwordWarning = useMemo(() => {
    if (!touched.password) return '';
    if (!password) return 'Password wajib diisi.';
    if (!isPasswordStrongEnough(password)) return 'Minimal 8 karakter, gunakan huruf dan angka.';
    return '';
  }, [password, touched.password]);

  const confirmPasswordWarning = useMemo(() => {
    if (!touched.confirmPassword) return '';
    if (!confirmPassword) return 'Konfirmasi password wajib diisi.';
    if (password !== confirmPassword) return 'Konfirmasi password belum sama.';
    return '';
  }, [confirmPassword, password, touched.confirmPassword]);

  const markAllTouched = () => {
    setTouched({ name: true, email: true, password: true, confirmPassword: true });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError('');
    markAllTouched();

    if (!name.trim()) return setFormError('Nama akun wajib diisi.');
    if (name.trim().length < 2) return setFormError('Nama akun minimal 2 karakter.');
    if (!email.trim()) return setFormError('Email wajib diisi.');
    if (!isEmailValid(email)) return setFormError('Format email belum sesuai.');
    if (!isPasswordStrongEnough(password)) {
      return setFormError('Password minimal 8 karakter dan harus berisi huruf serta angka.');
    }
    if (password !== confirmPassword) return setFormError('Konfirmasi password belum sama.');

    setLoading(true);
    try {
      const result = await withTimeout(
        apiClient.register(email.trim(), password, name.trim()),
        30000,
        'Pendaftaran melebihi batas 30 detik. Pastikan backend aktif, lalu coba lagi.',
      );
      login(result.user, result.access_token, true);

      const pending = readPendingSaveIntent();
      if (pending) {
        const localSaved = saveLocalSavedScanFromCache(result.user, pending.scanId, pending.scanName);
        if (!localSaved) {
          throw new Error('Akun berhasil dibuat, tetapi hasil scan sebelumnya tidak ditemukan untuk disimpan. Ulangi scan file lalu simpan kembali.');
        }

        clearPendingSaveIntent();
        closeLoginModal();
        router.replace('/history');

        // Sinkronisasi backend dilakukan di belakang layar supaya tombol Daftar tidak
        // terlihat menggantung saat endpoint riwayat lambat. Riwayat lokal akun sudah
        // tersimpan dan langsung bisa ditampilkan.
        void withTimeout(
          apiClient.saveScan(pending.scanId, pending.scanName, '', result.access_token),
          8000,
          'Server riwayat belum merespons, hasil scan disimpan secara lokal terlebih dahulu.',
        )
          .then((remoteSaved) => saveLocalSavedScanFromCache(result.user, pending.scanId, pending.scanName, remoteSaved))
          .catch(() => undefined);
        return;
      }

      // Rotate guest session only when no pending guest scan needs to be attached.
      rotateGuestSessionId();
      closeLoginModal();
      router.replace('/');
    } catch (err) {
      setFormError(String(err).replace(/^Error:\s?/, '') || 'Pendaftaran gagal. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  const goToLogin = () => {
    if (loading) return;
    setShowLoginModal(true);
    router.push('/');
  };

  return (
    <main className="min-h-screen bg-[#050F1D] px-4 py-6 text-white sm:px-5 lg:px-6">
      <section className="mx-auto grid max-w-[1180px] items-center gap-8 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <p className="inline-flex rounded-full border border-[#A7D02B] bg-[#A7D02B]/10 px-4 py-2 text-xs text-white">
            Akun AppRisk Scanner
          </p>
          <h1 className="mt-6 max-w-[420px] text-[clamp(2.1rem,4vw,4.1rem)] font-extrabold leading-[1.03] tracking-[-0.055em]">
            Daftar untuk menyimpan <span className="text-[#1C5CEE]">riwayat</span> scan.
          </h1>
          <p className="mt-4 max-w-[430px] text-sm leading-relaxed text-white/75">
            Scan tetap bisa dilakukan tanpa akun. Akun hanya digunakan untuk menyimpan hasil pemeriksaan yang Anda pilih dan melihat kembali riwayat file.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-[22px] border border-[#1C5CEE]/50 bg-white p-7 text-[#111827] shadow-[0_26px_80px_rgba(0,0,0,0.38)]" noValidate>
          <div className="text-center">
            <img src={`${ICON_BASE}/icon34.png`} alt="" aria-hidden="true" className="mx-auto h-11 w-11 object-contain" draggable={false} />
            <h2 className="mt-4 text-xl font-semibold">Buat Akun</h2>
            <p className="mt-2 text-xs leading-relaxed text-[#667085]">Gunakan nama, email, dan password untuk membuat akun baru.</p>
          </div>

          <div className="mt-6 space-y-4">
            <label className="block">
              <span className="text-xs font-medium">Nama akun</span>
              <input
                value={name}
                onBlur={() => setTouched((value) => ({ ...value, name: true }))}
                onChange={(event) => {
                  setName(event.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="Masukkan nama akun"
                className="mt-1.5 h-10 w-full rounded-lg bg-[#D9D9D9] px-3 text-sm outline-none placeholder:text-[#747B88] focus:ring-2 focus:ring-[#1C5CEE]/40"
              />
              {nameWarning && <span className="mt-1.5 block text-[10px] text-red-600">{nameWarning}</span>}
            </label>

            <label className="block">
              <span className="text-xs font-medium">Gmail</span>
              <span className="mt-1.5 flex h-10 items-center gap-2 rounded-lg bg-[#D9D9D9] px-3 focus-within:ring-2 focus-within:ring-[#1C5CEE]/40">
                <img src={`${ICON_BASE}/icon26.png`} alt="" aria-hidden="true" className="h-4 w-4 object-contain opacity-70" draggable={false} />
                <input
                  type="email"
                  value={email}
                  onBlur={() => setTouched((value) => ({ ...value, email: true }))}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="nama@email.com"
                  className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#747B88]"
                />
              </span>
              {emailWarning && <span className="mt-1.5 block text-[10px] text-red-600">{emailWarning}</span>}
            </label>

            <label className="block">
              <span className="text-xs font-medium">Password</span>
              <span className="mt-1.5 flex h-10 items-center gap-2 rounded-lg bg-[#D9D9D9] px-3 focus-within:ring-2 focus-within:ring-[#1C5CEE]/40">
                <img src={`${ICON_BASE}/icon41.png`} alt="" aria-hidden="true" className="h-4 w-4 object-contain opacity-70" draggable={false} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onBlur={() => setTouched((value) => ({ ...value, password: true }))}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (confirmPassword) setTouched((value) => ({ ...value, confirmPassword: true }));
                    if (formError) setFormError('');
                  }}
                  placeholder="Minimal 8 karakter"
                  className="no-native-password-toggle h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#747B88]"
                />
                <button type="button" onClick={() => setShowPassword((value) => !value)} className="rounded p-1 hover:bg-black/5" aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}>
                  <img src={`${ICON_BASE}/${showPassword ? 'icon106.png' : 'icon38.png'}`} alt="" aria-hidden="true" className="h-4 w-4 object-contain" draggable={false} />
                </button>
              </span>
              {passwordWarning && <span className="mt-1.5 block text-[10px] text-red-600">{passwordWarning}</span>}
            </label>

            <label className="block">
              <span className="text-xs font-medium">Konfirmasi Password</span>
              <span className="mt-1.5 flex h-10 items-center gap-2 rounded-lg bg-[#D9D9D9] px-3 focus-within:ring-2 focus-within:ring-[#1C5CEE]/40">
                <img src={`${ICON_BASE}/icon41.png`} alt="" aria-hidden="true" className="h-4 w-4 object-contain opacity-70" draggable={false} />
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onBlur={() => setTouched((value) => ({ ...value, confirmPassword: true }))}
                  onChange={(event) => {
                    setConfirmPassword(event.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="Ulangi password"
                  className="no-native-password-toggle h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#747B88]"
                />
                <button type="button" onClick={() => setShowConfirmPassword((value) => !value)} className="rounded p-1 hover:bg-black/5" aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'}>
                  <img src={`${ICON_BASE}/${showConfirmPassword ? 'icon106.png' : 'icon38.png'}`} alt="" aria-hidden="true" className="h-4 w-4 object-contain" draggable={false} />
                </button>
              </span>
              {confirmPasswordWarning && <span className="mt-1.5 block text-[10px] text-red-600">{confirmPasswordWarning}</span>}
            </label>
          </div>

          {formError && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{formError}</p>}

          <button
            type="submit"
            disabled={loading}
            className="mt-5 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#1C5CEE] text-sm font-semibold text-white transition hover:bg-[#487AF2] active:shadow-inner disabled:cursor-not-allowed disabled:opacity-60"
          >
            <img
              src={`${ICON_BASE}/icon96.png`}
              alt=""
              aria-hidden="true"
              className="h-[14px] w-[14px] shrink-0 object-contain"
              draggable={false}
            />
            {loading ? 'Memproses...' : 'Daftar'}
          </button>

          <p className="mt-4 text-center text-xs">
            Sudah punya akun?{' '}
            <button
              type="button"
              onClick={goToLogin}
              disabled={loading}
              className="font-semibold text-[#1C5CEE] hover:underline disabled:cursor-not-allowed disabled:opacity-60"
            >
              Login
            </button>
          </p>
        </form>
      </section>
    </main>
  );
}
