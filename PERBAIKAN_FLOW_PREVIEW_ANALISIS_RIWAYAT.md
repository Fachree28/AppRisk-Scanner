# Perbaikan Flow Preview, Analisis, dan Simpan Riwayat

Versi ini melanjutkan `apprisk-scanner-fixed-upload-analysis.zip` dengan beberapa perbaikan alur utama:

1. Preview file dibuat cepat dari metadata browser.
   - Ketika user klik `Preview File`, frontend tidak langsung mengupload file besar ke backend.
   - File disimpan sementara di memori browser selama user berpindah ke halaman preview.
   - Hash SHA256 penuh dihitung saat tahap upload/analisis, bukan saat preview, agar preview tidak menunggu file besar selesai dikirim.

2. Tahap 2 Preview File ditambah:
   - status arsip: `Arsip terdeteksi` atau `Bukan arsip`,
   - tombol `Ganti File`,
   - popup konfirmasi sebelum kembali ke halaman upload.

3. Tahap 3 Analisis diubah:
   - halaman analisis tampil sebelum backend selesai,
   - ada progress persen,
   - ada daftar proses analisis dengan status `Menunggu`, `Sedang Berjalan`, dan `Selesai`,
   - ada temuan sementara berdasarkan metadata file dan sumber file,
   - setelah analisis selesai otomatis pindah ke halaman Hasil.

4. Batas waktu analisis backend dinaikkan menjadi 120 detik.
   - Upload file besar tetap bergantung ke ukuran file dan kecepatan laptop/browser.
   - Yang dibatasi adalah pemeriksaan statis di backend.

5. Simpan ke Riwayat diperbaiki:
   - Jika token lama/invalid menyebabkan `Not authenticated`, frontend membuka popup login ulang.
   - Setelah login berhasil, hasil scan dicoba disimpan ke riwayat akun tersebut.

Catatan penting:
- Jangan refresh halaman Preview/Analisis sebelum file selesai diupload karena file lokal sementara disimpan di memori browser.
- Jika halaman direfresh dan file hilang, kembali ke halaman Scan File dan pilih file ulang.
