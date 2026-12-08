# AI_RULES — Aturan Kerja Agen AI

> Dokumen ini menjawab: **BAGAIMANA** AI bekerja saat mengeksekusi `TASKS.md` sesuai `PRD.md`, `ARCHITECTURE.md`, `API_AND_INTEGRATIONS.md`, dan `UI_UX_PWA.md`.

---

## 1. Urutan Wajib Baca Konteks

Sebelum menulis atau mengubah kode apa pun, agen **wajib** membaca dokumen berikut secara berurutan (cukup baca bagian modul yang relevan jika konteks terbatas):
1. `docs/README.md` — peta cepat dokumen.
2. `docs/PRD.md` — fitur, alur bisnis, dan *acceptance criteria*.
3. `docs/ARCHITECTURE.md` — skema tabel PostgreSQL, trigger saldo, struktur folder, dan `.env`.
4. `docs/API_AND_INTEGRATIONS.md` — kontrak endpoint `/api/v1/*`, rumus algoritma, dan jadwal cron job.
5. `docs/UI_UX_PWA.md` — standar tampilan, design tokens, dan aturan iOS PWA.
6. `docs/TASKS.md` — mengecek phase dan checklist aktif yang harus dikerjakan.

---

## 2. Disiplin Eksekusi Fase & Definition of Done

- **Satu Phase, Satu Waktu:** Kerjakan tepat satu phase aktif di `docs/TASKS.md`. Jangan lompat ke phase berikutnya sebelum seluruh checklist phase aktif selesai, lulus **Verification Gate**, dan dicentang (`[ ]` -> `[x]`).
- **Scope Guard:** Jangan menambah fitur di luar `docs/PRD.md` tanpa persetujuan user.
- **Schema Guard:** Dilarang mengubah skema database tanpa memperbarui `docs/ARCHITECTURE.md` **dan** membuat file migrasi **Alembic** terlebih dahulu.
- **Ambiguity Protocol:** Jika ada detail kecil yang ambigu, ambil asumsi teknis paling masuk akal yang konsisten dengan arsitektur, catat singkat di bagian *"Asumsi Teknis"* pada laporan akhir turn, dan jangan berhenti bertanya kecuali benar-benar *blocking*.

### Verification Gate (Wajib sebelum mencentang phase selesai)
- **Backend berubah:**
  - Migrasi Alembic bersih (`alembic upgrade head` berhasil tanpa error).
  - Unit/integration test lulus (`pytest` exit code 0).
  - Tidak ada syntax/import error saat app FastAPI di-import.
- **Frontend berubah:**
  - TypeScript strict check lulus (`npx tsc --noEmit` exit code 0).
  - Production build lulus (`npm run build` exit code 0).

---

## 3. Konvensi Frontend (React + Vite + TypeScript + Tailwind)

- **TypeScript Strict:** Gunakan functional components dengan tipe ketat. **Dilarang menggunakan `any`** (gunakan `unknown` + type guard jika perlu).
- **Feature-First Structure:** Organisasi kode di `frontend/src/features/<modul>/` dengan sub-folder `components/`, `hooks/`, dan `types.ts`.
- **Server State vs Client State:**
  - Seluruh *data-fetching* dan mutasi wajib lewat **TanStack Query** (`useQuery` / `useMutation`) di `src/api/` atau `features/<modul>/hooks/`. **Dilarang memakai `useEffect` + `fetch` mentah di komponen UI.**
  - Gunakan **Zustand** hanya untuk *client state* global: sesi auth (`authStore`), tema Dark/Light, status blur privasi, dan status PIN lock (`uiStore`).
- **Styling:** Wajib memakai utility classes **Tailwind CSS v4**. Hindari custom CSS kecuali konfigurasi variabel *safe-area* iOS dan scrollbar tipis.
- **Formatting Angka:**
  - Wajib gunakan class `tabular-nums` pada seluruh nominal uang, persentase, harga saham, dan hitung mundur.
  - Wajib format nominal Rupiah lewat helper terpusat `formatIDR()` (`Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })`).

---

## 4. Konvensi Backend (FastAPI + PostgreSQL)

- **Pemisahan Layer Tegas:**
  - `routers/` — definisi route, validasi Pydantic, dependency injection, dan HTTP status code. **Tidak boleh ada query kompleks atau business logic berat di router.**
  - `services/` — seluruh business logic, kalkulasi rumus, dan orkestrasi transaksi DB.
  - `models/` — SQLAlchemy 2.0 ORM models (`Mapped[...]` + `mapped_column(...)`).
  - `schemas/` — Pydantic v2 schemas (`ConfigDict(from_attributes=True)`).
  - `jobs/` — APScheduler cron tasks (wajib idempoten).
- **Presisi Keuangan:** Gunakan `Decimal` (Python) dan `NUMERIC(15, 2)` (PostgreSQL) untuk semua nominal uang. **Dilarang menggunakan `float` untuk kalkulasi saldo, pajak, atau split bill.**
- **Timezone:** Simpan seluruh timestamp dalam UTC (`TIMESTAMPTZ`), tetapi evaluasi tanggal harian/cron/laporan bulanan menggunakan timezone `Asia/Jakarta` (`ZoneInfo("Asia/Jakarta")`).
- **Rahasia & Konfigurasi:** Semua secret (`JWT_SECRET_KEY`, `DATABASE_URL`, `AI_VISION_API_KEY`, `VAPID_*`, kredensial Yahoo) wajib dibaca via Pydantic `BaseSettings` dari `.env`. Jangan pernah hardcode secret atau mengeksposnya ke frontend (kecuali `VAPID_PUBLIC_KEY`).
- **Resilience External Calls:** Seluruh panggilan ke layanan eksternal (Yahoo Finance, Yahoo Calendar, AI Vision OCR, Web Push) wajib memiliki `timeout` eksplisit (maks. 15–30 detik) dan `try/except` dengan logging jelas agar kegagalan pihak ketiga tidak menjatuhkan server.

---

## 5. Integritas & Konsistensi Data (Aturan Mutlak)

1. **Saldo Akun (`wallets.balance`):** Perubahan saldo **HANYA** boleh dilakukan oleh **PostgreSQL Trigger (`trg_transactions_sync_balance`)** saat `INSERT`, `UPDATE`, atau `DELETE` di tabel `transactions`. **Dilarang keras** melakukan `UPDATE wallets SET balance = ...` dari kode backend maupun endpoint terpisah.
2. **Split Bill & Utang (`debts`):**
   - Membuat, mengedit, atau menghapus `split_bills` wajib memperbarui `split_bill_items` dan `debts` secara **atomik dalam 1 DB transaction**.
   - Pelunasan `debts` (`POST /api/v1/debts/{id}/pay`) wajib memperbarui `paid_amount`/`status` **dan** membuat baris `transactions` terkait secara atomik.
3. **Background Jobs Idempoten:** Perpanjangan `subscriptions`, cache harga saham, sinkronisasi Yahoo Calendar, dan pengingat Web Push wajib berjalan via **APScheduler** di backend dan dilindungi kolom idempoten (`last_notified_date`, `last_alert_date`, `next_billing_date`) agar tidak mengirim notifikasi ganda.

---

## 6. Standar Kualitas UI & Fallback

- **3-State Rule:** Setiap halaman dan widget data wajib menangani 3 state secara eksplisit: **Loading (Skeleton)**, **Empty State** (dengan tombol CTA jelas), dan **Error State** (dengan tombol Retry).
- **Validasi Input:** Setiap form nominal uang wajib memvalidasi angka positif (`> 0`); transfer wajib memvalidasi dompet asal ≠ dompet tujuan.
- **AI / External Fallback:** Fitur **Scan Struk OCR** dan **Smart Saving Planner** wajib selalu menyediakan alur **input/edit manual** jika layanan AI/eksternal gagal, timeout, atau hasilnya kurang akurat.
- **Privacy Blur:** Semua angka finansial sensitif dan status siklus pasangan di Dashboard/Modul wajib dibungkus komponen `<PrivacyBlur>` agar langsung tersamarkan saat toggle privasi aktif.
