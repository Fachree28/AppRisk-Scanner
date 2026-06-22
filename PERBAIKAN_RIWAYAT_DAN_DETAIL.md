# Perbaikan Riwayat dan Detail Analisis

Versi ini memperbaiki dua masalah utama:

1. Halaman Riwayat kosong setelah scan berhasil disimpan.
2. Tombol Lihat Detail Analisis kadang menampilkan pesan backend tidak tersambung.

Perubahan teknis:

- Endpoint history sekarang mengirim data saved scan beserta detail scan dan findings dalam satu response.
- Frontend halaman Riwayat tidak lagi perlu memanggil detail scan satu per satu.
- Halaman Detail Riwayat memakai data nested dari endpoint history.
- Halaman Detail Analisis memiliki fallback dari data saved scan atau cache session ketika request detail scan gagal.
- Penyimpanan riwayat tetap hanya dilakukan setelah user menekan tombol Simpan ke Riwayat.

Catatan: setelah menggunakan versi ini, lakukan logout-login ulang jika browser masih memakai token lama dari versi sebelumnya.
