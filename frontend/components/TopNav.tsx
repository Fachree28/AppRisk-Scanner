'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { useModal } from '@/lib/modal';

const ICON_BASE = '/assets/apprisk/icons';

function LogoMark() {
  return (
    <img
      src={`${ICON_BASE}/icon34.png`}
      alt=""
      aria-hidden="true"
      className="h-[24px] w-[24px] shrink-0 object-contain sm:h-[26px] sm:w-[26px]"
      draggable={false}
    />
  );
}

function UserIcon({ className = 'h-[10px] w-[10px]' }: { className?: string }) {
  return (
    <img
      src={`${ICON_BASE}/icon47.png`}
      alt=""
      aria-hidden="true"
      className={`${className} object-contain`}
      draggable={false}
    />
  );
}

function getDisplayName(user: { email?: string; full_name?: string | null } | null) {
  if (!user) return '';
  if (user.full_name?.trim()) return user.full_name.trim();
  const username = user.email?.split('@')[0] || 'User';
  return username.charAt(0).toUpperCase() + username.slice(1);
}

export function TopNav() {
  const { user, logout } = useAuth();
  const { setShowLoginModal } = useModal();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const pathname = usePathname();

  const navItems = [
    { href: '/', label: 'Beranda', active: pathname === '/' },
    { href: '/scan', label: 'Scan File', active: pathname?.startsWith('/scan') },
    { href: '/history', label: 'Riwayat', active: pathname?.startsWith('/history') },
  ];

  return (
    <nav className="sticky top-0 z-40 bg-[#050F1D]/96 py-2.5 backdrop-blur-xl">
      <div className="mx-auto flex h-[40px] max-w-[1480px] items-center justify-between px-4 sm:px-5 lg:px-6">
        <Link href="/" className="group flex items-center gap-[8px]" aria-label="Kembali ke halaman beranda AppRisk Scanner">
          <LogoMark />
          <span className="flex flex-col text-white">
            <span className="block text-[13px] font-extrabold leading-[1] tracking-[-0.04em] sm:text-[14px]">AppRisk</span>
            <span className="mt-[3px] block text-[10.5px] font-medium leading-[1] tracking-[-0.03em] sm:text-[11.5px]">Scanner</span>
          </span>
        </Link>

        <div className="hidden items-center gap-8 md:flex lg:gap-10">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`relative pb-[4px] text-[11.5px] font-medium transition-colors ${
                item.active ? 'text-[#1C5CEE]' : 'text-white hover:text-[#A7D02B]'
              }`}
            >
              {item.label}
              {item.active && <span className="absolute inset-x-0 -bottom-[5px] h-[1.5px] rounded-full bg-[#1C5CEE]" />}
            </Link>
          ))}
        </div>

        {user ? (
          <div className="relative">
            <button
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="flex h-[28px] items-center gap-2 rounded-[8px] border border-white/10 bg-[#0B182A] px-2.5 text-[10.5px] text-white transition hover:border-[#1C5CEE] active:shadow-inner focus:outline-none focus:ring-2 focus:ring-[#1C5CEE]/70"
              aria-haspopup="menu"
              aria-expanded={dropdownOpen}
            >
              <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full border border-white/35 bg-white/10">
                <UserIcon className="h-3 w-3" />
              </span>
              <span className="hidden max-w-[96px] truncate lg:block">{getDisplayName(user)}</span>
              <span aria-hidden="true">⌄</span>
            </button>

            {dropdownOpen && (
              <div className="absolute right-0 mt-2 w-40 rounded-xl border border-white/10 bg-[#0B182A] p-2 shadow-2xl shadow-black/30">
                <button
                  onClick={() => {
                    logout();
                    setDropdownOpen(false);
                  }}
                  className="block w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-red-300 hover:bg-white/5"
                >
                  Logout
                </button>
              </div>
            )}
          </div>
        ) : (
          <button
            onClick={() => setShowLoginModal(true)}
            className="flex h-[29px] items-center gap-[6px] rounded-[8px] bg-[#1C5CEE] px-3 text-[11px] font-semibold text-white shadow-[0_8px_18px_rgba(28,92,238,0.16)] transition hover:bg-[#174fce] active:shadow-inner focus:outline-none focus:ring-2 focus:ring-[#A7D02B]/80"
          >
            <UserIcon />
            Daftar / Login
          </button>
        )}
      </div>
    </nav>
  );
}
