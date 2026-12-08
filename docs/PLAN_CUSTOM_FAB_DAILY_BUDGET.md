# PLAN_CUSTOM_FAB_DAILY_BUDGET — Rencana Custom Button (FAB), Toggle Harian/Bulanan & Upgrade Budget

> **Tujuan:** Membuat navigasi aksi cepat (*Floating Action Button*) lebih bersih dan bisa dikustomisasi di **Settings**, menambahkan switcher **Harian ↔ Bulanan** pada pemasukan/pengeluaran, serta mempermudah pengelolaan **Budget Bulanan** yang fleksibel dan terlihat ringkas di halaman utama Money.

---

## 1. Custom Floating Button (`+` / Aksi Cepat) & Pengaturan di Settings

### Masalah Saat Ini
- Tombol melayang `+` (FAB) selalu tampil di semua halaman mobile dengan 4 aksi tetap (*Catat Transaksi*, *Scan Struk*, *Tambah Ide*, *Tulis Note*), padahal di halaman `Money` sudah ada tombol aksi sendiri dan tiap halaman punya kebutuhan berbeda.

### Rencana Desain
Tambahkan bagian baru **"Custom Floating Button (Aksi Cepat)"** di halaman `/settings` (disimpan di `uiStore` + persist `localStorage`):

1. **Aturan Kemunculan (Visibility Mode):**
   - **`home_only` (Default — Paling Bersih):** FAB `+` hanya muncul di halaman **Home (`/`)**. Halaman lain (`Money`, `Stocks`, `Calendar`, `Workspace`) bebas dari tombol melayang agar layar lapang.
   - **`contextual` (Per Halaman):** FAB muncul di semua halaman, tetapi isinya otomatis menyesuaikan halaman aktif:
     - `/` (Home): Aksi custom pilihan user.
     - `/money`: Aksi khusus Money (`Catat Transaksi`, `Scan Struk`, `Split Bill`).
     - `/stocks`: Langsung `+ Tambah Emiten`.
     - `/calendar`: `Tambah Acara` / `Catat Siklus`.
     - `/workspace`: `Tulis Note` / `Tambah Ide`.
   - **`hidden`:** Sembunyikan tombol melayang sepenuhnya.

2. **Jumlah & Kustomisasi Aksi (`1 Tombol`, `2 Tombol`, atau `Pop-up Menu`):**
   - User bisa memilih aksi mana saja yang ingin dipasang (dari daftar: `Catat Transaksi`, `Scan Struk OCR`, `Tambah Ide`, `Tulis Note`, `Split Bill`).
   - **Perilaku cerdas berdasarkan jumlah aksi terpilih:**
     - **Jika user memilih 1 aksi:** Ketuk tombol melayang **langsung menjalankan aksi tersebut** (tanpa pop-up lagi, 1-tap instan!).
     - **Jika user memilih 2 aksi:** User bisa memilih gaya **2 tombol cepat terpisah** (kiri/kanan atau bertumpuk rapi di atas BottomNav) **atau** tetap via **Pop-up Bottom Sheet** yang hanya berisi 2 aksi tersebut.
     - **Jika user memilih 3–5 aksi:** Membuka **Pop-up Bottom Sheet** (*Aksi Cepat*) yang halus.

---

## 2. Toggle Pemasukan & Pengeluaran: **Harian ↔ Bulanan**

### Perubahan Backend (`GET /api/v1/wallets`)
- Tambahkan query parameter opsional `?period=monthly|daily` (default `monthly`).
- Evaluasi rentang waktu menggunakan timezone `Asia/Jakarta`:
  - `monthly`: tanggal 1 bulan berjalan s.d. akhir bulan berjalan.
  - `daily`: pukul `00:00` hari ini s.d. `23:59:59` hari ini.
- Response `WalletsSummaryResponse` dan `WalletResponse` tetap mengembalikan `monthly_income` / `monthly_expense` (tetap *backward-compatible*) sekaligus `period_income` / `period_expense` (atau mengisi nilai sesuai `period` yang diminta) + field `period: "daily" | "monthly"`.

### Perubahan Frontend (`MoneyOverviewTab.tsx`)
- Tambahkan **Segmented Toggle kecil (`Bulanan` | `Harian`)** di dalam Hero Saldo Card (sebelah judul *Total Saldo Likuid* atau di atas kotak Pemasukan/Pengeluaran).
- Saat diganti ke **`Harian`**:
  - Label berubah otomatis menjadi **"Pemasukan Hari Ini"** & **"Pengeluaran Hari Ini"**.
  - Angka `+Masuk` dan `-Keluar` di **setiap kartu dompet** (`BCA`, `GoPay`, `Tunai`, dll.) langsung ikut berubah menampilkan arus kas **hari ini** dari dompet masing-masing!
- Saat diketuk untuk melihat detail, masuk ke `Riwayat Transaksi` seperti biasa.

---

## 3. Budget Bulanan: Ringkasan di Halaman Utama & Edit Fleksibel Tiap Budget

### Status Saat Ini
- Fitur **Budget Bulanan** tetap ada di `Menu -> Budget Bulanan` (`/money?tab=budgets`), tetapi:
  1. Belum terlihat ringkasannya di halaman utama `Money`.
  2. Di halaman `BudgetsTab`, belum ada tombol **Edit** dan **Hapus** langsung di tiap kartu budget untuk mengganti-ganti nominal limit tiap kategori dengan cepat.

### Rencana Peningkatan
1. **Kartu Ringkasan Budget (Non-Detail) di Halaman Utama Money (`MoneyOverviewTab.tsx`):**
   - Tampilkan 1 kartu ringkas (muncul jika sudah ada budget bulan ini, atau CTA kecil *"Atur Budget Bulan Ini"* jika belum ada):
     - Menampilkan total terpakai vs total limit bulan ini, progress bar mini, dan status (`Aman` / `Mendekati Limit` / `Overbudget`).
     - Ketuk kartu tersebut untuk langsung masuk ke detail `/money?tab=budgets`.
2. **Edit, Ganti-ganti & Hapus per Kartu Budget (`BudgetsTab.tsx`):**
   - Tambahkan tombol **Edit (ikon pensil)** pada setiap kartu kategori budget -> membuka modal yang langsung terisi kategori & nominal lama agar user bisa ubah limit kapan saja dalam 2 detik.
   - Tambahkan tombol **Hapus (ikon sampah)** pada setiap kartu budget (memanggil `DELETE /api/v1/budgets/{id}` yang sudah tersedia di backend).
   - Tambahkan tombol **"Salin Budget Bulan Lalu"** di header `BudgetsTab` (jika bulan aktif masih kosong) agar saat berganti bulan user tinggal salin lalu edit kategori yang ingin diganti.

---

## 4. Daftar File yang Akan Dimodifikasi

| Layer | File | Perubahan |
| :--- | :--- | :--- |
| **Backend** | `backend/app/routers/money_core.py` | Tambah `?period=monthly\|daily` pada `GET /wallets` + endpoint/helper copy budget bulan lalu (opsional via frontend mutation) |
| **Frontend Store** | `frontend/src/stores/uiStore.ts` | Tambah konfigurasi `fabMode` (`home_only` \| `contextual` \| `hidden`), `fabLayout` (`single` \| `dual` \| `sheet`), dan `fabActions` (daftar aksi pilihan user) |
| **Frontend Layout** | `frontend/src/components/Layout.tsx` & `QuickActionSheet.tsx` | Render FAB secara kondisional/kontekstual (1 tombol langsung, 2 tombol cepat, atau pop-up sheet sesuai setting user) |
| **Frontend Settings** | `frontend/src/features/settings/SettingsPage.tsx` | Tambah section **"Custom Floating Button (Aksi Cepat)"** |
| **Frontend Money** | `frontend/src/features/money/components/MoneyOverviewTab.tsx` | Tambah toggle `Bulanan \| Harian` (update ringkasan & per-dompet) + kartu ringkasan mini **Budget Bulan Ini** |
| **Frontend Money** | `frontend/src/features/money/components/BudgetsTab.tsx` | Tambah tombol **Edit**, **Hapus**, dan **Salin Bulan Lalu** pada tiap kartu budget |
| **Frontend Hooks** | `frontend/src/features/money/hooks/useMoneyCore.ts` | Dukung `useWallets(period)` dan `useDeleteBudget()` |

---

## 5. Verification Gate
- Backend: `pytest -v` lulus 100% (termasuk test baru untuk `GET /api/v1/wallets?period=daily`).
- Frontend: `npx tsc --noEmit && npm run build` lulus tanpa error.
