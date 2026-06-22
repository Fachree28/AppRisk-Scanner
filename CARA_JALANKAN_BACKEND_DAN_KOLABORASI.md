# Cara Menjalankan Backend, Frontend, dan Kolaborasi AppRisk Scanner

## 1. Menjalankan project di laptop sendiri

Project ini terdiri dari tiga bagian utama:

- `backend/` = FastAPI untuk upload, analisis file, login, register, riwayat.
- `frontend/` = Next.js untuk tampilan web.
- PostgreSQL = database untuk akun, scan, dan riwayat.

### Terminal 1: jalankan database PostgreSQL

Dari folder utama project:

```bash
docker compose up -d db
```

Cek apakah container database sudah hidup:

```bash
docker compose ps
```

### Terminal 2: jalankan backend

Masuk ke folder backend:

```bash
cd backend
```

Buat file environment dari contoh:

```bash
copy .env.example .env
```

Untuk Windows PowerShell, bisa pakai:

```powershell
Copy-Item .env.example .env
```

Buat dan aktifkan virtual environment:

```bash
python -m venv venv
venv\Scripts\activate
```

Install dependency backend:

```bash
pip install -r requirements.txt
```

Jalankan migration database:

```bash
alembic upgrade head
```

Jalankan backend:

```bash
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Backend aktif jika ini bisa dibuka:

```text
http://localhost:8000/docs
```

### Terminal 3: jalankan frontend

Masuk ke folder frontend:

```bash
cd frontend
```

Buat file `.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Install dependency frontend:

```bash
pnpm install
```

Kalau `pnpm` belum ada, jalankan salah satu:

```bash
corepack enable
```

atau:

```bash
npm install -g pnpm
```

Lalu jalankan frontend:

```bash
pnpm dev
```

Frontend aktif di:

```text
http://localhost:3000
```

## 2. Urutan menjalankan setiap kali mau development

Setelah setup awal selesai, urutannya cukup:

```bash
docker compose up -d db
```

Lalu terminal backend:

```bash
cd backend
venv\Scripts\activate
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Lalu terminal frontend:

```bash
cd frontend
pnpm dev
```

## 3. Kalau ingin dikerjakan bareng teman lewat GitHub

Yang dibagikan lewat GitHub adalah source code, bukan localhost. Setiap orang biasanya menjalankan project di laptop masing-masing.

Aturan yang disarankan:

1. Upload repository ke GitHub.
2. Jangan commit file rahasia seperti `.env`, `.env.local`, `venv`, `node_modules`, atau database lokal.
3. Commit `.env.example` sebagai contoh konfigurasi.
4. Setiap teman clone repository:

```bash
git clone <url-repository>
cd <nama-folder-project>
```

5. Setiap teman menjalankan database, backend, dan frontend masing-masing sesuai langkah di atas.
6. Untuk mengerjakan fitur, buat branch masing-masing:

```bash
git checkout -b fitur/nama-fitur
```

7. Setelah selesai:

```bash
git add .
git commit -m "Tambah fitur ..."
git push origin fitur/nama-fitur
```

8. Gabungkan lewat Pull Request agar perubahan tidak saling menimpa.

## 4. Kalau ingin satu backend dipakai ramai-ramai

Localhost tidak otomatis bisa dipakai teman. `localhost` selalu berarti komputer masing-masing.

Ada tiga opsi:

### Opsi A: masing-masing menjalankan localhost sendiri

Ini paling aman untuk kerja kelompok coding. Setiap orang punya:

- frontend lokal sendiri di `http://localhost:3000`
- backend lokal sendiri di `http://localhost:8000`
- database lokal sendiri

### Opsi B: satu laptop menjadi server lokal satu WiFi

Jalankan backend dan frontend dengan host `0.0.0.0`, lalu teman membuka alamat IP laptop server, misalnya:

```text
http://192.168.1.10:3000
```

Frontend `.env.local` pada laptop server perlu diarahkan ke IP server:

```env
NEXT_PUBLIC_API_URL=http://192.168.1.10:8000
```

Backend `.env` juga perlu menambahkan origin frontend:

```env
BACKEND_CORS_ORIGINS=["http://localhost:3000","http://192.168.1.10:3000"]
TRUSTED_HOSTS=["localhost","127.0.0.1","192.168.1.10"]
```

Opsi ini hanya cocok untuk demo di jaringan WiFi yang sama, bukan untuk kerja jarak jauh.

### Opsi C: deploy backend staging

Untuk kerja jarak jauh, lebih rapi kalau backend dan database dideploy ke hosting seperti Render/Railway/Fly.io atau layanan sejenis. Setelah backend punya URL publik, setiap frontend lokal cukup memakai:

```env
NEXT_PUBLIC_API_URL=https://url-backend-staging-kalian
```

Ini lebih stabil daripada memaksa teman mengakses localhost laptop tertentu.
