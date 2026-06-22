# Perbaikan Stuck di Tahap Analisis 7%

Versi ini memperbaiki halaman `Scan > Analisis` yang dapat terlihat berhenti di 7% pada mode development Next.js.

Penyebab utama:
- React Strict Mode pada development dapat menjalankan `useEffect` dua kali. Guard lama dengan `startedRef` dapat membuat proses pertama dibersihkan, tetapi proses kedua tidak dijalankan ulang.
- Upload file besar ke backend sebelumnya tidak menunjukkan progress upload yang jelas, sehingga pengguna mengira analisis berhenti.

Perubahan:
- Guard `startedRef` dihapus dari halaman analisis.
- Request upload memakai `XMLHttpRequest` agar progress upload dapat dibaca.
- Tahapan upload, metadata, analisis, scoring, dan hasil sekarang diperbarui lebih eksplisit.
- Request dibatalkan saat halaman ditinggalkan agar tidak meninggalkan proses lama.
- Timeout upload frontend 180 detik, sedangkan timeout analisis backend tetap 120 detik.

Catatan:
- Untuk file besar, durasi upload tetap bergantung pada ukuran file dan performa laptop/browser.
- Proses ini tetap analisis statis dan tidak mengeksekusi file.
