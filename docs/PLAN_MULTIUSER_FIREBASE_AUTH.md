# PLAN_MULTIUSER_FIREBASE_AUTH — Rencana Multi-User & Login Google via Firebase Auth

> **Tujuan:** Mengubah AssistHantu dari aplikasi *single-user* menjadi aplikasi **multi-user privat** agar bisa dibagikan ke teman-teman dengan pendaftaran super praktis (**Sign in with Google via Firebase Authentication**), dengan **isolasi data penuh per akun (`user_id`)** sehingga saldo, transaksi, catatan, siklus, dan lamaran kerja tiap orang tetap 100% terpisah dan aman.

---

## 1. Arsitektur Autentikasi (Firebase Auth + Backend JWT)

Menggunakan pola **Hybrid Verification** (paling aman & kompatibel dengan iOS PWA):

1. **Frontend (`firebase` Web SDK):**
   - Pengguna klik **"Masuk dengan Google"**.
   - Memanggil `signInWithPopup(auth, googleProvider)` di desktop/browser biasa, atau otomatis memakai `signInWithRedirect` saat berjalan di mode **iOS PWA Standalone** (Safari standalone terkadang memblokir popup).
   - Firebase mengembalikan **Firebase ID Token** (`user.getIdToken()`).
2. **Backend (`firebase-admin` SDK):**
   - Frontend mengirim `POST /api/v1/auth/firebase` dengan body `{ "id_token": "<firebase_id_token>" }`.
   - Backend memverifikasi token langsung ke Google melalui `firebase_admin.auth.verify_id_token(id_token)`.
   - **Opsional Access Control (`ALLOWED_EMAILS` di `.env`):**
     - Jika `ALLOWED_EMAILS` kosong → siapa saja dengan akun Google bisa mendaftar.
     - Jika diisi (mis. `aku@gmail.com,teman1@gmail.com,teman2@gmail.com`) → hanya email yang ada di daftar yang diizinkan masuk (mencegah orang asing memakai VPS pribadimu).
   - **Just-In-Time Provisioning (Daftar Otomatis):**
     - Jika `firebase_uid` / `email` belum ada di tabel `users` → buat user baru otomatis **dan** jalankan seed kategori default (`money_categories`) khusus untuk user baru tersebut.
   - Backend menerbitkan **JWT sesi aplikasi (`access_token`)** seperti sekarang agar seluruh endpoint, kunci PIN opsional, dan sesi 30 hari tetap bekerja cepat tanpa memanggil server Google di setiap API request.

---

## 2. Perubahan Skema Database (Migrasi Alembic `0003_multiuser_firebase`)

> **Keamanan Data Lama:** Saat migrasi berjalan, seluruh baris data yang sudah ada sebelumnya akan otomatis di-backfill ke `user_id = 1` (akun `owner`) sehingga data lokalmu tidak hilang.

### 2.1 Update Tabel `users`
- Tambah kolom:
  - `firebase_uid VARCHAR(128) UNIQUE`
  - `email VARCHAR(255) UNIQUE`
  - `display_name VARCHAR(150)`
  - `photo_url TEXT`
- Ubah `password_hash` menjadi **nullable** (user Google tidak butuh password lokal).

### 2.2 Isolasi Data Per User (`user_id`)
Tambahkan kolom `user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE` + index pada seluruh tabel milik pengguna:

| Modul | Tabel yang Ditambahkan `user_id` | Penyesuaian Constraint Unik |
| :--- | :--- | :--- |
| **System** | `push_subscriptions`, `app_settings` | `app_settings` PK menjadi `(user_id, key)` |
| **Money** | `wallets`, `money_categories`, `transactions`, `monthly_budgets`, `subscriptions`, `saving_goals`, `split_bills`, `debts`, `fixed_investments` | `money_categories`: `UNIQUE(user_id, name, type)`<br>`monthly_budgets`: `UNIQUE(user_id, category_id, month_year)` |
| **Stocks** | `stock_watchlist` | `UNIQUE(user_id, symbol)` *(Note: `stock_price_cache` tetap **global per symbol** tanpa `user_id` agar semua user berbagi cache harga pasar yang sama dan hemat kuota Yahoo Finance!)* |
| **Calendar** | `calendar_events`, `period_cycles` | `calendar_events`: `UNIQUE(user_id, external_uid)`<br>`period_cycles`: `UNIQUE(user_id, start_date)` |
| **Workspace** | `notes`, `ideas`, `job_applications` | Index per `user_id` |

---

## 3. Penyesuaian Backend (Isolasi Data & Notifikasi Per User)

1. **Ownership Guard di Semua Router & Service:**
   - Setiap query `GET`, `POST`, `PATCH`, `DELETE` wajib menyertakan `.where(Model.user_id == current_user.id)` dan memvalidasi relasi lintas tabel (mis. `wallet_id` pada transaksi atau `category_id` pada budget harus milik `current_user.id`).
   - Jika user mencoba mengakses/mengubah ID milik user lain → kembalikan `404 Not Found`.
2. **Web Push Terisolasi per User (`backend/app/services/push.py`):**
   - Ganti `send_push_to_all(db, ...)` menjadi **`send_push_to_user(db, user_id, ...)`** agar notifikasi tagihan langganan, price alert saham, siklus haid, dan follow-up career hanya terkirim ke perangkat milik user yang bersangkutan (tidak bocor ke HP teman!).
3. **Update 6 Cron Job APScheduler (`backend/app/jobs/scheduler.py`):**
   - `sync_stock_prices`: fetch harga sekali untuk semua simbol unik dari seluruh user, lalu evaluasi alert per baris `stock_watchlist` dan kirim push ke `item.user_id`.
   - `process_subscriptions`, `sync_yahoo_calendar`, `send_calendar_reminders`, `send_period_reminders`, `send_career_reminders`: seluruhnya di-loop per user (`user_id`) agar data & notifikasi terpisah penuh.

---

## 4. Penyesuaian Frontend (Google Sign-In & Profil)

1. **Firebase SDK (`frontend/src/lib/firebase.ts`):**
   - Inisialisasi Firebase App + `GoogleAuthProvider` membaca variabel `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.
2. **Upgrade `LoginPage.tsx`:**
   - Tombol primer **"Masuk dengan Google"** (lengkap dengan ikon Google & penanganan `getRedirectResult` untuk iOS PWA).
   - Opsi lipat (*collapsible*) *"Login Admin Lokal"* untuk tetap mendukung login username/password saat testing offline.
3. **Profil User (`authStore.ts` & `SettingsPage.tsx`):**
   - Simpan `displayName`, `email`, `photoUrl` dari Google dan tampilkan avatar + email user di halaman Settings.
   - Untuk user Google yang belum punya `password_hash`, pengaturan PIN Lock tidak meminta `current_password` (cukup verifikasi sesi aktif atau re-auth).

---

## 5. Yang Perlu Disiapkan di Firebase Console (Gratis — Spark Plan)

1. Buka https://console.firebase.google.com → buat project baru (mis. `assisthantu-auth`).
2. Masuk ke **Authentication → Sign-in method** → aktifkan **Google**.
3. Masuk ke **Authentication → Settings → Authorized domains** → tambahkan `localhost`, `127.0.0.1`, dan domain VPS kamu (mis. `myassistant.duckdns.org`).
4. **Untuk Frontend:** Project Settings → General → Add Web App → salin config ke `frontend/.env`:
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_APP_ID=...
   ```
5. **Untuk Backend:** Project Settings → Service Accounts → **Generate new private key** (file JSON) → simpan di `backend/firebase-service-account.json` (masuk `.gitignore`) dan atur di `backend/.env`:
   ```env
   FIREBASE_CREDENTIALS_PATH=./firebase-service-account.json
   ALLOWED_EMAILS=   # opsional: pisahkan dengan koma jika ingin dibatasi khusus teman tertentu
   ```

---

## 6. Rencana Fase Eksekusi

- **Phase M1 — Database & Models:** Update ORM models (`user_id` & kolom Firebase pada `users`) + migrasi Alembic `0003_multiuser_firebase.py` (termasuk backfill data lama ke `user_id = 1`).
- **Phase M2 — Firebase Auth Backend:** Pasang `firebase-admin`, buat `POST /api/v1/auth/firebase`, dukungan `ALLOWED_EMAILS`, auto-seed kategori untuk user baru, dan penyesuaian endpoint PIN untuk user Google.
- **Phase M3 — Multi-User Isolation & Scheduler:** Tambahkan filter `user_id` di seluruh router/service/dashboard, ubah Web Push ke per-user, update 6 cron job APScheduler, dan tulis pytest **isolasi antar-user** (User A tidak bisa melihat/edit/hapus data User B).
- **Phase M4 — Frontend Google Sign-In:** Pasang `firebase` SDK, update `LoginPage.tsx`, `authStore.ts`, `SettingsPage.tsx`, serta update `docs/ARCHITECTURE.md` & `docs/API_AND_INTEGRATIONS.md`.

### Verification Gate
- `alembic upgrade head` bersih tanpa kehilangan data `owner`.
- `pytest -v` seluruh suite + test baru **Multi-User Isolation** & **Firebase Auth mock** lulus 100%.
- `npx tsc --noEmit && npm run build` lulus tanpa error.
