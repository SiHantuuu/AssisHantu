# TASKS — Roadmap & Checklist Eksekusi Bertahap

> **Aturan Eksekusi:** Kerjakan **satu phase pada satu waktu**. Ubah `[ ]` menjadi `[x]` hanya setelah item benar-benar diimplementasikan dan seluruh **Verification Gate** pada phase tersebut lulus.

---

## Phase 0 — Scaffolding Monorepo, Docker & Environment
**Goal:** Menyiapkan kerangka `backend/`, `frontend/`, `docker-compose.yml`, dan `.env.example` agar siap dikembangkan.

- [x] Buat `.env.example`, `.gitignore`, dan `docker-compose.yml` (`db` PostgreSQL 16 + `backend` FastAPI).
- [x] Inisialisasi `backend/` (Python 3.12, `requirements.txt`, `Dockerfile`, `app/main.py`, `app/core/config.py`, `app/core/database.py`, `GET /api/v1/health`).
- [x] Inisialisasi `frontend/` (React 19 + Vite + TypeScript strict + Tailwind CSS v4 + `vite-plugin-pwa`, `react-router-dom`, `@tanstack/react-query`, `zustand`, `lucide-react`).
- [x] Konfigurasi `tsconfig.json` strict dan path alias `@/` di `frontend/vite.config.ts`.

**Verification Gate:**
- `backend`: `python -c "from app.main import app; print(app.title)"` berhasil.
- `frontend`: `npx tsc --noEmit && npm run build` lulus tanpa error.

---

## Phase 1 — Database Schema, Alembic Trigger & Autentikasi
**Goal:** Seluruh tabel PostgreSQL, trigger saldo otomatis, seed data awal, dan endpoint Auth/PIN aktif dan teruji.

- [x] Definisikan seluruh SQLAlchemy 2.0 ORM models di `backend/app/models/` sesuai `docs/ARCHITECTURE.md` Bagian 3.
- [x] Inisialisasi Alembic (`backend/alembic/`) dan buat migrasi awal mencakup seluruh tabel, index, constraint, serta PL/pgSQL trigger `trg_transactions_sync_balance`.
- [x] Implementasi seed idempoten di lifespan `app/main.py` (user admin awal + default `money_categories`).
- [x] Implementasi `app/core/security.py` (JWT HS256, password/PIN hashing) dan `routers/auth.py` (`/auth/login`, `/auth/me`, `/auth/pin`, `/auth/verify-pin`).
- [x] Tulis pytest untuk verifikasi trigger saldo (`INSERT`, `UPDATE`, `DELETE` untuk `income`, `expense`, `transfer` + `admin_fee`) dan alur login/PIN.

**Verification Gate:**
- `alembic upgrade head` berhasil bersih pada PostgreSQL.
- `pytest` untuk trigger saldo & auth lulus 100%.

---

## Phase 2 — Frontend App Shell, iOS PWA, Auth & Shared UI
**Goal:** Aplikasi bisa login, terkunci PIN opsional, punya navigasi responsif (Mobile BottomNav + Desktop Sidebar), Privacy Blur, dan siap *Add to Home Screen* di iOS.

- [x] Pasang meta tag iOS PWA di `frontend/index.html`, safe-area CSS di `index.css`, ikon PWA di `public/`, dan `sw.ts` (`injectManifest` dengan listener `push` & `notificationclick`).
- [x] Buat `src/api/client.ts` (Bearer token interceptor + auto-logout 401), `src/lib/formatters.ts` (`formatIDR`, `formatDate`), `src/stores/authStore.ts`, dan `src/stores/uiStore.ts` (`theme`, `privacyBlur`, `pinLocked`).
- [x] Buat shared components: `<Layout>`, `<BottomNav>`, `<Sidebar>`, `<QuickActionSheet>`, `<PrivacyBlur>`, `<PinLockModal>`, `<Skeleton>`, `<EmptyState>`, `<ErrorState>`.
- [x] Implementasi halaman `/login` dan `/settings` (toggle Dark/Light, setup PIN Lock, pengaturan dasar) serta protected routing di `App.tsx`.

**Verification Gate:**
- `npx tsc --noEmit && npm run build` menghasilkan `dist/sw.js` dan `dist/manifest.webmanifest` tanpa error.

---

## Phase 3 — Money Core (Wallets, Transactions, Budgets & Reports)
**Goal:** Pengelolaan dompet, pencatatan transaksi (termasuk transfer & GPS opsional), budgeting bulanan, dan grafik laporan berjalan penuh.

- [x] Backend: `routers/` + `services/` + `schemas/` untuk `wallets`, `categories`, `transactions`, `budgets`, dan `reports`.
- [x] Backend: pytest untuk transaksi (validasi `amount > 0`, `transfer` beda wallet, perhitungan status budget `safe`/`warning`/`overbudget`).
- [x] Frontend: Halaman `/money` dengan tab `Overview`, `Transactions` (filter bulan/dompet/kategori + modal form dengan GPS opsional), `Budgets` (progress bar status warna), dan `Reports` (`recharts`: pie kategori, bar cashflow, savings rate).

**Verification Gate:**
- `pytest` modul money core lulus.
- `npx tsc --noEmit && npm run build` lulus.

---

## Phase 4 — Money Advanced (Split Bill, Debts, Subscriptions, Goals & OCR)
**Goal:** Seluruh fitur lanjutan Money Management berfungsi termasuk atomisitas Split Bill <-> Debts, Smart Saving Planner, dan Scan Struk OCR dengan fallback manual.

- [x] Backend: `split_bills` & `debts` (pembagian pajak/fee proporsional, atomik CRUD `debts`, dan `POST /debts/{id}/pay` yang otomatis membuat transaksi).
- [x] Backend: `subscriptions`, `saving_goals` + `POST /saving-goals/smart-plan`, dan `fixed_investments`.
- [x] Backend: `POST /receipts/scan` (upload validasi MIME/size, AI Vision extraction + graceful fallback `ocr_status: "failed"`).
- [x] Backend: pytest untuk rumus Split Bill, pelunasan `debts`, dan Smart Saving Planner.
- [x] Frontend: Sub-tab `Split & Debts`, `Subscriptions`, `Goals & Planner`, `Investments`, serta alur modal `Scan Struk` (review/edit manual -> simpan ke Transaksi).

**Verification Gate:**
- `pytest` seluruh modul money lulus.
- `npx tsc --noEmit && npm run build` lulus.

---

## Phase 5 — Stocks Watchlist & Yahoo Finance
**Goal:** Pantauan saham IDX (`.JK`) & global, kalkulasi unrealized P/L, grafik historis `lightweight-charts`, dan konfigurasi Price Alert.

- [x] Backend: `services/stocks.py` (integrasi `yfinance` via `asyncio.to_thread`, cache ke `stock_price_cache`, kurs `USDIDR=X`) dan `routers/stocks.py`.
- [x] Frontend: Halaman `/stocks` (watchlist card, input lot otomatis x100 untuk `.JK`, tampilan P/L dengan `<PrivacyBlur>`, grafik `lightweight-charts` `1D/1W/1M/3M/1Y`, dan form Price Alert).

**Verification Gate:**
- `pytest` kalkulasi portofolio IDR/USD & P/L lulus.
- `npx tsc --noEmit && npm run build` lulus.

---

## Phase 6 — Calendar (Yahoo Sync) & Period Tracker
**Goal:** Kalender agenda manual + sinkronisasi Yahoo Calendar (`.ics`/CalDAV) serta Period Calendar dengan prediksi otomatis dan penanda warna.

- [x] Backend: `services/yahoo_cal.py` (parser `.ics` + `recurring-ical-events`, upsert `external_uid`) dan `routers/calendar_period.py`.
- [x] Backend: `services/period.py` (algoritma rata-rata siklus, ovulasi, masa subur, PMS, status fase hari ini) dan `routers/calendar_period.py`.
- [x] Backend: pytest untuk prediksi siklus (`< 2` siklus fallback 28 hari, `>= 2` siklus dengan filter outlier).
- [x] Frontend: Halaman `/calendar` dengan tab `Tanggal Penting` (countdown + tombol Sync Yahoo) dan tab `Period Calendar` (kalender warna fase, log harian gejala/mood, dan `<PrivacyBlur>`).

**Verification Gate:**
- `pytest` period prediction & calendar upsert lulus.
- `npx tsc --noEmit && npm run build` lulus.

---

## Phase 7 — Workspace (Notes Markdown & Idea Vault)
**Goal:** Catatan Markdown auto-save dengan full-text search dan Idea Vault tampilan Kanban + List View.

- [x] Backend: `routers/workspace.py` (PostgreSQL full-text search, filter tag/arsip, pin sorting, dan Idea Vault CRUD + filter status/prioritas/tag).
- [x] Frontend: Halaman `/workspace` dengan tab `Notes` (editor Markdown + checklist + debounce auto-save + search bar) dan tab `Idea Vault` (switcher Kanban 5 kolom & List View, ubah status cepat, filter prioritas).

**Verification Gate:**
- `pytest` notes FTS & ideas CRUD lulus.
- `npx tsc --noEmit && npm run build` lulus.

---

## Phase 8 — Dashboard Bento Grid, Web Push, APScheduler & VPS Deployment
**Goal:** Integrasi penuh Dashboard Home, seluruh cron job proaktif, Web Push iOS, dan konfigurasi produksi VPS Nginx.

- [x] Backend: `routers/dashboard.py` (`GET /api/v1/dashboard/summary` menggabungkan Net Worth, Period Status, Upcoming Events, Mini Watchlist).
- [x] Backend: `services/push.py` (`pywebpush` + auto-cleanup endpoint `404/410`) dan `routers/push_settings.py` (`/push/vapid-key`, `/push/subscribe`, `/push/test`, `/settings`).
- [x] Backend: `jobs/scheduler.py` mendaftarkan seluruh 5 cron job (`sync_stock_prices`, `process_subscriptions`, `sync_yahoo_calendar`, `send_calendar_reminders`, `send_period_reminders`) sesuai `docs/API_AND_INTEGRATIONS.md` Bagian 4.
- [x] Frontend: Halaman `/` Dashboard Bento Grid lengkap + halaman `/settings` bagian aktivasi Web Push (dengan deteksi iOS standalone mode) & konfigurasi Yahoo Calendar.
- [x] Infra: Buat `nginx/assist-hantu.conf` (static SPA + reverse proxy `/api/` + `no-cache` untuk `sw.js`) dan panduan deploy VPS di `README.md` root.

**Verification Gate:**
- Seluruh suite `pytest` lulus 100%.
- `npx tsc --noEmit && npm run build` lulus bersih.
- `docker compose config` valid tanpa error.
