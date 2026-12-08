# Analisis & Solusi Error Login Google (`"Sesi berakhir, silakan login kembali."`)

## 1. Akar Masalah (Root Cause)
Saat menekan **Masuk dengan Google** dan memilih akun, muncul pesan `"Sesi berakhir, silakan login kembali."`. Dari pengecekan log backend dan kode frontend ditemukan **2 penyebab utama**:

1. **Backend (`POST /api/v1/auth/firebase` → `401 Unauthorized`)**:
   - `firebase-admin` (`fb_auth.verify_id_token`) membutuhkan file *Service Account JSON* atau *Google Application Default Credentials (ADC)*.
   - Karena `FIREBASE_CREDENTIALS_PATH` di `backend/.env` masih kosong, `firebase_admin` melempar `DefaultCredentialsError: Your default credentials were not found`, yang lalu ditangkap sebagai `401 Unauthorized`.
2. **Frontend (`frontend/src/api/client.ts`)**:
   - Interceptor HTTP `401` di `apiFetch` hanya mengecualikan `/auth/login` dan `/auth/verify-pin`, belum mengecualikan `/auth/firebase`.
   - Akibatnya setiap respons `401` dari `/auth/firebase` langsung ditimpa menjadi pesan `"Sesi berakhir, silakan login kembali."` sehingga pesan error asli dari backend tidak terlihat.

---

## 2. Solusi Permanen
1. **Verifikasi Token Publik Google tanpa Wajib Service Account JSON (`backend/app/routers/auth.py`)**:
   - Jika `FIREBASE_CREDENTIALS_PATH` diisi dan file JSON-nya ada → gunakan `firebase_admin.auth.verify_id_token`.
   - Jika `FIREBASE_CREDENTIALS_PATH` kosong tetapi `FIREBASE_PROJECT_ID` diisi (`assisthantu`) → gunakan `google.oauth2.id_token.verify_firebase_token(id_token, Request(), audience=FIREBASE_PROJECT_ID)`.
   - Metode ini tetap memverifikasi tanda tangan kriptografi RS256, `aud`, `iss`, dan `exp` secara resmi menggunakan sertifikat publik Google (`securetoken@system.gserviceaccount.com`) **tanpa perlu mengunduh file Service Account JSON**.
2. **Perbaiki Interceptor 401 di Frontend (`frontend/src/api/client.ts`)**:
   - Tambahkan pengecualian `!path.startsWith('/auth/firebase')` agar error dari endpoint login Google tampil sesuai pesan backend.

---

## 3. Verifikasi & Test
1. **Automated Test (`backend/tests/test_multiuser_and_holidays.py`)**:
   - `test_verify_firebase_token_uses_public_key_without_service_account`: memastikan `verify_firebase_id_token` memanggil `google.oauth2.id_token.verify_firebase_token` dengan `audience="assisthantu"` saat `FIREBASE_CREDENTIALS_PATH` kosong dan tidak memicu `DefaultCredentialsError`.
   - `test_firebase_login_allowlist_and_isolation`: memastikan login Google JIT membuat user baru, mem-seed kategori bawaan, memblokir email di luar `ALLOWED_EMAILS` (`403`), dan mengisolasi data antar user.
2. **Manual Test di Browser**:
   - Buka `http://127.0.0.1:5173/login`, klik **Masuk dengan Google**, pilih akun Google Anda → langsung masuk ke Dashboard dengan profil & email Google aktif di halaman **Settings**.
