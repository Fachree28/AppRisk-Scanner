# Perbaikan Final Simpan Riwayat

Versi ini memperbaiki masalah riwayat yang tidak tersimpan atau halaman riwayat kosong setelah user login/register.

Perubahan utama:

1. Backend lebih toleran untuk menyimpan scan guest yang sudah selesai setelah user login/register. Scan ID tetap UUID dan endpoint save tetap membutuhkan autentikasi.
2. Frontend menambahkan fallback local history per akun. Jika endpoint riwayat backend sedang error, hasil scan yang dipilih user tetap muncul di halaman Riwayat.
3. Login modal menyimpan pending scan intent. Setelah login berhasil, scan yang sedang dipilih akan langsung disimpan ke riwayat.
4. Register page juga membaca pending scan intent. Jika user daftar akun setelah scan, hasil scan sebelumnya tetap disimpan.
5. Halaman Riwayat menggabungkan riwayat backend dan riwayat lokal agar tidak blank.
6. Halaman Detail Riwayat dan Detail Analisis Teknis punya fallback lokal jika endpoint detail backend tidak merespons.

Catatan:
- Backend tetap menjadi sumber utama ketika aktif.
- Local history dipakai sebagai penyelamat agar hasil scan tidak hilang saat backend history/guest session bermasalah.
- Setelah menjalankan versi ini, disarankan logout lalu login ulang sebelum test.
