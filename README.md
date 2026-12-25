# Tracking Pengeluaran Makan (3 Orang)

Website ringan dan mobile-first untuk mencatat pengeluaran makan harian 3 orang dengan pembagian fleksibel, daftar menu (*Set Price*), dan rekap keseluruhan.

## Tech Stack

- **Frontend:** HTML, Tailwind CSS (Play CDN), JavaScript biasa (tanpa framework)
- **Backend:** Vercel Serverless Functions (JavaScript)
- **Database:** PostgreSQL (Neon / lokal)
- **Hosting:** GitHub + Vercel

## Fitur Utama

- **Tracking harian:** Pilih tanggal (default hari ini zona waktu `Asia/Jakarta`), 4 kategori (*Sarapan*, *Makan Siang*, *Makan Malam*, *Cemilan*), tambah/edit/hapus (dengan konfirmasi), subtotal per kategori, total harian, dan total per orang.
- **Pembagian fleksibel per item:**
  - **Sendiri:** Dibebankan ke 1 orang.
  - **Bertiga:** Dibagi rata ke 3 orang (sisa rupiah dibebankan ke peserta pertama sehingga jumlah selalu tepat).
  - **Fleksibel:** Pilih siapa saja yang ikut, lalu bagi rata atau isi nominal custom (wajib sama dengan total item).
  - Nama ketiga orang bisa diubah langsung di UI.
- **Set Price (Daftar Menu):** Tambah, edit, dan aktif/nonaktifkan menu (nama, harga, kategori opsional, warung opsional). Autocomplete saat input otomatis mengisi harga, harga tetap bisa diubah untuk transaksi itu saja, dan menu baru bisa disimpan lewat 1 centang. Perubahan harga menu **tidak mengubah riwayat transaksi**.
- **Rekap keseluruhan:** Total seluruh pengeluaran, total per orang, total per kategori, dan daftar total per hari (bisa diketuk untuk membuka tanggal tersebut).
- **Fitur tambahan:** Tombol **Salin dari kemarin**, chip **Sering Dipesan / Cepat Tambah**, dan **Mode Gelap**.
- **Keamanan & Akses:**
  - Tanpa login, semua orang hanya bisa **melihat** data (endpoint API pengubah data membalas `401 Unauthorized`).
  - Login cukup satu password (disimpan di environment variable `APP_PASSWORD`, dicek di server dengan `timingSafeEqual`).
  - Cookie sesi `HttpOnly`, `SameSite=Lax`, bertanda tangan HMAC-SHA256.
  - Pembatasan percobaan login salah (maks. 5 kali, dikunci 15 menit per IP di tabel `login_attempts`).

## Struktur Folder

```text
├── api/
│   ├── _lib/
│   │   ├── auth.js              # Session cookie, verifikasi password, rate limiting
│   │   ├── db.js                # Koneksi PostgreSQL (Neon / lokal)
│   │   ├── helpers.js           # Logika Rupiah, tanggal Jakarta, pembagian biaya, validasi
│   │   └── http.js              # Helper response JSON, parser body, client IP
│   ├── auth/
│   │   ├── login.js             # POST /api/auth/login
│   │   ├── logout.js            # POST /api/auth/logout
│   │   └── status.js            # GET  /api/auth/status
│   ├── people/index.js          # GET, PUT /api/people
│   ├── menus/
│   │   ├── index.js             # GET, POST /api/menus
│   │   └── [id].js              # PUT, PATCH /api/menus/:id
│   ├── expenses/
│   │   ├── index.js             # GET, POST /api/expenses
│   │   ├── [id].js              # PUT, DELETE /api/expenses/:id
│   │   └── copy-yesterday.js    # POST /api/expenses/copy-yesterday
│   └── recap.js                 # GET /api/recap
├── db/
│   ├── schema.sql               # Skema tabel & index
│   └── seed.sql                 # Data contoh (Orang 1–3, menu, transaksi contoh)
├── public/
│   ├── index.html
│   ├── styles.css
│   ├── favicon.svg
│   └── js/
│       ├── format.js
│       ├── api.js
│       └── app.js
├── tests/
│   └── helpers.test.js          # Unit test pembagian biaya & validasi
├── .env.example
├── package.json
└── vercel.json
```

## Menjalankan Unit Test

```bash
npm test
```

Tidak butuh dependency tambahan karena memakai modul bawaan `assert` Node.js.

## Menjalankan Secara Lokal

1. **Install dependency:**
   ```bash
   npm install
   ```
2. **Siapkan database PostgreSQL** (bisa Neon gratis atau PostgreSQL lokal), lalu jalankan:
   ```bash
   psql "$DATABASE_URL" -f db/schema.sql
   psql "$DATABASE_URL" -f db/seed.sql
   ```
   *(Di Neon, kamu juga bisa menyalin isi `db/schema.sql` lalu `db/seed.sql` ke **SQL Editor** di dashboard Neon.)*
3. **Salin file environment:**
   ```bash
   cp .env.example .env.local
   ```
   Isi nilai `DATABASE_URL`, `APP_PASSWORD` (mis. `1111`), dan `SESSION_SECRET`.
4. **Jalankan dengan Vercel CLI:**
   ```bash
   npm i -g vercel
   vercel dev
   ```
   Buka URL lokal yang ditampilkan (biasanya `http://localhost:3000`).

## Cara Deploy ke Vercel

1. Buat database gratis di [Neon](https://neon.tech).
2. Buka **SQL Editor** di Neon, jalankan isi `db/schema.sql`, lalu opsional `db/seed.sql`.
3. Salin **Connection String** PostgreSQL dari Neon (pooled atau direct).
4. Push folder project ini ke repository **GitHub**.
5. Buka [Vercel](https://vercel.com), pilih **Add New → Project**, lalu import repository tersebut.
6. Di **Environment Variables**, tambahkan:
   - `DATABASE_URL` → connection string dari Neon
   - `APP_PASSWORD` → password login (contoh: `1111`)
   - `SESSION_SECRET` → string acak panjang (minimal 32 karakter)
7. Klik **Deploy**. Setelah selesai, data langsung tersinkron di semua HP!
