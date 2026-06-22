# Perbaikan Upload dan Analisis File

Versi ini memperbaiki alur upload/preview/analyze untuk AppRisk Scanner.

## Perubahan utama

1. Port PostgreSQL lokal menggunakan `5433:5432` pada `docker-compose.yml`.
2. `backend/.env.example` memakai `DATABASE_URL=postgresql+psycopg://apprisk:apprisk@localhost:5433/apprisk`.
3. Backend menambahkan dukungan ekstensi `.msi` dan `.sh`.
4. Batas upload development dinaikkan menjadi 5 GB (`MAX_FILE_SIZE=5368709120`).
5. Upload backend diubah menjadi streaming per 1 MB, sehingga file besar tidak dibaca sekaligus ke RAM.
6. Kolom `scans.file_size` diubah menjadi `BigInteger` lewat migration `0003_file_size_bigint`.
7. Analisis diberi batas konfigurasi 30 detik (`ANALYSIS_TIMEOUT_SECONDS=30`).
8. Pembacaan suspicious string dibatasi 2 MB awal (`STRING_SCAN_LIMIT_BYTES=2097152`).
9. Pemeriksaan isi ZIP dibatasi maksimal 1000 entry agar tidak menggantung.
10. Frontend menampilkan `Maks. 5GB per file` dan accept list disamakan dengan backend.

## Catatan

Preview file muncul setelah upload ke backend selesai. Untuk file sangat besar, upload tetap bergantung pada kecepatan laptop/browser/disk. Batas 30 detik diterapkan pada tahap analisis, bukan durasi upload.
