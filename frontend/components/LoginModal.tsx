'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { useModal } from '@/lib/modal';
import { apiClient } from '@/lib/api';
import { clearPendingSaveIntent, saveLocalSavedScanFromCache, storePendingSaveIntent } from '@/lib/local-history';

const ICON_BASE = '/assets/apprisk/icons';

function isEmailValid(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function isPasswordStrongEnough(value: string) {
  return value.length >= 8 && /[A-Za-z]/.test(value) && /\d/.test(value);
}

function messageFromError(error: unknown, fallback: string) {
  const message = String(error).replace(/^Error:\s?/, '').trim();
  return message || fallback;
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

export function LoginModal() {
  const router = useRouter();
  const { showLoginModal, loginIntent, closeLoginModal } = useModal();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);

  const emailWarning = useMemo(() => {
    if (!emailTouched && !passwordTouched) return '';
    if (!email.trim()) return 'Isi email terlebih dahulu.';
    if (emailTouched && !isEmailValid(email)) return 'Format email belum sesuai.';
    return '';
  }, [email, emailTouched, passwordTouched]);

  const passwordWarning = useMemo(() => {
    if (!passwordTouched || !password) return '';
    if (!isPasswordStrongEnough(password)) return 'Minimal 8 karakter, gunakan huruf dan angka.';
    return '';
  }, [password, passwordTouched]);

  useEffect(() => {
    if (!showLoginModal) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeAndReset();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [showLoginModal]);

  const closeAndReset = () => {
    closeLoginModal();
    setError('');
    setEmailTouched(false);
    setPasswordTouched(false);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setEmailTouched(true);
    setPasswordTouched(true);

    if (!email.trim()) return setError('Isi email terlebih dahulu.');
    if (!isEmailValid(email)) return setError('Format email belum sesuai.');
    if (!isPasswordStrongEnough(password)) {
      return setError('Password minimal 8 karakter dan harus berisi huruf serta angka.');
    }

    setLoading(true);
    try {
      const result = await apiClient.login(email.trim(), password);
      login(result.user, result.access_token, remember);

      if (loginIntent.type === 'save-scan') {
        const savedLocal = saveLocalSavedScanFromCache(result.user, loginIntent.scanId, loginIntent.scanName);
        if (!savedLocal) {
          throw new Error('Login berhasil, tetapi data scan sebelumnya tidak ditemukan untuk disimpan. Ulangi scan file lalu simpan kembali.');
        }

        clearPendingSaveIntent();
        closeAndReset();
        setEmail('');
        setPassword('');
        router.replace('/history');

        // Sinkronisasi backend berjalan di belakang layar supaya modal langsung tertutup
        // setelah login berhasil dan riwayat lokal sudah tersimpan.
        void withTimeout(
          apiClient.saveScan(
            loginIntent.scanId,
            loginIntent.scanName,
            '',
            result.access_token,
          ),
          8000,
          'Server riwayat belum merespons, hasil scan disimpan secara lokal terlebih dahulu.',
        )
          .then((saved) => saveLocalSavedScanFromCache(result.user, loginIntent.scanId, loginIntent.scanName, saved))
          .catch(() => undefined);
        return;
      }

      closeAndReset();
      setEmail('');
      setPassword('');
      router.push('/');
    } catch (err) {
      setError(
        messageFromError(
          err,
          loginIntent.type === 'save-scan'
            ? 'Login atau penyimpanan riwayat gagal. Silakan coba lagi.'
            : 'Login gagal. Periksa email dan password.',
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  if (!showLoginModal) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 px-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeAndReset();
      }}
    >
      <div className="relative w-full max-w-[330px] rounded-[18px] border border-[#1C5CEE] bg-white px-8 py-6 text-[#111827] shadow-[0_26px_80px_rgba(0,0,0,0.45)]">
        <button
          type="button"
          onClick={closeAndReset}
          className="absolute right-4 top-3 rounded p-1 text-lg leading-none text-[#111827] hover:bg-black/5"
          aria-label="Tutup login"
        >
          ×
        </button>

        <img src={`${ICON_BASE}/icon34.png`} alt="" aria-hidden="true" className="mx-auto h-11 w-11 object-contain" draggable={false} />
        <h2 id="login-modal-title" className="mt-4 text-center text-[15px] font-semibold">
          Login untuk Simpan Riwayat
        </h2>
        <p className="mx-auto mt-2 max-w-[245px] text-center text-[10.5px] leading-[1.45] text-[#667085]">
          Anda tetap bisa scan tanpa login. Login hanya diperlukan jika ingin menyimpan hasil pemeriksaan ke riwayat.
        </p>

        {loginIntent.type === 'save-scan' && (
          <p className="mt-3 rounded-lg bg-[#EEF4FF] px-3 py-2 text-center text-[10px] leading-relaxed text-[#1C5CEE]">
            Setelah login berhasil, hasil scan <strong>{loginIntent.scanName}</strong> akan disimpan ke riwayat akun ini.
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-3" noValidate>
          <label className="block">
            <span className="text-[10.5px] font-medium">Gmail</span>
            <span className="mt-1.5 flex h-9 items-center gap-2 rounded-lg bg-[#D9D9D9] px-3 focus-within:ring-2 focus-within:ring-[#1C5CEE]/40">
              <img src={`${ICON_BASE}/icon26.png`} alt="" aria-hidden="true" className="h-4 w-4 object-contain opacity-70" draggable={false} />
              <input
                type="email"
                value={email}
                onBlur={() => setEmailTouched(true)}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (error) setError('');
                }}
                placeholder="nama@email.com"
                className="h-full min-w-0 flex-1 bg-transparent text-[11.5px] outline-none placeholder:text-[#747B88]"
              />
            </span>
            {emailWarning && <span className="mt-1 block text-[9.5px] text-red-600">{emailWarning}</span>}
          </label>

          <label className="block">
            <span className="text-[10.5px] font-medium">Password</span>
            <span className="mt-1.5 flex h-9 items-center gap-2 rounded-lg bg-[#D9D9D9] px-3 focus-within:ring-2 focus-within:ring-[#1C5CEE]/40">
              <img src={`${ICON_BASE}/icon41.png`} alt="" aria-hidden="true" className="h-4 w-4 object-contain opacity-70" draggable={false} />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onFocus={() => {
                  if (!email.trim()) setEmailTouched(true);
                }}
                onBlur={() => setPasswordTouched(true)}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (error) setError('');
                }}
                placeholder="Masukkan password"
                className="no-native-password-toggle h-full min-w-0 flex-1 bg-transparent text-[11.5px] outline-none placeholder:text-[#747B88]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="rounded p-1 hover:bg-black/5"
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              >
                <img src={`${ICON_BASE}/${showPassword ? 'icon106.png' : 'icon38.png'}`} alt="" aria-hidden="true" className="h-4 w-4 object-contain" draggable={false} />
              </button>
            </span>
            {passwordWarning && <span className="mt-1 block text-[9.5px] text-red-600">{passwordWarning}</span>}
          </label>

          <label className="flex cursor-pointer items-center gap-2 text-[10.5px]">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="sr-only"
            />
            <span className="flex h-4 w-4 items-center justify-center rounded-full border border-[#1C5CEE] bg-white">
              {remember && <img src={`${ICON_BASE}/icon57.png`} alt="" aria-hidden="true" className="h-4 w-4 object-contain" draggable={false} />}
            </span>
            Ingat saya
          </label>

          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-[10.5px] text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="flex h-[36px] w-full items-center justify-center gap-2 rounded-[8px] bg-[#1C5CEE] text-[11.5px] font-medium text-white transition hover:bg-[#487AF2] active:shadow-inner disabled:cursor-not-allowed disabled:opacity-60"
          >
            <img src={`${ICON_BASE}/icon96.png`} alt="" aria-hidden="true" className="h-[14px] w-[14px] shrink-0 object-contain" draggable={false} />
            {loading ? 'Memproses...' : 'Login'}
          </button>
        </form>

        <button
          type="button"
          onClick={closeAndReset}
          className="mt-3 flex h-[34px] w-full items-center justify-center gap-2 rounded-[8px] border border-[#111827] bg-white text-[11.5px] font-medium text-[#111827] transition hover:bg-[#F3F4F6] active:shadow-inner focus:outline-none focus:ring-2 focus:ring-[#1C5CEE]"
        >
          <img src={`${ICON_BASE}/icon95.png`} alt="" aria-hidden="true" className="h-[14px] w-[14px] shrink-0 object-contain" draggable={false} />
          Lanjut tanpa Login
        </button>

        <p className="mt-3 text-center text-[10.8px] text-[#111827]">
          Belum punya akun?{' '}
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              if (loading) return;
              if (loginIntent.type === 'save-scan') {
                storePendingSaveIntent({ scanId: loginIntent.scanId, scanName: loginIntent.scanName });
              }
              closeAndReset();
              router.push('/register');
            }}
            className="font-semibold text-[#1C5CEE] hover:underline disabled:opacity-50"
          >
            Daftar
          </button>
        </p>

        <p className="mt-4 flex items-center justify-center gap-2 text-[10.5px] text-[#111827]">
          <img src={`${ICON_BASE}/icon31.png`} alt="" aria-hidden="true" className="h-4 w-4 object-contain" draggable={false} />
          File asli tidak disimpan permanen
        </p>
      </div>
    </div>
  );
}
