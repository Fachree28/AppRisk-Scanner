# Perbaikan Analisis Maksimal 2 Menit

Versi ini mengubah flow analisis file lokal menjadi mode cepat berbasis metadata.

Alasan: file installer berukuran besar dapat membuat proses upload penuh ke backend terlalu lama.
Untuk menjaga UX tetap selesai di bawah 2 menit, frontend tidak lagi mengunggah seluruh file saat user klik Mulai Analisis. Backend menerima metadata file, sumber file, ukuran, ekstensi, dan MIME type, lalu menghitung risk score awal secara static-only.

Catatan batasan: untuk file besar, pemeriksaan isi byte/isi arsip tidak dilakukan penuh. Findings akan mencatat bahwa mode cepat digunakan.
