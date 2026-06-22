# Perbaikan Daftar Akun dan Simpan Riwayat

Versi ini memperbaiki flow ketika user melakukan scan sebagai guest lalu baru membuat akun untuk menyimpan riwayat.

Perbaikan utama:

1. Pendaftaran akun tidak lagi menunggu endpoint riwayat terlalu lama.
2. Pending scan disimpan lokal terlebih dahulu setelah akun berhasil dibuat.
3. Backend tetap dicoba untuk sinkronisasi riwayat, tetapi diberi timeout 8 detik agar UI tidak stuck.
4. Login modal ditutup paksa setelah register/login sukses.
5. Tombol Login pada halaman daftar dinonaktifkan saat proses Daftar berjalan agar tidak terjadi navigasi ganda.
6. Tombol Simpan ke Riwayat menyimpan data lokal terlebih dahulu, lalu mencoba sinkronisasi backend.
7. Halaman Hasil diperbaiki agar nama file sangat panjang tidak membuat layout melebar ke samping.
8. Tahap analisis diberi batas keras 120 detik. Jika melewati batas, proses dihentikan dan user diminta ulang scan.
