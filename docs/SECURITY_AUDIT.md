# Laporan Audit Keamanan (Security Assessment) - AssistHantu

- **Tanggal Audit:** 2026-12-20
- **Cakupan:** Backend FastAPI (`backend/app`), Frontend React/PWA (`frontend/src`), Konfigurasi Nginx (`nginx/`), Docker (`docker-compose.yml`, `Dockerfile`), dan CI/CD (`.github/workflows/ci-cd.yml`, `deploy.sh`)
- **Metodologi:** Static Application Security Testing (SAST) manual berbasis tinjauan kode sumber dan konfigurasi (OWASP Top 10 / OWASP API Security Top 10)
- **Status:** Seluruh 17 temuan (Fase 1, Fase 2, dan Fase 3) telah diperbaiki dan diverifikasi pada 2026-12-20.

---

## Ringkasan Eksekutif

Secara fondasi, AssistHantu sudah memiliki beberapa praktik keamanan yang baik (ORM SQLAlchemy terparameterisasi tanpa raw SQL injection, hashing `bcrypt`, binding port Docker ke `127.0.0.1`, serta nihil penggunaan `dangerouslySetInnerHTML`/`eval`).

Namun, audit menemukan **17 celah dan area pengerasan keamanan** yang penting untuk segera diperbaiki, terutama jika aplikasi dijalankan secara **multi-user** atau dapat diakses dari jaringan luar:

| Tingkat Keparahan | Jumlah | Fokus Utama |
|---|---:|---|
| **CRITICAL** | 3 | Cross-tenant IDOR (manipulasi & kebocoran saldo dompet akun lain), SSRF ke jaringan internal |
| **HIGH** | 6 | File `/uploads` publik tanpa auth, Firebase fail-open & tanpa cek `email_verified`, tanpa rate limit login/PIN, secret default lemah, peracunan kurs global `usd_idr_rate`, potensi Stored XSS lewat URL |
| **MEDIUM** | 5 | JWT 30 hari tanpa revocation di `localStorage`, API key Gemini di query string/log, validasi simbol/ZIP bomb Excel, minus security headers Nginx & `/docs` terbuka, container berjalan sebagai `root` |
| **LOW / HARDENING** | 3 | Dependensi `python-jose`/`passlib`, validasi same-origin di Service Worker, pengecualian file kredensial JSON di `.dockerignore` |

---

## Daftar Temuan Lengkap

### CRITICAL

#### [SEC-01] Cross-Tenant IDOR (BOLA) pada Update Transaksi Memungkinkan Manipulasi Saldo Dompet Akun Lain
- **Kategori:** OWASP API1:2023 (Broken Object Level Authorization)
- **Lokasi:** `backend/app/services/money_core.py` (baris 120-145)
- **Temuan:**
  Fungsi `update_transaction()` memverifikasi kepemilikan baris `Transaction`, tetapi kemudian menerapkan semua field dari payload (`setattr(tx, field, value)`) **tanpa memverifikasi** apakah `wallet_id`, `target_wallet_id`, dan `category_id` yang baru benar-benar milik `user_id` yang sedang login.
- **Dampak:**
  Pengguna terautentikasi dapat mengubah `wallet_id` atau `target_wallet_id` pada transaksinya agar menunjuk ke ID dompet milik pengguna lain. Karena trigger PostgreSQL otomatis menghitung ulang saldo dompet saat transaksi diubah, saldo dompet akun lain dapat dikurangi atau dimodifikasi lintas akun.
- **Rekomendasi Perbaikan:**
  1. Validasi kepemilikan `wallet_id`, `target_wallet_id`, dan `category_id` dengan filter `.where(Model.user_id == user_id)` pada `update_transaction()`, sama seperti yang sudah dilakukan di `create_transaction()`.
  2. Terapkan allowlist field eksplisit saat mengupdate objek ORM dan tambahkan tes regresi multi-user pada `PATCH /api/v1/transactions/{tx_id}`.

---

#### [SEC-02] Cross-Tenant IDOR (BOLA) pada Langganan Membocorkan Saldo & Mendebit Dompet Akun Lain
- **Kategori:** OWASP API1:2023 (Broken Object Level Authorization)
- **Lokasi:**
  - `backend/app/routers/money_advanced.py` (baris 92-120)
  - `backend/app/jobs/scheduler.py` (baris 194-255)
- **Temuan:**
  1. `create_subscription()` dan `update_subscription()` menyimpan `wallet_id` dan `category_id` langsung dari request tanpa memeriksa apakah dompet/kategori tersebut milik `current_user.id`.
  2. Saat cron `job_process_subscriptions()` berjalan, kode memanggil `wallet = db.get(Wallet, sub.wallet_id)` tanpa mencocokkan `wallet.user_id == sub.user_id`.
- **Dampak:**
  - **Kebocoran data finansial lintas akun:** Notifikasi push pengingat H-5 akan mengirimkan `wallet.name` dan `wallet.balance` milik pengguna lain.
  - **Pengurangan saldo dompet korban:** Jika `auto_record_expense=True`, scheduler akan menyisipkan `Transaction` pengeluaran pada `wallet_id` milik akun lain saat tanggal jatuh tempo tiba.
- **Rekomendasi Perbaikan:**
  1. Wajib validasi kepemilikan `wallet_id` dan `category_id` terhadap `current_user.id` di `POST /api/v1/subscriptions` dan `PATCH /api/v1/subscriptions/{sub_id}`.
  2. Sebagai *defense-in-depth*, tambahkan pemeriksaan `wallet.user_id == sub.user_id` di dalam `job_process_subscriptions()` sebelum membaca saldo atau membuat transaksi auto-debit.

---

#### [SEC-03] Server-Side Request Forgery (SSRF) pada Sinkronisasi Yahoo Calendar & Langganan Web Push
- **Kategori:** OWASP A10:2021 / API7:2023 (Server-Side Request Forgery)
- **Lokasi:**
  - `backend/app/services/yahoo_cal.py` (baris 77-105)
  - `backend/app/routers/push_settings.py` (baris 55-62, 85-105, 250-275)
  - `backend/app/services/push.py` (baris 55-64)
- **Temuan:**
  1. Endpoint `PUT /api/v1/settings` menerima field `yahoo_calendar.ics_url` bertipe dictionary bebas tanpa validasi URL. Saat `POST /api/v1/calendar/sync-yahoo` dipanggil, server melakukan `httpx.AsyncClient().get(ics_url)` ke URL tersebut dan mengembalikan detail error mentah (`{exc}`).
  2. Endpoint `POST /api/v1/push/subscribe` menyimpan `endpoint` arbitrer dari klien tanpa validasi skema maupun IP tujuan, yang kemudian dikirimi HTTP POST oleh `pywebpush`.
- **Dampak:**
  Pengguna terautentikasi dapat memaksa backend mengakses layanan internal di jaringan lokal, container Docker, host Tailscale, atau endpoint metadata cloud (`127.0.0.0/8`, `10.0.0.0/8`, `169.254.169.254`), serta memetakan port/layanan internal melalui pesan error yang dikembalikan.
- **Rekomendasi Perbaikan:**
  1. Buat validator URL anti-SSRF terpusat: hanya izinkan skema `https://`, resolve hostname ke IP dan tolak semua alamat private/loopback/link-local/multicast/reserved menggunakan modul `ipaddress`, serta nonaktifkan `follow_redirects` (atau validasi ulang setiap hop redirect).
  2. Terapkan allowlist domain (mis. domain kalender resmi untuk ICS, serta host layanan Web Push resmi seperti `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `web.push.apple.com`, `wns2-*.notify.windows.com`).
  3. Ganti pesan error mentah `{exc}` pada respons API dengan pesan generik sambil mencatat detail error hanya di log server.

---

### HIGH

#### [SEC-04] Eksposur Publik File Upload (`/uploads`) Tanpa Autentikasi & Validasi MIME Hanya dari Header
- **Kategori:** OWASP A01:2021 (Broken Access Control) & A04:2021 (Insecure Design)
- **Lokasi:**
  - `backend/app/main.py` (baris 66-68)
  - `nginx/docker-nginx.conf` (baris 33-37)
  - `backend/app/services/money_advanced.py` (baris 372-386)
  - `backend/app/services/career_ocr.py` (baris 22-45)
- **Temuan:**
  1. Direktori `uploads` dipasang sebagai static files publik di `/uploads` tanpa autentikasi JWT maupun verifikasi kepemilikan user. Semua foto struk belanja (yang sering memuat nama toko, lokasi, empat digit kartu, nama pelanggan) dan screenshot lamaran kerja dapat diakses siapa saja yang mengetahui URL-nya.
  2. Validasi file upload hanya mengecek `file.content_type` (header yang dikendalikan klien) tanpa memverifikasi magic bytes atau integritas gambar sebelum menulis file ke disk.
  3. `raw = await file.read()` memuat seluruh isi file ke RAM terlebih dahulu sebelum mengecek batas `10 MB`, sehingga rentan kehabisan memori (DoS) jika menerima unggahan besar di luar batas Nginx.
- **Rekomendasi Perbaikan:**
  1. Hapus `app.mount("/uploads", ...)` dan proxy `/uploads/` publik di Nginx; ganti dengan endpoint terautentikasi `GET /api/v1/uploads/{filename}` yang memverifikasi bahwa file dimiliki oleh `current_user.id` (misalnya dengan menyimpan tabel metadata file atau prefix direktori `uploads/{user_id}/`) serta menyetel header `X-Content-Type-Options: nosniff` dan `Content-Disposition: inline`.
  2. Validasi unggahan menggunakan `PIL.Image.open()` + `verify()`, lalu lakukan re-encode ulang ke JPEG/PNG bersih untuk membuang metadata EXIF/GPS dan payload non-gambar.
  3. Baca upload secara chunked dengan batas hard limit sebelum mengalokasikan seluruh payload ke memori.

---

#### [SEC-05] Autentikasi Firebase Fail-Open Saat `ALLOWED_EMAILS` Kosong & Tanpa Pemeriksaan `email_verified`
- **Kategori:** OWASP A07:2021 (Identification and Authentication Failures)
- **Lokasi:**
  - `backend/app/routers/auth.py` (baris 92-155)
  - `backend/app/core/config.py` (baris 33-42)
- **Temuan:**
  1. Pada `login_with_firebase()`, kondisi `if allowed and email not in allowed:` bersifat **fail-open**: jika variabel lingkungan `ALLOWED_EMAILS` dibiarkan kosong (nilai default), siapa pun yang memiliki akun Google dapat langsung mendaftar dan membuat akun di server privat ini.
  2. Kode tidak memeriksa klaim `decoded.get("email_verified") is True`, sementara pencocokan akun menggunakan `(User.firebase_uid == uid) | (User.email == email)`. Jika provider email/password tanpa verifikasi aktif di proyek Firebase yang sama, email yang belum terverifikasi berpotensi tertaut ke akun yang sudah ada.
  3. Error verifikasi token mengembalikan pesan exception mentah (`{exc}`) langsung ke klien.
- **Rekomendasi Perbaikan:**
  1. Ubah default menjadi **fail-closed**: tolak registrasi akun baru apabila `ALLOWED_EMAILS` kosong, kecuali administrator secara eksplisit menyetel `ALLOW_OPEN_REGISTRATION=true`.
  2. Wajibkan `decoded.get("email_verified") is True` sebelum membuat atau menautkan akun berdasarkan `email`.
  3. Kembalikan pesan error generik (`"Token Google / Firebase tidak valid"`) ke klien.

---

#### [SEC-06] Ketiadaan Rate Limiting Login/PIN & Bypass Verifikasi Saat Mengubah/Menghapus PIN Akun Google
- **Kategori:** OWASP A07:2021 / API4:2023 (Lack of Rate Limiting & Broken Authentication)
- **Lokasi:**
  - `backend/app/routers/auth.py` (baris 69-88, 173-221)
  - `frontend/src/components/PinLockModal.tsx` (baris 9-19)
- **Temuan:**
  1. Endpoint `/api/v1/auth/login` dan `/api/v1/auth/verify-pin` tidak memiliki rate limit atau lockout. PIN 4 digit hanya memiliki 10.000 kemungkinan kombinasi sehingga mudah ditebak lewat permintaan otomatis.
  2. Pada `POST /api/v1/auth/pin`, pemeriksaan password hanya berjalan jika `current_user.password_hash is not None`. Untuk pengguna login Google (`password_hash is None`), siapa pun yang memegang sesi browser/JWT aktif dapat langsung menghapus atau mengganti PIN tanpa memasukkan PIN lama ataupun re-autentikasi.
  3. `PinLockModal` hanya berfungsi sebagai overlay di sisi klien (`uiStore.pinLocked`), sementara JWT asli tetap berada di `localStorage` dan seluruh endpoint API tetap dapat diakses langsung meski status UI terkunci.
- **Rekomendasi Perbaikan:**
  1. Terapkan rate limiting di FastAPI (mis. `slowapi`) dan/atau Nginx (`limit_req_zone`) pada `/api/v1/auth/*` (mis. maks 5 percobaan/menit per IP + lockout sementara per akun setelah 5 kegagalan PIN berturut-turut).
  2. Untuk mengubah/menonaktifkan PIN saat PIN sudah aktif (khususnya bagi pengguna Google), wajibkan pengiriman `current_pin` yang valid atau token Firebase baru (`auth_time` < 5 menit).
  3. Jika PIN dimaksudkan sebagai pengaman sejati (bukan sekadar privacy screen), terbitkan token khusus yang memerlukan verifikasi PIN di sisi server atau bersihkan token penuh saat layar dikunci.

---

#### [SEC-07] Kredensial & Secret Default Lemah di Kode Sumber (`config.py`, `seed.py`, `docker-compose.yml`)
- **Kategori:** OWASP A05:2021 (Security Misconfiguration)
- **Lokasi:**
  - `backend/app/core/config.py` (baris 13-18)
  - `backend/app/core/seed.py` (baris 40-50)
  - `docker-compose.yml` (baris 8)
- **Temuan:**
  Konfigurasi memiliki fallback secret lemah yang diketahui publik:
  - `JWT_SECRET_KEY = "dev-secret-change-in-production"`
  - `ADMIN_PASSWORD = "changeme123"`
  - `POSTGRES_PASSWORD = "changeme_db"`
  Jika file `.env` tidak terbaca atau lupa diisi saat deploy baru, `seed_initial_data()` langsung membuat user `owner` dengan password `changeme123` dan JWT ditandatangani dengan kunci default dari repository.
- **Rekomendasi Perbaikan:**
  1. Tambahkan validasi saat startup backend: tolak menjalankan server (kecuali `ENV=development` atau `pytest`) jika `JWT_SECRET_KEY` masih default atau kurang dari 32 karakter acak, atau jika `ADMIN_PASSWORD == "changeme123"`.
  2. Di `docker-compose.yml`, gunakan sintaks wajib `${POSTGRES_PASSWORD:?POSTGRES_PASSWORD harus diisi di .env}` agar container database tidak pernah menyala dengan password default.

---

#### [SEC-08] Cross-Tenant Data Poisoning pada Kurs Global `usd_idr_rate` & Pengambilalihan Push Endpoint
- **Kategori:** OWASP API1:2023 / API3:2023 (Broken Object & Property Level Authorization)
- **Lokasi:**
  - `backend/app/services/stocks.py` (baris 24-35)
  - `backend/app/routers/push_settings.py` (baris 55-62, 85-105, 250-275)
- **Temuan:**
  1. `get_usd_idr_rate()` mengambil baris `AppSetting` dengan `key == "usd_idr_rate"` terbaru **tanpa filter `user_id`**, sementara `PUT /api/v1/settings` mengizinkan user mana pun menulis `usd_idr_rate`. Satu pengguna dapat menyetel kurs palsu yang langsung memengaruhi perhitungan portofolio USD milik semua pengguna lain.
  2. `POST /api/v1/push/subscribe` melakukan `on_conflict_do_update(index_elements=["endpoint"], set_={"user_id": current_user.id, ...})` yang memungkinkan pengalihan kepemilikan subscription lintas user apabila endpoint diketahui.
- **Rekomendasi Perbaikan:**
  1. Hapus `usd_idr_rate` dari `SettingsUpdateRequest` (jadikan hanya diperbarui oleh background job backend) atau pisahkan penyimpanan kurs global dari pengaturan per-user.
  2. Pada `push_subscriptions`, jadikan unique key berbasis `(user_id, endpoint)` atau tolak pembaruan jika `endpoint` sudah terdaftar atas nama `user_id` berbeda.

---

#### [SEC-09] Potensi Stored XSS melalui Skema URL Tidak Tervalidasi (`job_url`, `receipt_image_url`)
- **Kategori:** OWASP A03:2021 (Injection / Cross-Site Scripting)
- **Lokasi:**
  - `backend/app/schemas/career.py` (baris 32, 54)
  - `backend/app/services/career_import.py` (baris 180-187)
  - `backend/app/schemas/money_core.py` (baris 70)
  - `frontend/src/features/workspace/components/CareerTrackerTab.tsx` (baris 486)
  - `frontend/src/features/money/components/TransactionsTab.tsx` (baris 289)
- **Temuan:**
  `JobApplicationCreate`, `JobApplicationUpdate`, parser hyperlink Excel (`career_import.py`), serta `TransactionCreate.receipt_image_url` menerima string URL bebas tanpa validasi protokol. Di frontend, nilai tersebut langsung dipasang ke `<a href={app.job_url}>` dan `<a href={viewingReceipt.tx.receipt_image_url}>`. Jika file Excel dari sumber eksternal memuat hyperlink dengan skema berbahaya (seperti `javascript:`), klik pada tautan tersebut dapat menjalankan skrip di origin aplikasi dan mencuri token JWT dari `localStorage`.
- **Rekomendasi Perbaikan:**
  1. Di backend, tambahkan validator Pydantic dan sanitizer di `career_import.py` agar `job_url` hanya menerima skema `http://` atau `https://`, sedangkan `receipt_image_url` dan `screenshot_url` hanya menerima path lokal `/uploads/` yang aman (tanpa `..` atau protokol eksternal).
  2. Di frontend, buat utilitas `safeHref(url)` yang memverifikasi skema `http:`/`https:` (atau path relatif `/uploads/`) sebelum mengisi atribut `href` serta selalu tambahkan `rel="noopener noreferrer"`.

---

### MEDIUM

#### [SEC-10] JWT Berumur Sangat Panjang (30 Hari), Tanpa Revocation Server-Side, & Disimpan di `localStorage`
- **Kategori:** OWASP A07:2021 (Session Management)
- **Lokasi:**
  - `backend/app/core/config.py` (baris 16)
  - `backend/app/core/security.py` (baris 32-38)
  - `frontend/src/stores/authStore.ts` (baris 26-61)
- **Temuan:**
  Access token JWT berlaku 30 hari penuh (`JWT_EXPIRE_MINUTES = 43200`), disimpan di `localStorage` via Zustand `persist`, dan tidak ada mekanisme revocation di server. Menekan "Keluar dari Akun" hanya menghapus token di browser; salinan token yang bocor tetap berlaku sampai 30 hari.
- **Rekomendasi Perbaikan:**
  1. Perpendek masa berlaku access token (mis. 15-60 menit) dan gunakan refresh token rotasi dalam cookie `HttpOnly; Secure; SameSite=Lax`.
  2. Minimal, tambahkan kolom `token_version` (integer) pada tabel `users`, masukkan ke payload JWT, dan naikkan nilainya saat logout/ganti password/reset sesi agar token lama langsung tidak berlaku.

---

#### [SEC-11] Kebocoran `AI_VISION_API_KEY` melalui Query String URL & Log Warning
- **Kategori:** OWASP A09:2021 (Security Logging and Monitoring Failures) & Exposure of Sensitive Information
- **Lokasi:** `backend/app/services/local_ocr.py` (baris 157, 174, 214)
- **Temuan:**
  Permintaan ke Gemini API mengirim API key melalui URL query parameter (`?key={settings.AI_VISION_API_KEY}`). Saat terjadi error HTTP, `httpx.HTTPStatusError` menyertakan URL lengkap (beserta `?key=...`) yang kemudian langsung dicatat ke log oleh `logger.warning("Gemini Vision (%s) gagal: %s", model_name, exc)`.
- **Rekomendasi Perbaikan:**
  1. Kirim Gemini API key melalui header HTTP `x-goog-api-key` (didukung resmi oleh Google Generative Language API) dan hapus parameter `?key=` dari URL.
  2. Catat hanya kode status HTTP dan pesan singkat di log tanpa mencetak objek exception URL mentah.

---

#### [SEC-12] Manipulasi Path URL Yahoo Finance (`symbol`) & Risiko Resource Exhaustion / ZIP Bomb pada Import Excel
- **Kategori:** OWASP API4:2023 (Unrestricted Resource Consumption) & Input Validation
- **Lokasi:**
  - `backend/app/services/stocks.py` (baris 12, 65, 195)
  - `backend/app/schemas/stocks.py` (baris 8, 104)
  - `backend/app/services/career_import.py` (baris 72-97)
- **Temuan:**
  1. Parameter `symbol` pada endpoint saham disisipkan langsung ke `YAHOO_CHART_URL.format(symbol=symbol)` tanpa regex allowlist karakter maupun URL-encoding (`quote`), sehingga karakter seperti `/`, `?`, `#`, atau `..` dapat memanipulasi path/query permintaan ke Yahoo Finance.
  2. `import_career_excel()` memuat seluruh file ke memori sebelum memeriksa batas 15 MB dan memanggil `openpyxl.load_workbook(BytesIO(raw), data_only=True)` tanpa memeriksa total ukuran hasil dekompresi ZIP (rentan ZIP bomb) dan tanpa batas jumlah sheet/baris.
- **Rekomendasi Perbaikan:**
  1. Validasi `symbol` dengan pola ketat `^[A-Z0-9^.=_-]{1,20}$` di schema Pydantic dan endpoint path, serta gunakan `urllib.parse.quote(symbol, safe="")`.
  2. Sebelum memanggil `openpyxl`, periksa `zipfile.ZipFile` untuk memastikan total `file_size` terdekompresi berada di bawah batas aman (mis. 50 MB), gunakan mode `read_only=True`, dan batasi maksimum baris per impor (mis. 2.000 baris).

---

#### [SEC-13] Ketiadaan Security Headers di Nginx, CORS Terlalu Longgar, dan `/docs` Terbuka di Produksi
- **Kategori:** OWASP A05:2021 (Security Misconfiguration)
- **Lokasi:**
  - `nginx/docker-nginx.conf`
  - `nginx/assist-hantu.conf`
  - `backend/app/main.py` (baris 42-54)
- **Temuan:**
  1. Konfigurasi Nginx tidak mengirim header pengaman dasar (`Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`).
  2. `CORSMiddleware` memakai `allow_methods=["*"]` dan `allow_headers=["*"]` bersama `allow_credentials=True`.
  3. Swagger UI (`/docs`), ReDoc (`/redoc`), dan skema `/openapi.json` aktif permanen di produksi, mempermudah enumerasi seluruh endpoint API.
- **Rekomendasi Perbaikan:**
  1. Tambahkan header keamanan standar pada blok `server` di `nginx/docker-nginx.conf` dan `nginx/assist-hantu.conf`.
  2. Batasi `allow_methods` (`["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]`) dan `allow_headers` (`["Authorization", "Content-Type"]`).
  3. Kontrol eksposur dokumentasi API lewat variabel env `ENABLE_API_DOCS` (default `false` di produksi).

---

#### [SEC-14] Container Backend Berjalan sebagai `root` & CI/CD Self-Hosted Belum Memiliki Guard Keamanan
- **Kategori:** Infrastructure & Supply Chain Security
- **Lokasi:**
  - `backend/Dockerfile` (baris 1-25)
  - `.github/workflows/ci-cd.yml` (baris 1-47)
- **Temuan:**
  1. `backend/Dockerfile` tidak membuat atau beralih ke `USER` non-root, sehingga aplikasi Python (termasuk pemrosesan gambar OCR, Pillow, dan Excel) berjalan dengan hak `root` di dalam container.
  2. Workflow GitHub Actions belum menetapkan `permissions:` minimal, memakai tag versi bergerak (`@v4`/`@v5`) alih-alih commit SHA, serta belum menjalankan audit kerentanan dependensi (`pip-audit`, `npm audit`).
- **Rekomendasi Perbaikan:**
  1. Tambahkan user non-root (mis. `appuser`) pada `backend/Dockerfile`, pastikan kepemilikan `/app/uploads`, dan pertimbangkan `cap_drop: [ALL]` serta `security_opt: [no-new-privileges:true]` di `docker-compose.yml`.
  2. Tambahkan `permissions: { contents: read }` di `.github/workflows/ci-cd.yml`, pin action ke full commit SHA, dan tambahkan langkah `npm audit --omit=dev` serta `pip-audit`.

---

### LOW / HARDENING

#### [SEC-15] Dependensi Kriptografi Usang / Tidak Terpakai (`python-jose`, `passlib`)
- **Lokasi:** `backend/requirements.txt` (baris 8-9)
- **Temuan:**
  `python-jose==3.3.0` sudah lama tidak mendapat pemeliharaan aktif dan memiliki riwayat kerentanan pada beberapa fitur JOSE, sedangkan `passlib==1.7.4` masih terpasang padahal kode sudah menggunakan `bcrypt` secara langsung.
- **Rekomendasi Perbaikan:**
  Migrasi ke `PyJWT` (`pyjwt[crypto]`) untuk pembuatan/verifikasi JWT dan hapus `passlib` dari `requirements.txt`.

---

#### [SEC-16] Validasi Target Navigasi Same-Origin di Service Worker (`notificationclick`)
- **Lokasi:** `frontend/src/sw.ts` (baris 52-78)
- **Temuan:**
  Listener `notificationclick` menavigasi atau membuka `targetUrl` langsung dari payload push tanpa memastikan URL tersebut berasal dari origin yang sama (`self.location.origin`).
- **Rekomendasi Perbaikan:**
  Parse `new URL(targetUrl, self.location.origin)` dan pastikan `parsed.origin === self.location.origin` sebelum memanggil `client.navigate()` atau `self.clients.openWindow()`; fallback ke `'/'` jika tidak cocok.

---

#### [SEC-17] Perlindungan File Kredensial JSON di `.dockerignore`
- **Lokasi:** `backend/.dockerignore`
- **Temuan:**
  `.env` dan `.env.*` sudah dikecualikan dengan benar di Git maupun `.dockerignore`. Namun, pola file kunci service account Firebase (seperti `*firebase*.json`, `service-account*.json`, `credentials*.json`) belum dikecualikan di `backend/.dockerignore`, sehingga jika suatu saat diletakkan di direktori `backend/`, file tersebut bisa ikut masuk ke layer image Docker via `COPY . .`.
- **Rekomendasi Perbaikan:**
  Tambahkan pola `*.pem`, `*.key`, `*firebase*.json`, dan `*service-account*.json` ke `backend/.dockerignore` (dan mount kredensial hanya lewat volume read-only saat runtime jika dibutuhkan).

---

## Rencana Prioritas Perbaikan (Action Checklist)

### Fase 1 - Segera (Critical & High Impact)
- [x] **SEC-01**: Validasi kepemilikan `wallet_id`, `target_wallet_id`, `category_id` di `update_transaction()` (`backend/app/services/money_core.py`).
- [x] **SEC-02**: Validasi kepemilikan `wallet_id`, `category_id` di `create_subscription()` / `update_subscription()` (`backend/app/routers/money_advanced.py`) + guard `user_id` di `job_process_subscriptions()` (`backend/app/jobs/scheduler.py`).
- [x] **SEC-03**: Validator URL anti-SSRF terpusat (`backend/app/core/url_safety.py`) diterapkan di `yahoo_cal.py` dan `push_settings.py` + pesan error disanitasi.
- [x] **SEC-04**: `/uploads` publik dihapus dan diganti endpoint terautentikasi `GET /api/v1/uploads/{file_path}` (`backend/app/routers/uploads.py`) + sanitasi/re-encode gambar via Pillow + preview blob terautentikasi di `TransactionsTab.tsx`.
- [x] **SEC-05**: `ALLOWED_EMAILS` diubah ke fail-closed untuk pendaftaran baru (`ALLOW_OPEN_REGISTRATION=false`) + wajib `email_verified=True` (`backend/app/routers/auth.py`).
- [x] **SEC-07**: Guard startup di `backend/app/main.py` & `backend/app/core/seed.py` memblokir `JWT_SECRET_KEY`/`ADMIN_PASSWORD` lemah di mode `APP_ENV=production`.

### Fase 2 - Jangka Pendek (High & Medium)
- [x] **SEC-06**: Sliding-window rate limiting (`backend/app/core/rate_limit.py`) pada `/api/v1/auth/login`, `/firebase`, `/verify-pin`, `/pin` + wajib `current_pin` untuk ubah/hapus PIN akun Google (`auth.py` & `SettingsPage.tsx`).
- [x] **SEC-08**: `usd_idr_rate` dihapus dari `SettingsUpdateRequest` & `POST /api/v1/push/subscribe` menolak overwrite endpoint milik akun lain (`push_settings.py`).
- [x] **SEC-09**: Validasi protokol URL (`http`/`https` & `/uploads/`) di backend (`schemas/career.py`, `career_import.py`, `schemas/money_core.py`) dan frontend `safeExternalHref()` (`frontend/src/lib/urlSafety.ts`).
- [x] **SEC-11**: API key Gemini dipindah ke header `x-goog-api-key` dan log warning disanitasi (`backend/app/services/local_ocr.py`).
- [x] **SEC-12**: Validasi regex `STOCK_SYMBOL_RE` + `urllib.parse.quote` pada simbol saham (`stocks.py`) serta proteksi ZIP bomb (`zipfile` uncompressed <= 50 MB, max 200 entries, max 5000 baris) di `career_import.py`.

### Fase 3 - Hardening Berkelanjutan
- [x] **SEC-10**: Default umur JWT dipersingkat menjadi 7 hari (`10080` menit) + kolom `users.token_version` (`0007_user_token_version.py`) dan endpoint `POST /api/v1/auth/logout` untuk pencabutan token di server.
- [x] **SEC-13**: Security headers (CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, `server_tokens off`) di Nginx, CORS diperketat, dan `/docs` otomatis mati di `APP_ENV=production`.
- [x] **SEC-14**: Container backend memakai non-root user `appuser` (`backend/Dockerfile`), `no-new-privileges:true` di `docker-compose.yml`, serta `permissions: contents: read` + `npm audit` di CI/CD.
- [x] **SEC-15, SEC-16, SEC-17**: Migrasi `python-jose` -> `PyJWT` & hapus `passlib`, validasi same-origin `toSafeSameOriginUrl()` di `frontend/src/sw.ts`, dan pengecualian file kunci/kredensial di `backend/.dockerignore`.
