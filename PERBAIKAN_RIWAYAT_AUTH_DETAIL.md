# Perbaikan Riwayat, Autentikasi, dan Detail Analisis

Perubahan pada versi ini:

1. AuthProvider sekarang memverifikasi token ke backend melalui `/api/v1/auth/me` saat aplikasi dibuka. Jika token sudah kadaluarsa atau database pernah di-reset, status login lokal dibersihkan sehingga UI tidak lagi terlihat login padahal token backend tidak valid.
2. Durasi token development dinaikkan dari 30 menit menjadi 1440 menit agar pengguna tidak cepat diminta login ulang saat mengerjakan flow scan.
3. Tombol `Simpan ke Riwayat` memakai token aktif dari context atau storage. Jika token tidak valid, modal login tetap dibuka agar user bisa login ulang dan penyimpanan dilanjutkan.
4. Halaman `/history` dibuat menjadi tabel riwayat pemeriksaan sesuai rancangan UI: nama file, tipe, waktu scan, skor risiko, status, sumber, dan aksi lihat detail.
5. Halaman `/history/[savedScanId]` dibuat menjadi detail riwayat pemeriksaan dengan tombol `Kembali ke Riwayat`, `Scan File Lagi`, dan `Lihat Detail Teknis`.
6. Halaman `/scan/result/[scanId]/details` dibuat menjadi detail analisis teknis sesuai rancangan UI: ringkasan hasil, detail teknis analisis, potensi dampak, dan rekomendasi tindakan.

Catatan:
- Jika sebelumnya pernah login dengan token lama, lakukan logout lalu login ulang sekali agar token baru berdurasi lebih panjang.
- Riwayat hanya menampilkan hasil yang sudah disimpan oleh user.
